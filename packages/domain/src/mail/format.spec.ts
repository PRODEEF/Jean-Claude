import { renderOutgoing, withSignature } from "./format";

describe("renderOutgoing", () => {
  it("met le gras, l'italique et le lien en HTML", () => {
    const { html } = renderOutgoing(
      "un **gras**, un *italique* et [Jean-Claude](https://exemple.fr)",
    );
    expect(html).toContain("<strong>gras</strong>");
    expect(html).toContain("<em>italique</em>");
    expect(html).toContain('<a href="https://exemple.fr">Jean-Claude</a>');
  });

  it("n'interprète jamais le texte tapé comme du HTML", () => {
    const { html } = renderOutgoing('<script>alert("x")</script> & "guillemets"');
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&amp;");
  });

  it("ne fait un lien que d'une adresse http ou https", () => {
    const { html } = renderOutgoing("[piège](javascript:alert(1)) et [mail](data:text/html,x)");
    expect(html).not.toContain("<a ");
  });

  it("range les lignes « - » en liste et les lignes « > » en citation", () => {
    const { html } = renderOutgoing("Bonjour\n- un\n- deux\n\n> cité\n> encore");
    expect(html).toContain("<ul><li>un</li><li>deux</li></ul>");
    expect(html).toContain("<blockquote");
    expect(html).toContain("cité<br>encore");
  });

  it("garde les lignes vides et les retours à la ligne", () => {
    const { html } = renderOutgoing("a\nb");
    expect(html).toContain("a<br>b");
  });

  it("ne confond pas la signature « -- » avec une liste", () => {
    const { html } = renderOutgoing("Merci\n\n-- \nYann");
    expect(html).not.toContain("<ul>");
    expect(html).toContain("Yann");
  });

  it("écrit le texte brut sans les marques", () => {
    const { text } = renderOutgoing("un **gras**, un *italique*, [site](https://a.fr)\n- point");
    expect(text).toBe("un gras, un italique, site (https://a.fr)\n- point");
  });

  it("laisse une étoile isolée telle quelle", () => {
    const { html, text } = renderOutgoing("5 * 3 = 15 et 2*4");
    expect(html).not.toContain("<em>");
    expect(text).toBe("5 * 3 = 15 et 2*4");
  });
});

describe("withSignature", () => {
  it("glisse la signature avant le texte cité", () => {
    expect(withSignature("\n\nLe lundi, Léa a écrit :\n> salut", "Yann")).toBe(
      "\n\n-- \nYann\n\nLe lundi, Léa a écrit :\n> salut",
    );
  });

  it("rend le texte tel quel sans signature", () => {
    expect(withSignature("texte", "   ")).toBe("texte");
  });

  it("prépare un nouveau message : deux lignes libres, puis la signature", () => {
    expect(withSignature("", "Yann\nProdeef")).toBe("\n\n-- \nYann\nProdeef");
  });
});
