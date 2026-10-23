<div align="center">
  <img src="assets/icon.svg" width="68" height="68" alt="Image to Prompt mark" />
  <h1>Image to Prompt</h1>
  <p><em>A visual direction, extracted.</em></p>
  <p><strong>Read an image's palette, composition, light, and temperature, then turn that read into a practical prompt and a starter scaffold.</strong><br />
  Local analysis by default. An optional Cloudflare Workers AI vision pass adds a plain-language description.<br />
  No account, no stock prompt library, no claim of pixel-perfect recreation.</p>

  <p>
    <a href="https://image-to-prompt-2z7.pages.dev/"><img src="https://img.shields.io/badge/live-image--to--prompt.pages.dev-d94a22?style=flat-square" alt="Live site" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-d94a22?style=flat-square" alt="GPL-3.0-or-later license" /></a>
    <a href="https://github.com/lab1207/image-to-prompt/actions/workflows/ci.yml"><img src="https://github.com/lab1207/image-to-prompt/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status" /></a>
    <a href="https://github.com/lab1207/image-to-prompt/stargazers"><img src="https://img.shields.io/github/stars/lab1207/image-to-prompt?style=flat-square&color=d94a22" alt="GitHub stars" /></a>
  </p>

  <p><sub>If this gets you from reference to first draft faster, a star helps.</sub></p>
</div>

<br />

<img src="assets/preview-desktop.webp" alt="Image to Prompt desktop interface with a loaded reference image, palette, and generated prompt" />

<p align="center">
  <img src="assets/preview-mobile.webp" width="310" alt="Image to Prompt mobile interface" />
</p>

<p align="center"><sub>A loaded reference with a local palette read and a generated Elementor prompt. The optional AI pass is off.</sub></p>

## The idea

A reference image is useful because it already contains decisions: a palette, a crop, a light, a mood. Most “image to prompt” tools skip those decisions and produce a paragraph of generic adjectives.

Image to Prompt starts with measurable things. It samples the image in a canvas, extracts dominant colors, estimates exposure and contrast, reads the aspect ratio, and labels the temperature and light. Those facts become the backbone of the prompt. The optional AI pass adds a prose description when you want one.

The output is a direction, not a promise. Generated code is a starter scaffold to edit, not a screenshot-to-React compiler.

## What it does

- **Drop or choose an image.** Accepts common image types up to 20 MB in the browser.
- **Local read:** dominant palette with hex values and share, dimensions, aspect ratio, orientation, luminance, contrast, temperature, and light key.
- **Prompt builder:** chooses a target and a tone, then writes a structured prompt from the measured read.
- **Targets:** Elementor HTML widget, Gutenberg custom HTML block, raw HTML section, or a React component with CSS.
- **Tones:** editorial, minimal, cinematic, or playful.
- **Output tabs:** prompt and scaffold; copy the active tab or save it as a text file.
- **Optional AI description:** an opt-in toggle sends a compressed copy to Cloudflare Workers AI and adds a LLaVA description to the prompt.
- **Graceful fallback:** if the AI endpoint is unavailable, the local analysis remains usable and the interface says so.

## Run it locally

```bash
npm install
npm run dev
```

The Vite server gives you the full local analysis and prompt builder. The local page does not need a backend.

For the optional AI endpoint, build and run the Pages Functions:

```bash
npm run build
npx wrangler pages dev dist
```

Open the local Wrangler URL and turn on the vision toggle.

## The AI path

`functions/api/analyze.ts` is a Cloudflare Pages Function with an `AI` binding:

```toml
[ai]
binding = "AI"
```

It accepts a multipart `image` field and asks Workers AI to describe the image with:

```text
@cf/llava-hf/llava-1.5-7b-hf
```

The browser prepares a JPEG before upload: longest side capped at 1024 px, quality 0.86. The Function accepts images up to 8 MB and rejects non-images. The original file is never sent, and neither the page nor the Function stores the image.

The AI is optional because the local read is already useful and because model behavior, availability, and billing are outside this app's control. If you do not want any image to leave the browser, leave the toggle off.

## Deploy

```bash
npm run build
npx wrangler pages deploy dist --project-name image-to-prompt
```

The repository's `wrangler.toml` enables the `AI` binding and points Pages at `./dist`. Workers AI usage is subject to Cloudflare's plan limits and pricing.

## How it works

- `src/lib/image.ts` loads the image, samples a 128 px canvas, reduces colors into a palette, and derives the measured stats. It also builds the prompt and scaffold text.
- `src/App.tsx` keeps the image, readout, tone, target, and output state. The prompt and code are generated from the same stats so they stay consistent.
- `functions/api/analyze.ts` validates the multipart image and calls the Workers AI binding.
- `src/lib/image.ts` keeps the target instructions; the scaffold is intentionally a starting point, not a full page builder.

## Privacy

- Local mode processes the image entirely in the browser canvas.
- AI mode sends a compressed JPEG copy to this app's own Pages Function and then to Cloudflare Workers AI.
- No accounts, analytics, image database, or server-side gallery.
- The original image is not stored by the app.
- The only third-party browser request in the default build is Google Fonts.

Do not use the AI toggle with private images unless you are comfortable with Cloudflare processing that compressed copy.

## Limits

- Palette extraction is a sampled approximation, not a color-managed profile.
- Exposure, contrast, and temperature labels are heuristics; they are there to guide a prompt, not to grade an image.
- The AI can be wrong, vague, or unavailable. The local read stays available when it fails.
- The generated HTML/React is a starter scaffold. It does not reproduce the reference pixel for pixel and it does not include your assets.
- Very large images are downscaled for analysis and AI; fine detail can be lost.

## Tech

- React 19 + Vite 7
- TypeScript
- Canvas image analysis, custom CSS
- Cloudflare Pages Functions
- Cloudflare Workers AI (`@cf/llava-hf/llava-1.5-7b-hf`) as an opt-in path

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) before opening a pull request.

```bash
npm ci
npm run build
```

Please do not attach private or client images to an issue. Use a synthetic test image or describe the failure.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
