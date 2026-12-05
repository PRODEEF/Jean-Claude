/**
 * Banc d'essai de vitesse des modèles, sur la consigne réelle d'un tour (environ 10 000 jetons).
 *
 *   npm run bench:models --workspace @jc/api -- --runs=5
 *   npm run bench:models --workspace @jc/api -- --models=mistral/mistral-small,google/gemini-2.5-flash-lite
 *
 * Mesure, pour chaque modèle et chaque message : le délai avant le premier mot (ou le début d'un
 * appel d'outil), la durée totale, les jetons d'entrée, et si le modèle appelle bien l'outil qu'on
 * attend (une liste dictée doit déclencher `suggest_task_list`). Un modèle rapide qui ne propose plus
 * rien ne vaut pas mieux.
 *
 * Utilise la clé du Gateway de ton `.env` local (`AI_GATEWAY_API_KEY`) : elle ne quitte pas ta
 * machine et n'est jamais affichée. Coût : de l'ordre de 10 000 jetons d'entrée par appel, soit
 * quelques centimes pour la liste par défaut.
 *
 * La consigne vient de `bench-prompt.json` (relevée dans les tests, contexte fictif) : à régénérer
 * si la consigne change beaucoup.
 */
import { readFileSync } from "node:fs";
import { llm } from "../src/core/llm/providers/gateway.provider.js";
import type { LlmTool } from "../src/core/llm/llm.port.js";
import { formatTable, summarize, type BenchRun } from "../src/core/llm/latency-stats.js";

const DEFAULT_MODELS = [
  "mistral/ministral-14b",
  "mistral/mistral-small",
  "google/gemini-2.5-flash-lite",
  "anthropic/claude-haiku-5.5",
  "openai/gpt-5.4-mini",
];

/** Trois messages : le vide, la proposition attendue, la réponse simple. */
const MESSAGES: { text: string; expectedTool: string | null }[] = [
  { text: "test", expectedTool: null },
  {
    text: "Je dois acheter du pain, du lait et des œufs demain matin.",
    expectedTool: "suggest_task_list",
  },
  { text: "Peux-tu m'expliquer la différence entre une SARL et une SAS ?", expectedTool: null },
];

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

const prompt = JSON.parse(
  readFileSync(new URL("./bench-prompt.json", import.meta.url), "utf8"),
) as {
  system: string;
  tools: LlmTool[];
};

async function measure(model: string, message: (typeof MESSAGES)[number]): Promise<BenchRun> {
  const started = Date.now();
  let firstMs: number | null = null;
  let inputTokens = 0;
  const toolNames: string[] = [];

  try {
    for await (const chunk of llm.stream({
      system: prompt.system,
      messages: [{ role: "user", content: message.text }],
      tools: prompt.tools,
      model,
    })) {
      if (firstMs === null && (chunk.type === "text" || chunk.type === "tool_call_start")) {
        firstMs = Date.now() - started;
      }
      if (chunk.type === "tool_call") toolNames.push(chunk.toolCall.name);
      if (chunk.type === "done") inputTokens = chunk.response.usage.inputTokens;
    }
    return {
      model,
      firstMs,
      totalMs: Date.now() - started,
      inputTokens,
      expectedTool: message.expectedTool,
      toolNames,
      error: null,
    };
  } catch (error) {
    // Message court : l'erreur brute d'un fournisseur peut porter des fragments de la requête.
    const reason = error instanceof Error ? error.message.slice(0, 80) : "erreur inconnue";
    return {
      model,
      firstMs: null,
      totalMs: null,
      inputTokens: 0,
      expectedTool: message.expectedTool,
      toolNames,
      error: reason,
    };
  }
}

async function main(): Promise<void> {
  const models =
    argument("models")
      ?.split(",")
      .map((m) => m.trim())
      .filter(Boolean) ?? DEFAULT_MODELS;
  const runsPerMessage = Math.max(1, Number(argument("runs") ?? 3));
  const runs: BenchRun[] = [];

  for (const model of models) {
    for (const message of MESSAGES) {
      for (let i = 0; i < runsPerMessage; i += 1) {
        // Les appels se font l'un après l'autre : en parallèle, ils se gêneraient et fausseraient les délais.
        const result = await measure(model, message);
        runs.push(result);
        process.stdout.write(result.error ? "x" : ".");
      }
    }
    process.stdout.write(` ${model}\n`);
  }

  console.log(
    `\n${runsPerMessage} appel(s) par message et par modèle, ${MESSAGES.length} messages.\n`,
  );
  console.log(formatTable(summarize(runs)));

  const failed = runs.filter((run) => run.error !== null);
  if (failed.length > 0) {
    console.log("\nÉchecs :");
    for (const model of new Set(failed.map((run) => run.model))) {
      console.log(`  ${model} : ${failed.find((run) => run.model === model)?.error}`);
    }
  }
}

void main();
