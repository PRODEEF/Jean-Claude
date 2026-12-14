import { waveformSamples } from "./hud";
import { waveShapes } from "./wave-geometry";
import {
  DEFAULT_WAVE_SETTINGS,
  parseWaveSettings,
  WAVE_PALETTES,
  WAVE_SPEED_FACTOR,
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

describe("nouvelles familles d'onde", () => {
  it("la soie et le relief empilent des dizaines de filets", () => {
    expect(waveShapes("silk", input(false)).length).toBeGreaterThanOrEqual(18);
    expect(waveShapes("relief", input(false)).length).toBeGreaterThanOrEqual(12);
  });

  it("l'énergie ferme ses voiles pour les remplir", () => {
    const veils = waveShapes("energy", input(true)).filter((shape) => !shape.stroke);
    expect(veils.length).toBeGreaterThan(0);
    for (const veil of veils) expect(veil.d.endsWith("Z")).toBe(true);
  });
});

describe("vitesse et suivi de la voix", () => {
  it("accélère de lente à rapide", () => {
    expect(WAVE_SPEED_FACTOR.slow).toBeLessThan(WAVE_SPEED_FACTOR.normal);
    expect(WAVE_SPEED_FACTOR.normal).toBeLessThan(WAVE_SPEED_FACTOR.fast);
  });

  it("relit la vitesse et le suivi, et retombe sur le défaut sinon", () => {
    expect(parseWaveSettings({ speed: "fast", followVoice: false })).toMatchObject({
      speed: "fast",
      followVoice: false,
    });
    expect(parseWaveSettings({ speed: "turbo" }).speed).toBe(DEFAULT_WAVE_SETTINGS.speed);
    expect(parseWaveSettings({}).followVoice).toBe(true);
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
