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
export type UseCase = "landing" | "app" | "brand" | "image";

export const TONES: { value: Tone; label: string; note: string }[] = [
  {
    value: "editorial",
    label: "Editorial",
    note: "Measured, typographic, intentional",
  },
  {
    value: "minimal",
    label: "Minimal",
    note: "Fewer elements, sharper hierarchy",
  },
  {
    value: "cinematic",
    label: "Cinematic",
    note: "Atmospheric, image-led, dramatic",
  },
  {
    value: "playful",
    label: "Playful",
    note: "Color-forward, loose, human",
  },
];

export const USE_CASES: {
  value: UseCase;
  label: string;
  note: string;
  hint: string;
}[] = [
  {
    value: "landing",
    label: "Landing page",
    note: "Hero, section, or full page",
    hint: "a portfolio for a ceramic artist",
  },
  {
    value: "app",
    label: "App screen",
    note: "Mobile or desktop UI",
    hint: "a habit tracker for slow mornings",
  },
  {
    value: "brand",
    label: "Brand direction",
    note: "Palette, type, and mood",
    hint: "a small-batch coffee roaster",
  },
  {
    value: "image",
    label: "AI image",
    note: "Prompt for an image model",
    hint: "a ceramic vase on a sunlit windowsill",
  },
];

export type PromptSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
};

export type BuiltPrompt = {
  sections: PromptSection[];
  text: string;
};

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

function colorDistance(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
): number {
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
      const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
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
      const base = palette[0] ?? {
        r: 17,
        g: 17,
        b: 17,
        hex: "#111111",
        share: 1,
      };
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
      orientation:
        aspect > 1.08 ? "landscape" : aspect < 0.92 ? "portrait" : "square",
      palette: palette.slice(0, 6),
      luminance: average,
      contrast,
      temperature:
        warmthAverage > 9 ? "warm" : warmthAverage < -9 ? "cool" : "neutral",
      light:
        average < 0.3 ? "low-key" : average > 0.68 ? "high-key" : "balanced",
      contrastLabel:
        contrast < 0.1 ? "soft" : contrast > 0.23 ? "high" : "medium",
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

type PaletteRoles = {
  ground: PaletteColor;
  ink: PaletteColor;
  accent: PaletteColor;
  support: PaletteColor[];
};

function paletteRoles(stats: ImageStats, tone: Tone): PaletteRoles {
  const byLight = [...stats.palette].sort(
    (a, b) => luminance(a.r, a.g, a.b) - luminance(b.r, b.g, b.b),
  );
  const dark = byLight[0] ?? stats.palette[0];
  const light = byLight[byLight.length - 1] ?? stats.palette[0];
  const inverted = tone === "cinematic";
  const ground = inverted ? dark : light;
  const ink = inverted ? light : dark;
  const candidates = stats.palette.filter(
    (color) => color.hex !== ground.hex && color.hex !== ink.hex,
  );
  const accent =
    [...candidates].sort(
      (a, b) => saturation(b.r, b.g, b.b) - saturation(a.r, a.g, a.b),
    )[0] ??
    candidates[0] ??
    ground;
  const support = stats.palette
    .filter(
      (color) =>
        color.hex !== ground.hex &&
        color.hex !== ink.hex &&
        color.hex !== accent.hex,
    )
    .slice(0, 2);

  return { ground, ink, accent, support };
}

function cleanContext(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/, "")
    .slice(0, 180);
}

function assignment(useCase: UseCase, context: string): string {
  const subject = cleanContext(context);
  switch (useCase) {
    case "app":
      return subject
        ? `Design an app screen for ${subject}.`
        : "Design an app screen that translates the reference image into a clear, usable interface.";
    case "brand":
      return subject
        ? `Develop a concise brand direction for ${subject}.`
        : "Develop a concise brand direction from the visual language in the reference image.";
    case "image":
      return subject
        ? `Create an original image of ${subject}.`
        : "Create an original image that carries the reference image's visual language.";
    default:
      return subject
        ? `Design a landing page for ${subject}.`
        : "Design a landing page that translates the reference image into a clear, usable layout.";
  }
}

function layoutDirection(stats: ImageStats, useCase: UseCase): string {
  if (useCase === "app") {
    if (stats.orientation === "portrait") {
      return "Use the tall proportions for a feed, detail, or full-screen media view.";
    }
    if (stats.orientation === "square") {
      return "Use the square proportions for a card or a compact media moment.";
    }
    return "Use the wide proportions for a media panel inside the interface, not as wallpaper behind every control.";
  }

  if (useCase === "brand") {
    if (stats.orientation === "portrait") {
      return "Use a tall crop as the default image ratio and keep the surrounding layout narrow and deliberate.";
    }
    if (stats.orientation === "square") {
      return "Use a square crop as the default image ratio and build the system around a centered frame.";
    }
    return "Use a wide horizontal crop as the default image ratio and build layouts around a generous field.";
  }

  if (useCase === "image") {
    if (stats.orientation === "portrait") {
      return "Compose in a tall portrait frame and let the subject fill the vertical space.";
    }
    if (stats.orientation === "square") {
      return "Compose in a square frame with a centered subject and generous breathing room.";
    }
    return "Compose in a wide landscape frame with room around the subject.";
  }

  if (stats.orientation === "portrait") {
    return "Use a split layout with a tall image column and a narrow measure of type.";
  }
  if (stats.orientation === "square") {
    return "Center the composition and keep generous margins around the image.";
  }
  return "Use a wide, full-bleed frame and keep the headline in the calmer third.";
}

function toneDirection(tone: Tone): string {
  switch (tone) {
    case "minimal":
      return "Reduce the result to one clear thought: generous negative space, a short headline, one deliberate accent, and nothing competing for attention.";
    case "cinematic":
      return "Build atmosphere first: let the visual field carry the frame, keep the type restrained, and use deep contrast and scale deliberately.";
    case "playful":
      return "Make room for one surprising gesture: use the accent as a graphic move, keep the composition slightly off-balance, and let the type feel human.";
    default:
      return "Treat the result like a printed spread: strong hierarchy, a confident headline, a measured grid, and one detail that rewards a second look.";
  }
}

function useCaseDirection(useCase: UseCase): string {
  switch (useCase) {
    case "app":
      return "Keep one task per screen, make the primary action obvious, and let secondary controls recede. Translate the reference into the interface's visual language rather than using it as wallpaper.";
    case "brand":
      return "Turn the reference into a small system: color roles, type behavior, spacing, image treatment, and a clear set of voice words.";
    case "image":
      return "Build the frame around one subject and one light source. Use negative space deliberately, keep the palette limited, and describe materials rather than naming styles.";
    default:
      return "Build around a single focal point. Keep the first screen understandable without scrolling, and let the reference's proportions shape the hero.";
  }
}

function colorDirection(useCase: UseCase): string {
  if (useCase === "image") {
    return "Use the ground as the atmosphere, ink for silhouettes and depth, and the accent as a single focal gesture. Keep the palette limited to the colors above.";
  }
  return "Use the ground as the dominant field, ink for type, and the accent in one or two deliberate moments. Push the ground and ink further apart if the type needs more contrast.";
}

function toneRequirement(tone: Tone): string {
  switch (tone) {
    case "minimal":
      return "Remove anything that does not earn its place.";
    case "cinematic":
      return "Protect the shadows and let contrast do the work.";
    case "playful":
      return "Allow one off-balance gesture, but keep the hierarchy legible.";
    default:
      return "Choose a display face with character and a quiet sans for reading.";
  }
}

function requirements(useCase: UseCase, tone: Tone): string[] {
  const base = [
    "Translate, don't reproduce: keep the reference's visual logic, not its exact subject.",
    "Use the palette by role, not as an even distribution.",
    "Keep one focal point and enough negative space for the composition to breathe.",
    toneRequirement(tone),
  ];

  switch (useCase) {
    case "app":
      base.push(
        "Include default, loading, and error states where they apply; keep touch targets and focus states visible.",
      );
      break;
    case "brand":
      base.push(
        "Include a type pairing, an image treatment, and three to five voice words.",
      );
      break;
    case "image":
      base.push(
        "Describe light, material, and framing; avoid text, logos, watermarks, and extra subjects.",
      );
      break;
    default:
      base.push(
        "Write real copy; no lorem ipsum, generic marketing language, or decorative clutter.",
      );
  }

  return base;
}

function deliverable(useCase: UseCase): string {
  switch (useCase) {
    case "app":
      return "A screen-level direction: layout, hierarchy, component states, type treatment, color roles, and one signature detail.";
    case "brand":
      return "A one-page brand direction: palette with roles, type pairing, image treatment, layout principles, and three to five voice words.";
    case "image":
      return "A concise image-generation prompt: subject, environment, composition, lighting, palette, texture, framing, and mood.";
    default:
      return "A production-ready landing-page direction: section order, hero copy, type treatment, color roles, spacing rhythm, and one distinctive interaction.";
  }
}

function moodWords(stats: ImageStats, tone: Tone): string {
  const light =
    stats.light === "low-key"
      ? "intimate"
      : stats.light === "high-key"
        ? "open"
        : "even";
  const contrast =
    stats.contrastLabel === "high"
      ? "crisp"
      : stats.contrastLabel === "soft"
        ? "soft-edged"
        : "balanced";
  const toneMood =
    tone === "editorial"
      ? "composed"
      : tone === "minimal"
        ? "restrained"
        : tone === "cinematic"
          ? "atmospheric"
          : "bright";

  return `${stats.temperature}, ${light}, ${contrast}, ${toneMood}`;
}

export function buildPrompt(
  stats: ImageStats,
  useCase: UseCase,
  tone: Tone,
  context = "",
): BuiltPrompt {
  const roles = paletteRoles(stats, tone);
  const palette = stats.palette.map((color) => color.hex).join(", ");
  const support = roles.support.length
    ? `; support ${roles.support.map((color) => color.hex).join(" and ")}`
    : "";

  const sections: PromptSection[] = [
    {
      heading: "BRIEF",
      paragraphs: [
        assignment(useCase, context),
        useCase === "image"
          ? "Use the reference as art direction: palette, light, texture, and mood. Do not copy its subject or composition literally."
          : "Use the reference as visual DNA, not as content to copy. Translate its color, composition, and mood into a clear, usable result.",
      ],
    },
    {
      heading: "VISUAL DNA",
      bullets: [
        `Palette (sampled): ${palette}.`,
        `Recommended roles: ${roles.ground.hex} ground, ${roles.ink.hex} ink, ${roles.accent.hex} accent${support}.`,
        `Composition: ${stats.width} × ${stats.height}px, ${stats.aspectLabel} ${stats.orientation}. ${layoutDirection(stats, useCase)}`,
        `Light: ${stats.light} exposure, ${stats.contrastLabel} tonal separation, ${stats.temperature} overall.`,
        `Mood: ${moodWords(stats, tone)}.`,
      ],
    },
    {
      heading: "DIRECTION",
      paragraphs: [
        toneDirection(tone),
        useCaseDirection(useCase),
        colorDirection(useCase),
      ],
    },
    {
      heading: "REQUIREMENTS",
      bullets: requirements(useCase, tone),
    },
    {
      heading: "DELIVERABLE",
      paragraphs: [deliverable(useCase)],
    },
  ];

  const text = sections
    .map((section) => {
      const paragraphs = section.paragraphs?.join("\n\n") ?? "";
      const bullets = section.bullets?.map((item) => `- ${item}`).join("\n") ?? "";
      return [section.heading, paragraphs, bullets].filter(Boolean).join("\n");
    })
    .join("\n\n");

  return { sections, text };
}
