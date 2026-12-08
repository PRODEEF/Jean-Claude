import { ASSISTANT_ACCENTS, darkPalette, lightPalette, STATUS_COLORS } from "./tokens";
import {
  buildPalette,
  contrastRatio,
  darkenUntilReadable,
  readableAccent,
  lightenAccent,
  MIN_TEXT_CONTRAST,
  softenAccent,
} from "./theme";

describe("buildPalette", () => {
  it("assombrit l'azur par défaut juste assez pour qu'un texte blanc s'y lise", () => {
    const palette = buildPalette("light");
    expect(palette.accent).toBe("#0F76DA");
    expect(palette.accentText).toBe("#FFFFFF");
    expect(contrastRatio(palette.accent, "#FFFFFF")).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  it("rend chacune des huit couleurs d'assistant lisible sous un texte blanc en thème clair", () => {
    for (const { value } of ASSISTANT_ACCENTS) {
      const palette = buildPalette("light", value);
      expect(contrastRatio(palette.accent, palette.accentText)).toBeGreaterThanOrEqual(
        MIN_TEXT_CONTRAST,
      );
    }
  });

  it("laisse intacte une couleur déjà conforme", () => {
    expect(buildPalette("light", "#2563EB").accent).toBe("#2563EB");
  });

  it("garde la teinte choisie, non assombrie, pour l'aplat voilé", () => {
    expect(buildPalette("light", "#D97706").accentSoft).toBe(softenAccent("#D97706", "light"));
    expect(buildPalette("light", "#D97706").accent).not.toBe("#D97706");
  });

  it("ne touche pas à l'accent en thème sombre, où l'assombrir réduirait son contraste", () => {
    expect(buildPalette("dark")).toBe(darkPalette);
    expect(buildPalette("dark", "#107FEA").accent).toBe("#107FEA");
  });

  it("ne modifie pas les fonds ni les textes du thème", () => {
    const palette = buildPalette("light", "#DB2777");
    expect(palette.background).toBe(lightPalette.background);
    expect(palette.text).toBe(lightPalette.text);
  });
});

describe("darkenUntilReadable", () => {
  it("renvoie la couleur telle quelle si elle est malformée", () => {
    expect(darkenUntilReadable("rouge", "#FFFFFF")).toBe("rouge");
  });
});

describe("readableAccent", () => {
  it("garde la teinte d'un rose pâle au lieu d'en faire un gris", () => {
    const accent = readableAccent("#F1C6D9", "#FFFFFF");
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16)) as [
      number,
      number,
      number,
    ];
    expect(contrastRatio(accent, "#FFFFFF")).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    // Un rose reste nettement plus rouge que vert ; un gris aurait des canaux voisins.
    expect(r - g).toBeGreaterThan(40);
    expect(r).toBeGreaterThan(b);
  });

  it("traite comme avant une couleur déjà soutenue", () => {
    expect(readableAccent("#DB2777", "#FFFFFF")).toBe(darkenUntilReadable("#DB2777", "#FFFFFF"));
  });

  it("traite comme avant un gris", () => {
    expect(readableAccent("#DDDDDD", "#FFFFFF")).toBe(darkenUntilReadable("#DDDDDD", "#FFFFFF"));
  });

  it("renvoie la couleur telle quelle si elle est malformée", () => {
    expect(readableAccent("rouge", "#FFFFFF")).toBe("rouge");
  });
});

describe("fonds de l'application", () => {
  const surfaces = ["background", "surface", "sidebar", "rail", "surfaceElevated"] as const;

  it.each([
    ["clair", lightPalette],
    ["sombre", darkPalette],
  ])("garde le texte grisé lisible sur chaque fond (%s)", (_name, palette) => {
    for (const surface of surfaces) {
      expect(contrastRatio(palette.textMuted, palette[surface])).toBeGreaterThanOrEqual(
        MIN_TEXT_CONTRAST,
      );
    }
  });

  it("garde le texte courant lisible sur la barre latérale, claire comme sombre", () => {
    expect(contrastRatio(lightPalette.text, lightPalette.sidebar)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(darkPalette.text, darkPalette.sidebar)).toBeGreaterThanOrEqual(7);
  });
});

describe("pastilles d'état", () => {
  it.each([
    ["clair", lightPalette, STATUS_COLORS.light],
    ["sombre", darkPalette, STATUS_COLORS.dark],
  ])("se voient sur chaque fond de la barre (%s)", (_name, palette, colors) => {
    for (const color of Object.values(colors)) {
      for (const surface of [palette.background, palette.sidebar, palette.rail]) {
        expect(contrastRatio(color, surface)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe("texte du thème sombre", () => {
  it("n'est plus un blanc pur, mais reste très lisible sur chaque fond", () => {
    expect(darkPalette.text).not.toBe("#FFFFFF");
    expect(darkPalette.text).not.toBe("#FAFAFA");
    for (const surface of ["background", "surface", "sidebar", "surfaceElevated"] as const) {
      expect(contrastRatio(darkPalette.text, darkPalette[surface])).toBeGreaterThanOrEqual(7);
    }
  });

  it("garde un écart net avec le texte grisé", () => {
    expect(contrastRatio(darkPalette.text, darkPalette.background)).toBeGreaterThan(
      contrastRatio(darkPalette.textMuted, darkPalette.background),
    );
  });
});

describe("lightenAccent", () => {
  it("tire l'accent vers le blanc, à moitié par défaut", () => {
    expect(lightenAccent("#000000")).toBe("#808080");
  });

  it("garde l'accent tel quel à 0 et rend du blanc à 1", () => {
    expect(lightenAccent("#107FEA", 0)).toBe("#107FEA");
    expect(lightenAccent("#107FEA", 1)).toBe("#FFFFFF");
  });

  it("rend l'accent plus clair, donc plus lumineux sur fond sombre", () => {
    expect(contrastRatio(lightenAccent("#107FEA"), "#000000")).toBeGreaterThan(
      contrastRatio("#107FEA", "#000000"),
    );
  });

  it("laisse une valeur qui n'est pas une couleur hexadécimale telle quelle", () => {
    expect(lightenAccent("bleu")).toBe("bleu");
  });
});
