import { SPACING_FACTORS, SPACING_LEVELS } from "./preferences.schema";

describe("espacement des zones d'échange", () => {
  it("garde l'espacement d'origine au cran « normal »", () => {
    expect(SPACING_FACTORS.normal).toBe(1);
  });

  it("grandit d'un cran à l'autre, du très petit au très grand", () => {
    const factors = SPACING_LEVELS.map((level) => SPACING_FACTORS[level]);

    expect([...factors].sort((a, b) => a - b)).toEqual(factors);
    expect(new Set(factors).size).toBe(factors.length);
  });
});
