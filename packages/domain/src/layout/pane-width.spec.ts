import { paneMaxWidth } from "./pane-width";

describe("paneMaxWidth", () => {
  it("limite le volet à la moitié de la place disponible", () => {
    expect(paneMaxWidth(1200, 360)).toBe(600);
  });

  it("arrondit vers le bas sur une largeur impaire", () => {
    expect(paneMaxWidth(1001, 360)).toBe(500);
  });

  it("garde la largeur minimale sur une fenêtre étroite", () => {
    expect(paneMaxWidth(600, 360)).toBe(360);
  });

  it("ne dépasse jamais la moitié sur un grand écran", () => {
    expect(paneMaxWidth(2400, 360)).toBe(1200);
  });
});
