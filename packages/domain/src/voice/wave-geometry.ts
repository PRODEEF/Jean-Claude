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
  /** Faux : pas de halo pour ce tracé (les filets fins : vingt halos d'un coup brouilleraient l'image). */
  halo?: boolean;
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

/** Valeur de l'onde à une position fractionnaire ; hors de l'onde, ses extrémités (nulles). */
function sampleAt(samples: readonly number[], position: number): number {
  const last = samples.length - 1;
  const p = Math.min(last, Math.max(0, position));
  const i = Math.floor(p);
  const a = samples[i] ?? 0;
  const b = samples[Math.min(last, i + 1)] ?? a;
  return a + (b - a) * (p - i);
}

/**
 * Une couche de l'onde décalée de `shift` échantillons (l'onde voyage d'une couche à l'autre) et
 * affinée sur les bords, pour que les couches se rejoignent aux deux extrémités.
 */
function layerPoints(
  input: WaveInput,
  shift: number,
  scale: number,
  centerY: number,
  halfHeight: number,
): [number, number][] {
  const n = input.samples.length;
  return input.samples.map((_, i) => {
    const x = i / (n - 1);
    const taper = Math.sin(Math.PI * x) ** 0.7;
    const value = sampleAt(input.samples, i + shift) * taper;
    return [x * input.width, centerY - value * scale * halfHeight] as [number, number];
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

/** Soie : un faisceau de filets fins qui se déploie en nappe, comme des fils de soie dans le vent. */
function silk(input: WaveInput): WaveShape[] {
  const { height, mirror } = input;
  const count = 18;
  const shapes: WaveShape[] = [];
  for (let k = 0; k < count; k += 1) {
    const t = (k / (count - 1)) * 2 - 1;
    const near = 1 - Math.abs(t);
    const points = layerPoints(
      input,
      t * 16,
      1 - Math.abs(t) * 0.45,
      height / 2 + t * height * 0.05,
      (height / 2) * 0.9,
    );
    shapes.push({
      d: smooth(points),
      stroke: true,
      weight: 0.3 + near * 0.25,
      opacity: 0.25 + near * 0.6,
      halo: false,
    });
    if (mirror) {
      shapes.push({
        d: smooth(
          layerPoints(
            input,
            t * 16 + 4,
            -(1 - Math.abs(t) * 0.45) * 0.85,
            height / 2 - t * height * 0.05,
            (height / 2) * 0.9,
          ),
        ),
        stroke: true,
        weight: 0.25 + near * 0.2,
        opacity: 0.15 + near * 0.4,
        halo: false,
      });
    }
  }
  return shapes;
}

/** Énergie : des voiles translucides superposés, qui s'additionnent en un cœur lumineux. */
function energy(input: WaveInput): WaveShape[] {
  const { height, mirror } = input;
  const mid = height / 2;
  const half = mid * 0.92;
  const layers = 7;
  const shapes: WaveShape[] = [];
  for (let j = 0; j < layers; j += 1) {
    const shift = (j - (layers - 1) / 2) * 3.2;
    const scale = 1 - j * 0.11;
    const top = layerPoints(input, shift, scale, mid, half);
    const bottom = mirror
      ? layerPoints(input, shift + 2, -scale * 0.92, mid, half)
      : layerPoints(input, shift, 0, mid, half);
    const veil = `${smooth(top)}${smooth([...bottom].reverse()).replace(/^M/, "L")}Z`;
    shapes.push({ d: veil, stroke: false, weight: 1, opacity: 0.14 });
    shapes.push({ d: smooth(top), stroke: true, weight: 0.4, opacity: 0.55, halo: false });
    if (mirror) {
      shapes.push({ d: smooth(bottom), stroke: true, weight: 0.3, opacity: 0.35, halo: false });
    }
  }
  return shapes;
}

/** Relief : un paysage filaire, des courbes en perspective reliées entre elles comme un maillage. */
function relief(input: WaveInput): WaveShape[] {
  const { width, height } = input;
  const rows = 12;
  const columns = 18;
  const n = input.samples.length;
  const centerX = width / 2;
  const grid: [number, number][][] = [];
  const shapes: WaveShape[] = [];
  for (let r = 0; r < rows; r += 1) {
    const depth = r / (rows - 1);
    // Le fond (peu de relief) en haut, l'avant (grandes vagues) en bas : tout reste dans le cadre.
    const baseY = height * (0.3 + depth * 0.38);
    const row = layerPoints(input, r * 2.4, 1, baseY, height * (0.08 + depth * 0.2)).map(
      ([x, y]) => [centerX + (x - centerX) * (0.72 + depth * 0.28), y] as [number, number],
    );
    grid.push(row);
    shapes.push({
      d: smooth(row),
      stroke: true,
      weight: 0.35 + depth * 0.5,
      opacity: 0.3 + depth * 0.65,
      halo: depth > 0.8,
    });
  }
  let mesh = "";
  for (let c = 0; c < columns; c += 1) {
    const i = Math.round((c / (columns - 1)) * (n - 1));
    for (let r = 0; r < rows - 1; r += 1) {
      const a = grid[r]?.[i];
      const b = grid[r + 1]?.[i];
      if (a && b) mesh += `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`;
    }
  }
  shapes.push({ d: mesh, stroke: true, weight: 0.25, opacity: 0.3, halo: false });
  return shapes;
}

/** Spectre : des barres fines en lobes, un cœur plus vif, et des filets d'onde par-dessus. */
function spectrum(input: WaveInput): WaveShape[] {
  const { samples, width, height, mirror } = input;
  const count = Math.max(14, Math.min(110, Math.floor(width / 6)));
  const mid = height / 2;
  const level = samples.map((v) => Math.abs(v));
  const at = (i: number) => level[Math.min(level.length - 1, Math.max(0, i))] ?? 0;
  let outer = "";
  let core = "";
  for (let i = 0; i < count; i += 1) {
    const center = Math.round((i / (count - 1)) * (samples.length - 1));
    // Lissage sur les voisines : les barres forment des lobes au lieu d'un hérissement.
    const smoothed =
      (at(center - 2) + at(center - 1) + at(center) + at(center + 1) + at(center + 2)) / 5;
    const x = (i / (count - 1)) * width;
    const halfOuter = Math.max(2, smoothed * mid * 1.7);
    const halfCore = halfOuter * 0.55;
    const range = (h: number) => `M${f(x)} ${f(mirror ? mid - h : mid)}L${f(x)} ${f(mid + h)}`;
    outer += range(halfOuter);
    core += range(halfCore);
  }
  const shapes: WaveShape[] = [
    { d: outer, stroke: true, weight: 0.5, opacity: 0.45, halo: false },
    { d: core, stroke: true, weight: 0.5, opacity: 0.95 },
  ];
  for (const [shift, scale] of [
    [0, 0.55],
    [6, 0.42],
    [12, 0.3],
    [18, 0.2],
  ] as const) {
    shapes.push({
      d: smooth(layerPoints(input, shift, scale, mid, mid)),
      stroke: true,
      weight: 0.25,
      opacity: 0.55,
      halo: false,
    });
  }
  return shapes;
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
  silk,
  energy,
  relief,
  spectrum,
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
