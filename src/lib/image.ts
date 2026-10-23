export type PaletteColor = {
  hex: string;
  r: number;
  g: number;
  b: number;
  share: number;
};

export type ImageStats = {
  width: number;
  height: number;
  aspect: number;
  aspectLabel: string;
  orientation: "landscape" | "portrait" | "square";
  palette: PaletteColor[];
  luminance: number;
  contrast: number;
  temperature: "warm" | "cool" | "neutral";
  light: "low-key" | "balanced" | "high-key";
  contrastLabel: "soft" | "medium" | "high";
};

export type Tone = "editorial" | "minimal" | "cinematic" | "playful";
export type Target = "elementor" | "gutenberg" | "raw" | "react";

export const TONES: { value: Tone; label: string; note: string }[] = [
  { value: "editorial", label: "Editorial", note: "Measured, typographic, intentional" },
  { value: "minimal", label: "Minimal", note: "Fewer elements, sharper hierarchy" },
  { value: "cinematic", label: "Cinematic", note: "Atmospheric, image-led, dramatic" },
  { value: "playful", label: "Playful", note: "Color-forward, loose, human" },
];

export const TARGETS: { value: Target; label: string; note: string }[] = [
  { value: "elementor", label: "Elementor", note: "HTML widget block" },
  { value: "gutenberg", label: "Gutenberg", note: "Custom HTML block" },
  { value: "raw", label: "Raw HTML", note: "Self-contained section" },
  { value: "react", label: "React", note: "Component + CSS" },
];

const SAMPLE_SIZE = 128;

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function aspectLabel(width: number, height: number): string {
  if (!width || !height) return "unknown";
  const divisor = gcd(width, height);
  const w = Math.round(width / divisor);
  const h = Math.round(height / divisor);
  if (w <= 24 && h <= 24) return `${w}:${h}`;
  return `${(width / height).toFixed(2)}:1`;
}

function loadImage(file: File): Promise<{ image: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The browser could not open that image."));
    };
    image.src = url;
  });
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((channel) =>
      Math.round(Math.max(0, Math.min(255, channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function luminance(r: number, g: number, b: number): number {
  const channels = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928
      ? value / 12.92
      : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function saturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

function colorDistance(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }): number {
  return Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);
}

export async function analyzeImage(file: File): Promise<ImageStats> {
  const { image, url } = await loadImage(file);
  try {
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (!width || !height) throw new Error("That image has no dimensions.");

    const canvas = document.createElement("canvas");
    const scale = Math.min(1, SAMPLE_SIZE / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas is unavailable in this browser.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;

    const buckets = new Map<
      string,
      { r: number; g: number; b: number; count: number }
    >();
    let total = 0;
    let sumLuminance = 0;
    let sumSquares = 0;
    let warmth = 0;

    for (let index = 0; index < pixels.length; index += 4) {
      const alpha = pixels[index + 3];
      if (alpha < 160) continue;
      const r = pixels[index];
      const g = pixels[index + 1];
      const b = pixels[index + 2];
      const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        bucket.count += 1;
      } else {
        buckets.set(key, { r, g, b, count: 1 });
      }
      const lum = luminance(r, g, b);
      sumLuminance += lum;
      sumSquares += lum * lum;
      warmth += r - b;
      total += 1;
    }

    if (total === 0) throw new Error("That image has no visible pixels.");

    const candidates = [...buckets.values()]
      .map((bucket) => ({
        r: bucket.r / bucket.count,
        g: bucket.g / bucket.count,
        b: bucket.b / bucket.count,
        count: bucket.count,
      }))
      .sort((a, b) => b.count - a.count);

    const chosen: typeof candidates = [];
    for (const candidate of candidates) {
      if (chosen.every((color) => colorDistance(color, candidate) >= 46)) {
        chosen.push(candidate);
      }
      if (chosen.length >= 6) break;
    }

    const palette = chosen.map((color) => ({
      hex: toHex(color.r, color.g, color.b),
      r: color.r,
      g: color.g,
      b: color.b,
      share: color.count / total,
    }));

    while (palette.length < 3) {
      const base = palette[0] ?? { r: 17, g: 17, b: 17, hex: "#111111", share: 1 };
      const shade = palette.length;
      const factor = shade === 1 ? 1.45 : 0.62;
      palette.push({
        hex: toHex(base.r * factor, base.g * factor, base.b * factor),
        r: Math.min(255, base.r * factor),
        g: Math.min(255, base.g * factor),
        b: Math.min(255, base.b * factor),
        share: 0,
      });
    }

    const average = sumLuminance / total;
    const variance = Math.max(0, sumSquares / total - average * average);
    const contrast = Math.sqrt(variance);
    const warmthAverage = warmth / total;
    const aspect = width / height;

    return {
      width,
      height,
      aspect,
      aspectLabel: aspectLabel(width, height),
      orientation: aspect > 1.08 ? "landscape" : aspect < 0.92 ? "portrait" : "square",
      palette: palette.slice(0, 6),
      luminance: average,
      contrast,
      temperature:
        warmthAverage > 9 ? "warm" : warmthAverage < -9 ? "cool" : "neutral",
      light: average < 0.3 ? "low-key" : average > 0.68 ? "high-key" : "balanced",
      contrastLabel: contrast < 0.1 ? "soft" : contrast > 0.23 ? "high" : "medium",
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareForAI(file: File): Promise<File> {
  const { image, url } = await loadImage(file);
  try {
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = Math.min(1, 1024 / Math.max(1, longest));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable in this browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.86),
    );
    if (!blob) throw new Error("The image could not be prepared for analysis.");
    return new File([blob], "image-to-prompt.jpg", { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function localDescription(stats: ImageStats): string {
  const [dominant, second] = stats.palette;
  return `A ${stats.orientation} ${stats.aspectLabel} composition with a ${stats.temperature} palette, ${stats.light} exposure, and ${stats.contrastLabel} tonal separation. ${dominant.hex} is the dominant field${second ? `, supported by ${second.hex}` : ""}.`;
}

function toneDirection(tone: Tone): string {
  switch (tone) {
    case "minimal":
      return "Reduce the layout to one clear thought. Generous negative space, a short headline, one deliberate accent, and nothing competing for attention.";
    case "cinematic":
      return "Build atmosphere first. Let the visual field carry the section, with a restrained type treatment, deep contrast, and a slow sense of scale.";
    case "playful":
      return "Allow a little surprise. Use the accent as a graphic gesture, an off-balance composition, and type that feels human rather than corporate.";
    default:
      return "Treat the page like a printed spread. Strong hierarchy, a confident headline, a measured grid, and one detail that rewards a second look.";
  }
}

const TARGET_INSTRUCTIONS: Record<Target, string> = {
  elementor:
    "Deliver a self-contained HTML/CSS block that can be pasted into an Elementor HTML widget.",
  gutenberg:
    "Deliver a self-contained HTML/CSS block that can be pasted into a Gutenberg Custom HTML block.",
  raw: "Deliver a self-contained HTML/CSS section with one style block and no build step.",
  react:
    "Deliver a single React component plus the CSS needed to render it. Keep the component accessible and dependency-free.",
};

export function buildPrompt(
  stats: ImageStats,
  description: string,
  tone: Tone,
  target: Target,
): string {
  const palette = stats.palette
    .map(
      (color) =>
        `- ${color.hex}${color.share > 0 ? ` (${Math.round(color.share * 100)}%)` : ""}`,
    )
    .join("\n");

  return `DESIGN A PAGE SECTION FOR ${TARGETS.find((item) => item.value === target)?.label.toUpperCase()} FROM THIS IMAGE

IMAGE READ
${description}

PALETTE
${palette}

COMPOSITION
- ${stats.width} × ${stats.height}px, ${stats.aspectLabel} ${stats.orientation}.
- ${stats.light} overall exposure; ${stats.contrastLabel} tonal separation.
- ${stats.temperature} color temperature.

DIRECTION
${toneDirection(tone)}

TRANSLATION RULES
- Do not reproduce the image literally. Translate its composition, palette, and mood into a layout.
- Use the lightest field as the page ground, the darkest as the ink, and the most saturated color as the accent.
- Let the image's aspect ratio influence the hero's proportions.
- Keep body copy short, legible, and specific. Avoid generic marketing language.
- Include a visible focus state and a reduced-motion fallback.

DELIVERABLE
${TARGET_INSTRUCTIONS[target]}`;
}

function colorToRgb(hex: string): { r: number; g: number; b: number } {
  const value = hex.replace("#", "");
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

function mix(a: string, b: string, amount: number): string {
  const first = colorToRgb(a);
  const second = colorToRgb(b);
  return toHex(
    first.r + (second.r - first.r) * amount,
    first.g + (second.g - first.g) * amount,
    first.b + (second.b - first.b) * amount,
  );
}

function buildCodeColors(stats: ImageStats) {
  const sorted = [...stats.palette].sort(
    (a, b) => luminance(a.r, a.g, a.b) - luminance(b.r, b.g, b.b),
  );
  const ink = sorted[0]?.hex ?? "#111111";
  const paper = sorted[sorted.length - 1]?.hex ?? "#f2eee5";
  const saturated = [...stats.palette].sort(
    (a, b) => saturation(b.r, b.g, b.b) - saturation(a.r, a.g, a.b),
  )[0];
  const accent =
    saturated && colorDistance(saturated, colorToRgb(ink)) > 32
      ? saturated.hex
      : stats.palette[Math.min(2, stats.palette.length - 1)]?.hex ?? "#ff4d2e";
  const muted = mix(ink, paper, 0.48);
  const line = mix(ink, paper, 0.8);
  return { ink, paper, accent, muted, line };
}

const COPY: Record<Tone, { headline: string; body: string; cta: string }> = {
  editorial: {
    headline: "A study in quiet contrast.",
    body: "A composed hero section built around a measured grid, a generous field of color, and type that knows when to stop.",
    cta: "Read the direction",
  },
  minimal: {
    headline: "Less, but with intent.",
    body: "A spare layout with one strong idea, one useful action, and enough space for the visual to do its work.",
    cta: "See the system",
  },
  cinematic: {
    headline: "A frame that holds.",
    body: "A deep, atmospheric hero for a story that begins with an image and ends with a clear invitation.",
    cta: "Enter the frame",
  },
  playful: {
    headline: "Make room for a little surprise.",
    body: "A bright, off-balance composition that uses color as a gesture and leaves the door open for a second look.",
    cta: "Take a closer look",
  },
};

function buildCss(stats: ImageStats, tone: Tone): string {
  const colors = buildCodeColors(stats);
  const radius = tone === "playful" ? "28px" : tone === "minimal" ? "2px" : "14px";
  return `:root {
  --ink: ${colors.ink};
  --paper: ${colors.paper};
  --accent: ${colors.accent};
  --muted: ${colors.muted};
  --line: ${colors.line};
  --radius: ${radius};
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: Inter, system-ui, -apple-system, sans-serif;
}

.image-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(320px, 0.92fr);
  min-height: 78vh;
  gap: clamp(28px, 5vw, 72px);
  align-items: stretch;
  padding: clamp(28px, 5vw, 64px);
  background: var(--paper);
}

.image-hero__copy {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
}

.eyebrow {
  margin: 0 0 24px;
  color: var(--muted);
  font: 500 11px/1.2 "IBM Plex Mono", monospace;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.image-hero h1 {
  max-width: 11ch;
  margin: 0;
  font-family: Georgia, "Times New Roman", serif;
  font-size: clamp(3.2rem, 7vw, 7rem);
  font-weight: 400;
  letter-spacing: -0.06em;
  line-height: 0.88;
}

.lede {
  max-width: 42ch;
  margin: clamp(24px, 4vw, 42px) 0 0;
  color: var(--muted);
  font-size: clamp(0.95rem, 1.2vw, 1.1rem);
  line-height: 1.65;
}

.button {
  display: inline-flex;
  margin-top: 32px;
  padding: 13px 17px;
  border: 1px solid var(--ink);
  border-radius: 999px;
  background: var(--accent);
  color: var(--ink);
  font: 600 11px/1 "IBM Plex Mono", monospace;
  letter-spacing: 0.08em;
  text-decoration: none;
  text-transform: uppercase;
}

.image-hero__visual {
  position: relative;
  min-height: 420px;
  overflow: hidden;
  border-radius: var(--radius);
  background:
    radial-gradient(circle at 30% 26%, var(--accent), transparent 34%),
    linear-gradient(145deg, var(--muted), var(--ink) 76%);
  isolation: isolate;
}

.image-hero__visual::before {
  position: absolute;
  inset: 14%;
  border: 1px solid color-mix(in srgb, var(--paper) 55%, transparent);
  border-radius: 50%;
  content: "";
  transform: rotate(-18deg);
}

.image-hero__visual::after {
  position: absolute;
  right: -18%;
  bottom: -20%;
  width: 72%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--paper);
  content: "";
  mix-blend-mode: screen;
  opacity: 0.86;
}

.disc {
  position: absolute;
  border-radius: 50%;
}

.disc-a {
  top: 18%;
  left: 14%;
  width: 18%;
  aspect-ratio: 1;
  background: var(--paper);
  opacity: 0.7;
}

.disc-b {
  top: 34%;
  right: 18%;
  width: 9%;
  aspect-ratio: 1;
  border: 1px solid var(--paper);
  opacity: 0.8;
}

@media (max-width: 760px) {
  .image-hero {
    grid-template-columns: 1fr;
    min-height: 0;
    padding: 24px;
  }

  .image-hero h1 {
    max-width: 12ch;
    font-size: clamp(3rem, 14vw, 5.4rem);
  }

  .image-hero__visual {
    min-height: 340px;
  }
}

@media (prefers-reduced-motion: reduce) {
  * { scroll-behavior: auto !important; transition: none !important; }
}`;
}

function buildMarkup(tone: Tone, react: boolean): string {
  const copy = COPY[tone];
  const open = react ? "<>" : "";
  const close = react ? "</>" : "";
  const cls = (value: string) => (react ? `className="${value}"` : `class="${value}"`);
  return `${open}
<section ${cls("image-hero")}>
  <div ${cls("image-hero__copy")}>
    <p ${cls("eyebrow")}>Visual study / 01</p>
    <h1>${copy.headline}</h1>
    <p ${cls("lede")}>${copy.body}</p>
    <a ${cls("button")} href="#">${copy.cta}</a>
  </div>
  <div ${cls("image-hero__visual")} role="img" aria-label="An abstract palette study inspired by the source image.">
    <span ${cls("disc disc-a")}></span>
    <span ${cls("disc disc-b")}></span>
  </div>
</section>
${close}`;
}

export function buildCode(stats: ImageStats, tone: Tone, target: Target): string {
  const css = buildCss(stats, tone);
  if (target === "react") {
    return `// ImageHero.tsx
import "./image-hero.css";

${buildMarkup(tone, true).replace(/^<>\n/, "").replace(/\n<\/>$/, "")}

/* image-hero.css */
${css}`;
  }

  return `<!-- ${TARGET_INSTRUCTIONS[target]} -->
${buildMarkup(tone, false)}

<style>
${css}
</style>`;
}
