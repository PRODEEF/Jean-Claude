import { parseRememberedTheme, serializeRememberedTheme } from "./remembered-theme";

describe("parseRememberedTheme", () => {
  it("relit ce qui a été gardé", () => {
    const kept = serializeRememberedTheme({ theme: "dark", accent: "#107FEA" });

    expect(parseRememberedTheme(kept)).toEqual({ theme: "dark", accent: "#107FEA" });
  });

  it("ne devine rien quand rien n'a été gardé", () => {
    expect(parseRememberedTheme(null)).toBeNull();
  });

  it("ignore un texte illisible", () => {
    expect(parseRememberedTheme("{pas du json")).toBeNull();
  });

  it("ignore un thème inconnu, plutôt que d'appliquer n'importe quoi", () => {
    expect(parseRememberedTheme('{"theme":"rose","accent":"#107FEA"}')).toBeNull();
  });

  it("ignore une couleur qui n'en est pas une", () => {
    expect(parseRememberedTheme('{"theme":"dark","accent":"url(x)"}')).toBeNull();
  });

  it("ignore une valeur qui n'est pas un objet", () => {
    expect(parseRememberedTheme("42")).toBeNull();
  });
});
