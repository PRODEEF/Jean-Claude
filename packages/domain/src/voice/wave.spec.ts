import { waveformSamples } from "./hud";
import { waveShapes } from "./wave-geometry";
import {
  DEFAULT_WAVE_SETTINGS,
  parseWaveSettings,
  WAVE_PALETTES,
  WAVE_STYLES,
  waveColors,
} from "./wave-style";

const input = (mirror: boolean) => ({
  samples: waveformSamples(1.2, 0.8, 64),
  width: 600,
  height: 200,
  thickness: 3,
  mirror,
  seconds: 1.2,
});

describe("waveShapes", () => {
  it.each(WAVE_STYLES)("dessine l'onde « %s » sans valeur aberrante", (style) => {
    for (const mirror of [true, false]) {
      const shapes = waveShapes(style, input(mirror));
      expect(shapes.length).toBeGreaterThan(0);
      for (const shape of shapes) {
        expect(shape.d.length).toBeGreaterThan(0);
        expect(shape.d).not.toMatch(/NaN|Infinity/);
      }
    }
  });

  it("ajoute des rubans en miroir", () => {
    expect(waveShapes("ribbons", input(true)).length).toBeGreaterThan(
      waveShapes("ribbons", input(false)).length,
    );
  });

  it("garde un trait de repos quand la voix se tait", () => {
    const quiet = { ...input(true), samples: waveformSamples(1, 0, 64) };
    for (const style of WAVE_STYLES) {
      expect(waveShapes(style, quiet).length).toBeGreaterThan(0);
    }
  });
});

describe("parseWaveSettings", () => {
  it("rend les réglages par défaut sans rien de lisible", () => {
    expect(parseWaveSettings(null)).toEqual(DEFAULT_WAVE_SETTINGS);
    expect(parseWaveSettings("pas du json")).toEqual(DEFAULT_WAVE_SETTINGS);
  });

  it("garde ce qui est valide et remplace le reste, champ par champ", () => {
    const parsed = parseWaveSettings({ style: "ecg", palette: "inconnue", thickness: "bold" });
    expect(parsed.style).toBe("ecg");
    expect(parsed.thickness).toBe("bold");
    expect(parsed.palette).toBe(DEFAULT_WAVE_SETTINGS.palette);
  });

  it("refuse des couleurs personnalisées mal formées", () => {
    expect(parseWaveSettings({ custom: ["rouge", "#FFF", "#000000"] }).custom).toEqual(
      DEFAULT_WAVE_SETTINGS.custom,
    );
  });
});

describe("waveColors", () => {
  it("suit la palette choisie", () => {
    expect(waveColors({ ...DEFAULT_WAVE_SETTINGS, palette: "braise" }, "#0F76DA")).toEqual(
      WAVE_PALETTES.braise.colors,
    );
  });

  it("prend la couleur d'assistant pour « accent »", () => {
    expect(waveColors({ ...DEFAULT_WAVE_SETTINGS, palette: "accent" }, "#0F76DA")).toEqual([
      "#0F76DA",
      "#0F76DA",
      "#0F76DA",
    ]);
  });
});
