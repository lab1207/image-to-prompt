<div align="center">
  <img src="https://image-to-prompt-2z7.pages.dev/readme/icon.png" width="68" height="68" alt="Image to Prompt mark" />
  <h1>Image to Prompt</h1>
  <p><em>Turn a reference into a prompt.</em></p>
  <p><strong>Read an image's palette, light, and composition, then turn that read into a practical prompt for a page, app screen, brand, or image model.</strong><br />
  Local analysis in the browser. No upload, no account, no backend, no third-party AI.<br />
  No generated code and no claim of pixel-perfect recreation.</p>

  <p>
    <a href="https://image-to-prompt-2z7.pages.dev/"><img src="https://img.shields.io/badge/live-image--to--prompt--2z7.pages.dev-d94a22?style=flat-square" alt="Live site" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-d94a22?style=flat-square" alt="GPL-3.0-or-later license" /></a>
  </p>

  <p><sub>If it saves you a blank page, pass it on.</sub></p>
</div>

<br />

<img src="https://image-to-prompt-2z7.pages.dev/readme/preview-desktop.webp" alt="Image to Prompt desktop interface with a loaded reference image, palette readout, and a live design prompt" />

<p align="center">
  <img src="https://image-to-prompt-2z7.pages.dev/readme/preview-mobile.webp" width="310" alt="Image to Prompt mobile interface" />
</p>

<p align="center"><sub>A loaded reference with a local palette read and a live landing-page prompt. The optional brief names the subject.</sub></p>

## The idea

A reference image already contains decisions: a palette, a crop, a light, a mood. Most “image to prompt” tools skip those decisions and produce a paragraph of generic adjectives. Others turn the image into a screenshot-to-code demo, which is a different and much less reliable promise.

Image to Prompt starts with measurable things. It samples the image in a canvas, extracts a color palette, estimates exposure and contrast, reads the aspect ratio, and labels the temperature and light. Those facts become the backbone of a structured prompt.

The output is a direction, not a promise. It is written for a design tool, a designer, or an image model. It is not HTML, React, or a reproduction of the reference.

## What it does

- **Drop or choose an image.** Accepts common image types up to 20 MB in the browser.
- **Measure the image:** sampled palette with hex values, dimensions, aspect ratio, orientation, luminance, contrast, temperature, and light key.
- **Write a prompt:** combines the measured visual DNA with a use case and a tone.
- **Use cases:** landing page, app screen, brand direction, or AI image prompt.
- **Tones:** editorial, minimal, cinematic, or playful.
- **Optional brief:** name the subject or goal. Without it, the prompt stays purely visual.
- **Live output:** the prompt updates as you change the use case, tone, or brief. There is no separate generate step.
- **Copy or save:** copy the whole prompt, or save it as a plain text file.
- **Copy colors:** click any swatch to copy its hex value.
- **No code tab:** image analysis and prompt writing only.

## How to use it

1. Drop a reference image.
2. Choose what you are making.
3. Pick a tone.
4. Add a brief if you want the prompt to name a subject or goal.
5. Copy the prompt into your design tool, image model, or handoff document.

The prompt is deliberately structured as a brief: **Brief**, **Visual DNA**, **Direction**, **Requirements**, and **Deliverable**. Edit it before you use it. The measured data is a starting point, not an art director.

## What it does not do

- It does not upload, store, or send the image anywhere.
- It does not identify objects, people, or scenes. If that matters, write it in the brief.
- It does not generate HTML, React, or CSS.
- It does not recreate the reference pixel for pixel.
- It does not call Cloudflare Workers AI, OpenAI, or any other vision service.

The trade-off is deliberate: a vision model would add subject detail, but it would also require an upload path, a key, and a promise about someone else's data. This tool stays local and asks you to name the subject instead.

## Run it locally

```bash
npm install
npm run dev
```

This is a static Vite app. No Functions, secrets, or bindings are required.

```bash
npm run build
```

The production output is written to `dist/`.

## Deploy

The production build is a static `dist/` folder. It works on Cloudflare Pages, Vercel, or any static host. This repository includes a Cloudflare Pages configuration:

```bash
npm run build
npx wrangler pages deploy dist --project-name image-to-prompt
```

The `wrangler.toml` sets `pages_build_output_dir = "./dist"`. There are no environment variables, no Functions, and no AI bindings.

## How it works

- `src/lib/image.ts` loads the image, samples a 128 px canvas, reduces colors into a palette, derives the measured stats, assigns palette roles, and builds the prompt sections.
- `src/App.tsx` keeps the image, readout, use case, tone, brief, and prompt state. The prompt is derived from the same stats and updates live.
- `src/styles.css` holds the interface and the editorial prompt layout.
- The palette roles are recommendations: a ground, ink, and accent selected from the sampled palette for the chosen tone. The sampled colors stay visible in the readout and the prompt.

## Privacy

- Every image read happens in the browser canvas.
- No accounts, analytics, image database, or server-side gallery.
- The original image is never uploaded.
- The only third-party browser requests are for Google Fonts. If they are blocked, the local fallback fonts are used.

The image stays in the tab. Copying the prompt is the only way it leaves.

## Limits

- Palette extraction is a sampled approximation, not a color-managed profile.
- Exposure, contrast, and temperature labels are heuristics. They are there to guide a prompt, not to grade an image.
- The tool reads visual qualities, not subjects. Add a brief for the subject or goal.
- Prompts are starting points. Model behavior and design judgment are outside this app's control.
- Very large images are downscaled for analysis; fine detail can be lost.

## Tech

- React 19 + Vite 7
- TypeScript
- Canvas image analysis, custom CSS
- Static Cloudflare Pages build
- No backend, Functions, keys, or AI bindings

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) before opening a pull request.

```bash
npm ci
npm run build
```

Please do not attach private or client images to an issue. Use a synthetic test image or describe the failure.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
