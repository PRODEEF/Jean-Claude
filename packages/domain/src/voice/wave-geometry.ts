import type { WaveStyle } from "./wave-style";

/**
 * Les tracés de l'onde, par famille (Rubans, Vague, Barres, Cardio, Oscillo, Points), à partir des
 * échantillons de `waveformSamples`. Fonctions pures : l'écran ne fait que les colorier et les
 * poser, et la même onde se dessine à l'identique sur les quatre plateformes.
 */
export type WaveShape = {
  /** Tracé SVG. */
  d: string;
  /** Trait (sinon, remplissage — les points). */
  stroke: boolean;
  /** Épaisseur relative : 1 pour le trait du réglage, plus pour un halo, moins pour un filet. */
  weight: number;
  opacity: number;
};

export type WaveInput = {
  /** Ordonnées entre -1 et 1, de gauche à droite. */
  samples: readonly number[];
  width: number;
  height: number;
  /** Épaisseur du trait en points. */
  thickness: number;
  /** Onde symétrique par rapport à l'axe central. */
  mirror: boolean;
  /** Temps écoulé, pour les familles dont le dessin voyage. */
  seconds: number;
};

const f = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : "0.0");

function line(points: readonly [number, number][], close = false): string {
  return (
    points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${f(x)} ${f(y)}`).join("") + (close ? "Z" : "")
  );
}

/** Courbe lisse passant par les points (milieux de segments en points de contrôle). */
function smooth(points: readonly [number, number][]): string {
  if (points.length < 3) return line(points);
  let d = `M${f(points[0]![0])} ${f(points[0]![1])}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [x, y] = points[i]!;
    const [nx, ny] = points[i + 1]!;
    d += `Q${f(x)} ${f(y)} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`;
  }
  const last = points[points.length - 1]!;
  return `${d}L${f(last[0])} ${f(last[1])}`;
}

function atX(input: WaveInput, scale = 1, phase = 0): [number, number][] {
  const { samples, width, height } = input;
  const mid = height / 2;
  const n = samples.length;
  return samples.map((value, i) => {
    const shifted = samples[(i + phase + n) % n] ?? value;
    return [(i / (n - 1)) * width, mid - shifted * scale * (height / 2) * 0.9] as [number, number];
  });
}

function ribbons(input: WaveInput): WaveShape[] {
  const out: WaveShape[] = [];
  const layers = [
    { scale: 1, phase: 0, opacity: 0.95, weight: 1 },
    { scale: 0.78, phase: 5, opacity: 0.7, weight: 0.7 },
    { scale: 0.58, phase: 11, opacity: 0.55, weight: 0.55 },
    { scale: 0.4, phase: 17, opacity: 0.4, weight: 0.45 },
    { scale: 0.24, phase: 23, opacity: 0.3, weight: 0.35 },
  ];
  for (const layer of layers) {
    out.push({
      d: smooth(atX(input, layer.scale, layer.phase)),
      stroke: true,
      weight: layer.weight,
      opacity: layer.opacity,
    });
    if (input.mirror) {
      out.push({
        d: smooth(atX(input, -layer.scale, layer.phase + 3)),
        stroke: true,
        weight: layer.weight * 0.8,
        opacity: layer.opacity * 0.6,
      });
    }
  }
  return out;
}

function wave(input: WaveInput): WaveShape[] {
  const top = atX(input, 1);
  const shapes: WaveShape[] = [{ d: smooth(top), stroke: true, weight: 1.4, opacity: 1 }];
  if (input.mirror) {
    shapes.push({ d: smooth(atX(input, -1)), stroke: true, weight: 1.4, opacity: 0.8 });
  }
  return shapes;
}

function bars(input: WaveInput): WaveShape[] {
  const { samples, width, height, mirror } = input;
  const count = Math.max(8, Math.min(72, Math.floor(width / 9)));
  const mid = height / 2;
  let d = "";
  for (let i = 0; i < count; i += 1) {
    const sample = samples[Math.round((i / (count - 1)) * (samples.length - 1))] ?? 0;
    const half = Math.max(2, Math.abs(sample) * (height / 2) * 0.92);
    const x = (i / (count - 1)) * width;
    const from = mirror ? mid - half : mid - (sample > 0 ? half : 0);
    const to = mirror ? mid + half : mid + (sample > 0 ? 0 : half);
    d += `M${f(x)} ${f(from)}L${f(x)} ${f(to)}`;
  }
  return [{ d, stroke: true, weight: 1.6, opacity: 0.95 }];
}

function ecg(input: WaveInput): WaveShape[] {
  const { samples, width, height } = input;
  const mid = height / 2;
  const n = samples.length;
  // Une ligne plate ponctuée de pics aigus : seuls les échantillons qui dépassent un seuil comptent.
  const points: [number, number][] = [];
  samples.forEach((value, i) => {
    const x = (i / (n - 1)) * width;
    const peak = Math.abs(value) > 0.35 ? value * 1.25 : value * 0.12;
    points.push([x, mid - Math.max(-1, Math.min(1, peak)) * (height / 2) * 0.92]);
  });
  return [{ d: line(points), stroke: true, weight: 1, opacity: 1 }];
}

function vintage(input: WaveInput): WaveShape[] {
  const { width, height } = input;
  const mid = height / 2;
  return [
    { d: `M0 ${f(mid)}L${f(width)} ${f(mid)}`, stroke: true, weight: 0.25, opacity: 0.35 },
    { d: smooth(atX(input, 0.8)), stroke: true, weight: 0.8, opacity: 1 },
  ];
}

function dots(input: WaveInput): WaveShape[] {
  const { samples, width, height, thickness, mirror } = input;
  const columns = Math.max(10, Math.min(60, Math.floor(width / 12)));
  const radius = Math.max(1.2, thickness * 0.9);
  const step = radius * 3;
  const mid = height / 2;
  let d = "";
  for (let i = 0; i < columns; i += 1) {
    const sample = samples[Math.round((i / (columns - 1)) * (samples.length - 1))] ?? 0;
    const rows = Math.max(1, Math.round((Math.abs(sample) * (height / 2) * 0.92) / step));
    const x = (i / (columns - 1)) * width;
    for (let r = 0; r < rows; r += 1) {
      const offset = r * step;
      const ys = mirror ? [mid - offset, mid + offset] : [mid - offset * (sample >= 0 ? 1 : -1)];
      for (const y of ys) {
        d += `M${f(x - radius)} ${f(y)}a${f(radius)} ${f(radius)} 0 1 0 ${f(radius * 2)} 0a${f(radius)} ${f(radius)} 0 1 0 ${f(-radius * 2)} 0`;
      }
    }
  }
  return [{ d, stroke: false, weight: 1, opacity: 0.95 }];
}

const BUILDERS: Record<WaveStyle, (input: WaveInput) => WaveShape[]> = {
  ribbons,
  wave,
  bars,
  ecg,
  vintage,
  dots,
};

/** Les tracés de la famille choisie. */
export function waveShapes(style: WaveStyle, input: WaveInput): WaveShape[] {
  return BUILDERS[style](input);
}
