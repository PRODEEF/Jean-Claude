/**
 * Banc d'écoute des voix : la même réponse lue par plusieurs voix françaises, en fichiers mp3 à écouter.
 *
 *   npm run bench:voices --workspace @jc/api
 *   npm run bench:voices --workspace @jc/api -- --models=mistral/voxtral-mini-tts-3,openai/tts-1-hd
 *   npm run bench:voices --workspace @jc/api -- --models=openai/tts-1-hd --voices=nova,alloy,shimmer
 *
 * Les fichiers sont écrits dans `apps/api/bench-voices/` (ignoré par git), un par modèle, nommés
 * `<éditeur>__<modèle>.mp3`. Le tableau final donne le temps de génération et le coût estimé.
 *
 * Utilise la clé du Gateway de ton `.env` local (`AI_GATEWAY_API_KEY`) : elle ne quitte pas ta
 * machine et n'est jamais affichée. Coût : un texte de 300 caractères, soit moins de 3 centimes pour
 * toute la liste par défaut.
 *
 * `--voices=a,b,c` essaie chaque voix sur chaque modèle, un fichier par couple. Sans `--voices`, chaque modèle prend sa voix par défaut, qui peut ne pas être la plus naturelle en
 * français : c'est une première écoute, pas un classement final. Les noms de voix dépendent du
 * fournisseur (par exemple `nova`, `alloy` pour OpenAI).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { synthesizeSpeech } from "../src/core/llm/providers/gateway-speech.js";

const DEFAULT_MODELS = [
  "mistral/voxtral-mini-tts-3",
  "openai/tts-1-hd",
  "elevenlabs/eleven-multilingual-v2",
  "microsoft/mai-voice-2.1",
  "google/gemini-3.8-flash-tts",
];

/** Prix par caractère relevés sur le catalogue public du Gateway le 7 décembre 2026. */
const PRICE_PER_CHAR: Record<string, number> = {
  "mistral/voxtral-mini-tts-3": 0.000016,
  "openai/tts-1-hd": 0.00003,
  "elevenlabs/eleven-multilingual-v2": 0.00008,
  "microsoft/mai-voice-2.1": 0.000022,
};

/** Fictive : un point du matin typique, avec chiffres, heure et nom propre. */
const TEXT =
  "Bonjour Camille. Aujourd'hui, tu as trois choses à faire : appeler le plombier avant midi, " +
  "préparer le poulet pour dix-neuf heures trente, et envoyer le devis à Martin. " +
  "Ton premier rendez-vous est à neuf heures quinze. Bonne journée !";

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

async function main(): Promise<void> {
  const models =
    argument("models")
      ?.split(",")
      .map((model) => model.trim())
      .filter(Boolean) ?? DEFAULT_MODELS;
  // `--voice=` (au singulier) reste accepté : c'était la forme de la première version.
  const voices = (argument("voices") ?? argument("voice"))
    ?.split(",")
    .map((voice) => voice.trim())
    .filter(Boolean) ?? [undefined];
  const folder = new URL("../bench-voices/", import.meta.url);
  mkdirSync(folder, { recursive: true });

  const rows: string[] = [];
  for (const model of models) {
    for (const voice of voices) {
      const label = voice ? `${model} (${voice})` : model;
      const started = Date.now();
      try {
        const audio = await synthesizeSpeech({ model, text: TEXT, voice, language: "fr" });
        const file = `${model.replace("/", "__")}${voice ? `__${voice}` : ""}.mp3`;
        writeFileSync(new URL(file, folder), audio);
        const price = PRICE_PER_CHAR[model];
        const cost = price === undefined ? "?" : `${(price * TEXT.length * 100).toFixed(2)} c`;
        rows.push(
          `${label.padEnd(44)} ${String(Date.now() - started).padStart(6)} ms  ${cost.padStart(8)}  ${file}`,
        );
      } catch (error) {
        // Message court : l'erreur brute d'un fournisseur peut porter des fragments de la requête.
        const reason =
          error instanceof Error
            ? (error.message.split("\n")[0] ?? "").slice(0, 100)
            : "erreur inconnue";
        rows.push(`${label.padEnd(44)} ÉCHEC : ${reason}`);
      }
    }
  }

  console.log(`\nTexte de ${TEXT.length} caractères.\n`);
  console.log(
    `${"modèle (voix)".padEnd(44)} ${"durée".padStart(9)}  ${"coût".padStart(8)}  fichier`,
  );
  for (const row of rows) console.log(row);
  console.log(`\nFichiers dans : ${folder.pathname}`);
}

void main();
