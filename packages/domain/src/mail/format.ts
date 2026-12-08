/**
 * Mise en forme simple d'un mail, écrite en texte : `**gras**`, `*italique*`, `[lien](https://…)`,
 * lignes `- liste`, lignes `> citation`. Le texte tapé reste la source ; le serveur en tire une
 * version HTML et une version texte brut au moment de l'envoi (Yann, 8 décembre : gras, italique,
 * lien, liste).
 *
 * Écrit ici et non dans l'écran : la règle doit valoir à l'identique sur les quatre plateformes, et
 * un texte brut reste lisible dans un client qui n'affiche pas l'HTML.
 */

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

/** Seuls http et https font un lien : `javascript:` ou `data:` n'en font jamais. */
const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
const BOLD = /\*\*(?=\S)(.+?)(?<=\S)\*\*/g;
const ITALIC = /(?<![*\w])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![*\w])/g;

/** Une ligne, déjà échappée, vers son HTML. */
function inline(escaped: string): string {
  return escaped
    .replace(LINK, (_all, label: string, url: string) => `<a href="${url}">${label}</a>`)
    .replace(BOLD, "<strong>$1</strong>")
    .replace(ITALIC, "<em>$1</em>");
}

/** Le même texte sans ses marques : ce que lit un client qui n'affiche pas l'HTML. */
function plainLine(line: string): string {
  return line
    .replace(LINK, (_all, label: string, url: string) => `${label} (${url})`)
    .replace(BOLD, "$1")
    .replace(ITALIC, "$1");
}

type Block =
  | { kind: "list"; items: string[] }
  | { kind: "quote"; lines: string[] }
  | { kind: "text"; lines: string[] };

function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const last = blocks[blocks.length - 1];
    const item = /^- (.*)$/.exec(line);
    const quote = /^>\s?(.*)$/.exec(line);
    if (item) {
      if (last?.kind === "list") last.items.push(item[1] ?? "");
      else blocks.push({ kind: "list", items: [item[1] ?? ""] });
    } else if (quote) {
      if (last?.kind === "quote") last.lines.push(quote[1] ?? "");
      else blocks.push({ kind: "quote", lines: [quote[1] ?? ""] });
    } else if (last?.kind === "text") {
      last.lines.push(line);
    } else {
      blocks.push({ kind: "text", lines: [line] });
    }
  }
  return blocks;
}

/** HTML et texte brut du mail à envoyer. Le texte tapé n'est jamais interprété comme du HTML. */
export function renderOutgoing(text: string): { text: string; html: string } {
  const html = blocksOf(text)
    .map((block) => {
      if (block.kind === "list") {
        return `<ul>${block.items.map((item) => `<li>${inline(escapeHtml(item))}</li>`).join("")}</ul>`;
      }
      if (block.kind === "quote") {
        const lines = block.lines.map((line) => inline(escapeHtml(line))).join("<br>");
        return `<blockquote style="margin:0 0 0 .5em;padding-left:.8em;border-left:2px solid #ccc;color:#555">${lines}</blockquote>`;
      }
      return `<div>${block.lines.map((line) => inline(escapeHtml(line)) || "<br>").join("<br>")}</div>`;
    })
    .join("");
  const plain = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => plainLine(line))
    .join("\n");
  return { text: plain, html };
}

/**
 * Glisse la signature entre ce qu'on va écrire et le texte cité : le curseur reste en tête, comme
 * dans Outlook et Apple Mail. Sans signature, le texte est rendu tel quel.
 */
export function withSignature(text: string, signature: string): string {
  const trimmed = signature.trim();
  if (trimmed === "") return text;
  return `\n\n-- \n${trimmed}${text}`;
}
