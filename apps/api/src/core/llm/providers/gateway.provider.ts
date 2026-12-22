import { isSovereignModel } from "@jc/domain";
import { createGateway, jsonSchema, streamText, tool, type ToolSet } from "ai";
import type { HTTPException } from "hono/http-exception";
import { config } from "../../config.js";
import { logger } from "../../logger.js";
import { canFallBackToDefault, toHttpException } from "../llm-error.js";

const SCOPE = "gateway.provider";
import type {
  LlmCompletionRequest,
  LlmContentPart,
  LlmProvider,
  LlmStreamChunk,
  LlmTool,
  LlmToolCall,
} from "../llm.port.js";

/**
 * Adaptateur Vercel AI Gateway — unique moteur branché en V1 (§5.1).
 *
 * Seul fichier de l'application autorisé à importer un SDK de modèle IA.
 *
 * Le Gateway expose des centaines de modèles derrière une clé unique et un
 * identifiant de la forme `éditeur/modèle`. Conséquence directe : changer de
 * moteur — `anthropic/claude-opus-5` → `mistral/mistral-medium-3.5` — ne demande
 * plus d'écrire un adaptateur, seulement de changer `LLM_MODEL`. C'est plus
 * fort que ce que le §5.1 exigeait, qui se contentait de « sans réécriture
 * majeure ».
 */

/**
 * Au-delà, on considère le moteur perdu plutôt que de laisser la requête HTTP
 * pendre : sans borne, un Gateway qui ne répond pas immobilise une connexion
 * et l'utilisateur reste devant un écran qui tourne indéfiniment.
 */
const COMPLETION_TIMEOUT_MS = 60_000;

/** Assez pour une réponse conversationnelle longue, sans laisser filer le coût. */
const MAX_OUTPUT_TOKENS = 4096;

/**
 * En flux, ce qui compte n'est pas la durée totale — une longue réponse est
 * légitime — mais le délai avant le premier jeton : c'est lui qui prouve que
 * la génération a démarré.
 */
const FIRST_CHUNK_TIMEOUT_MS = 15_000;

class GatewayProvider implements LlmProvider {
  readonly name = "gateway";
  readonly isSovereign: boolean;

  readonly model: string;

  private readonly gateway = createGateway({ apiKey: config.aiGatewayApiKey });

  /**
   * Un modèle du SDK par identifiant déjà rencontré.
   *
   * Le choix appartenant à l'utilisateur (§5.1), plusieurs modèles coexistent
   * au sein d'un même processus. Les reconstruire à chaque tour est inutile —
   * l'objet ne porte qu'une configuration d'appel — et le nombre
   * d'identifiants possibles est borné par le catalogue de `@jc/domain`.
   */
  private readonly languageModels = new Map<string, ReturnType<typeof this.gateway>>();

  constructor() {
    this.model = config.llmModel;
    this.isSovereign = isSovereignModel(this.model);
  }

  /** Éditeur du modèle — `anthropic`, `mistral`, `deepseek`... */
  private creatorOf(model: string): string {
    return model.split("/")[0] ?? "unknown";
  }

  private languageModelFor(model: string): ReturnType<typeof this.gateway> {
    const known = this.languageModels.get(model);
    if (known) return known;

    const built = this.gateway(model);
    this.languageModels.set(model, built);
    return built;
  }

  async *stream(request: LlmCompletionRequest): AsyncIterable<LlmStreamChunk> {
    const model = request.model ?? this.model;
    let started = false;
    try {
      for await (const chunk of this.attempt(request, model)) {
        started = true;
        yield chunk;
      }
    } catch (error) {
      const raw = error instanceof AttemptFailure ? error.raw : error;
      // Un modèle choisi qui ne répond pas (inconnu du Gateway, préversion qui refuse la
      // requête) : réponse du modèle par défaut plutôt qu'une erreur, tant que rien n'est
      // encore parti.
      if (!started && model !== this.model && canFallBackToDefault(raw, model, this.model)) {
        logger.warn(
          SCOPE,
          `Modèle choisi en échec, repli sur ${this.model} : ${model}`,
          raw instanceof Error ? raw.message : raw,
        );
        try {
          yield* this.attempt(request, this.model);
          return;
        } catch (fallbackError) {
          throw this.fail(
            "Échec du flux du moteur IA",
            fallbackError instanceof AttemptFailure ? fallbackError.raw : fallbackError,
          );
        }
      }
      throw this.fail("Échec du flux du moteur IA", raw);
    }
  }

  private async *attempt(
    request: LlmCompletionRequest,
    model: string,
  ): AsyncIterable<LlmStreamChunk> {
    // L'AI SDK ne relaie pas l'échec du fournisseur sur le flux : il le passe à
    // `onError`, puis rejette les promesses de résultat avec un
    // `NoOutputGeneratedError` qui, lui, ne porte aucun statut. Sans le garder
    // de côté ici, un quota dépassé ressortirait en panne générique.
    let streamError: unknown;

    // Le modèle demandé n'est pas relu ici : la route l'a déjà validé contre le
    // catalogue. Le laisser passer tel quel garde l'adaptateur utilisable avec
    // un `LLM_MODEL` hors catalogue, ce dont le développement a besoin.

    try {
      const result = streamText({
        model: this.languageModelFor(model),
        timeout: { totalMs: COMPLETION_TIMEOUT_MS, firstChunkMs: FIRST_CHUNK_TIMEOUT_MS },
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        // Remplace le `console.error` par défaut du SDK, qui déverse la requête
        // envoyée au modèle — donc le prompt de l'utilisateur — dans les logs.
        onError: ({ error }) => {
          streamError = error;
        },
        ...(request.system ? { system: request.system } : {}),
        ...(request.tools?.length ? { tools: toToolSet(request.tools) } : {}),
        messages: request.messages.map((m) => ({
          role: m.role,
          content: typeof m.content === "string" ? m.content : m.content.map(toSdkPart),
        })),
      });

      let text = "";
      // Le flux complet plutôt que le seul texte : il annonce un appel d'outil dès son
      // début, bien avant que son contenu soit complet (Yann, 1er décembre : « rien
      // n'est instantané »).
      for await (const part of result.fullStream) {
        if (part.type === "text-delta") {
          text += part.text;
          yield { type: "text", text: part.text };
        } else if (part.type === "tool-input-start") {
          yield { type: "tool_call_start", name: part.toolName };
        }
      }

      // Les appels d'outils ne sont complets qu'une fois le flux terminé : on
      // les émet à la fin plutôt que d'assembler nous-mêmes le JSON partiel.
      const toolCalls = (await result.toolCalls).map(toToolCall);
      for (const toolCall of toolCalls) {
        yield { type: "tool_call", toolCall };
      }

      // Un modèle choisi qui ne rend ni texte ni appel d'outil (un modèle qui raisonne et s'arrête
      // là, Mistral 5 Nano, 22 décembre : « Le modèle n'a produit aucune réponse ») est une
      // panne : `stream` laisse alors le modèle par défaut répondre, tant que rien n'est parti.
      if (text.trim() === "" && toolCalls.length === 0 && model !== this.model) {
        throw new Error("Le modèle choisi n'a produit ni texte ni appel d'outil");
      }

      const usage = await result.usage;

      yield {
        type: "done",
        response: {
          text,
          toolCalls,
          provider: this.creatorOf(model),
          model: (await result.response).modelId,
          usage: {
            inputTokens: usage.inputTokens ?? 0,
            outputTokens: usage.outputTokens ?? 0,
          },
        },
      };
    } catch (error) {
      throw new AttemptFailure(streamError ?? error);
    }
  }

  private fail(message: string, error: unknown): HTTPException {
    logger.error(SCOPE, message, error instanceof Error ? error.stack : error);
    return toHttpException(error);
  }
}

/**
 * Traduit les outils du port vers la forme attendue par l'AI SDK : un objet
 * indexé par nom, et non un tableau.
 *
 * Aucun `execute` n'est fourni, volontairement. C'est ce qui fait que le
 * modèle *propose* sans jamais agir : l'appel d'outil remonte tel quel au
 * service, qui en fera une suggestion en attente (§12.1).
 */
function toToolSet(tools: LlmTool[]): ToolSet {
  return Object.fromEntries(
    tools.map((t) => [
      t.name,
      tool({
        description: t.description,
        inputSchema: jsonSchema<Record<string, unknown>>(t.inputSchema),
      }),
    ]),
  );
}

/**
 * Traduit une partie de contenu du port vers la forme attendue par l'AI SDK.
 *
 * `FilePart` plutôt que `ImagePart` — dépréciée dans le SDK installé (`ai@7`,
 * `@ai-sdk/provider-utils`) au profit de `FilePart`, `mediaType` compris,
 * même pour une image. `data` reçoit l'URL signée telle quelle : c'est au
 * fournisseur derrière le Gateway d'aller la chercher.
 */
function toSdkPart(part: LlmContentPart) {
  return part.type === "text"
    ? { type: "text" as const, text: part.text }
    : { type: "file" as const, data: new URL(part.url), mediaType: part.mediaType };
}

function toToolCall(call: { toolCallId: string; toolName: string; input: unknown }): LlmToolCall {
  return {
    id: call.toolCallId,
    name: call.toolName,
    input: (call.input ?? {}) as Record<string, unknown>,
  };
}

/**
 * Moteur actif de l'application.
 *
 * Instance unique, construite à l'import : les appelants dépendent du type
 * `LlmProvider`, jamais de la classe, ce qui garde le §5.1 intact — substituer
 * un autre adaptateur ne touche que cette ligne.
 */
export const llm: LlmProvider = new GatewayProvider();

/** Échec d'une tentative, avec l'erreur d'origine : `stream` décide d'un repli avant de la traduire. */
class AttemptFailure extends Error {
  constructor(readonly raw: unknown) {
    super("Tentative du moteur IA en échec");
  }
}
