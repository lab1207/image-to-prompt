import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  TARGETS,
  TONES,
  analyzeImage,
  buildCode,
  buildPrompt,
  localDescription,
  prepareForAI,
  type ImageStats,
  type Target,
  type Tone,
} from "./lib/image";

type Source = "ai" | "local" | "fallback" | null;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function sourceLabel(source: Source): string {
  if (source === "ai") return "CLOUDFLARE VISION";
  if (source === "fallback") return "LOCAL FALLBACK";
  if (source === "local") return "LOCAL PALETTE READ";
  return "AWAITING A READ";
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 31V11M16 19l8-8 8 8" />
      <path d="M8 31v5a3 3 0 0 0 3 3h26a3 3 0 0 0 3-3v-5" />
    </svg>
  );
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [stats, setStats] = useState<ImageStats | null>(null);
  const [source, setSource] = useState<Source>(null);
  const [aiDescription, setAiDescription] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [useAI, setUseAI] = useState(true);
  const [target, setTarget] = useState<Target>("elementor");
  const [tone, setTone] = useState<Tone>("editorial");
  const [tab, setTab] = useState<"prompt" | "code">("prompt");
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  const analysisId = useRef(0);
  const dragDepth = useRef(0);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const prompt = useMemo(
    () =>
      stats
        ? buildPrompt(
            stats,
            aiDescription ?? localDescription(stats),
            tone,
            target,
          )
        : "",
    [stats, aiDescription, tone, target],
  );

  const code = useMemo(
    () => (stats ? buildCode(stats, tone, target) : ""),
    [stats, tone, target],
  );

  const output = tab === "prompt" ? prompt : code;
  const hasOutput = Boolean(stats);

  const acceptFile = async (next: File) => {
    if (!next.type.startsWith("image/")) {
      setNotice("Choose an image file — PNG, JPG, WebP, or GIF.");
      return;
    }
    if (next.size > 20 * 1024 * 1024) {
      setNotice("That image is over 20 MB. Try a smaller file.");
      return;
    }

    const requestId = ++analysisId.current;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url = URL.createObjectURL(next);
    previewRef.current = url;
    setPreviewUrl(url);
    setFile(next);
    setStats(null);
    setSource(null);
    setAiDescription(null);
    setAnalysisError(null);
    setTab("prompt");
    setIsReading(true);

    try {
      const read = await analyzeImage(next);
      if (requestId !== analysisId.current) return;
      setStats(read);
    } catch (error) {
      if (requestId !== analysisId.current) return;
      setAnalysisError(
        error instanceof Error
          ? error.message
          : "The browser could not read that image.",
      );
    } finally {
      if (requestId === analysisId.current) setIsReading(false);
    }
  };

  const handleInput = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0];
    if (next) void acceptFile(next);
    event.target.value = "";
  };

  const handleDragEnter = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    const next = event.dataTransfer.files?.[0];
    if (next) void acceptFile(next);
  };

  const openPicker = () => inputRef.current?.click();

  const handleDropzoneKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  };

  const reset = () => {
    analysisId.current += 1;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreviewUrl(null);
    setFile(null);
    setStats(null);
    setSource(null);
    setAiDescription(null);
    setAnalysisError(null);
    setIsReading(false);
    setIsGenerating(false);
    setTab("prompt");
  };

  const generate = async () => {
    if (!stats || !file) return;
    setIsGenerating(true);
    setAnalysisError(null);
    setTab("prompt");

    if (!useAI) {
      setAiDescription(null);
      setSource("local");
      setIsGenerating(false);
      return;
    }

    try {
      const prepared = await prepareForAI(file);
      const body = new FormData();
      body.append("image", prepared, prepared.name);
      const response = await fetch("/api/analyze", {
        method: "POST",
        body,
      });
      const payload = (await response.json().catch(() => null)) as
        | { description?: string; error?: string }
        | null;
      if (!response.ok || !payload?.description) {
        throw new Error(payload?.error || "The vision model did not respond.");
      }
      setAiDescription(payload.description);
      setSource("ai");
    } catch (error) {
      setAiDescription(null);
      setSource("fallback");
      setAnalysisError(
        error instanceof Error
          ? `${error.message} The local palette read is shown below.`
          : "Cloudflare vision is unavailable. The local palette read is shown below.",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const copyOutput = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setNotice("Output copied to the clipboard.");
    } catch {
      setNotice("Clipboard access is unavailable here.");
    }
  };

  const saveOutput = () => {
    if (!output) return;
    const blob = new Blob([output], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `image-to-prompt-${tab}-${new Date().toISOString().slice(0, 10)}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Output saved.");
  };

  const copyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setNotice(`${hex} copied.`);
    } catch {
      setNotice("Clipboard access is unavailable here.");
    }
  };

  const loadExample = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 800;
    const context = canvas.getContext("2d");
    if (!context) return;

    const gradient = context.createLinearGradient(0, 0, 1200, 800);
    gradient.addColorStop(0, "#f4cf3a");
    gradient.addColorStop(0.45, "#ff4d2e");
    gradient.addColorStop(1, "#101010");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 1200, 800);

    context.fillStyle = "#f2eee5";
    context.beginPath();
    context.arc(920, 200, 125, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "rgba(0, 167, 167, 0.92)";
    context.beginPath();
    context.arc(260, 610, 210, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = "#101010";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(70, 180);
    context.lineTo(1120, 180);
    context.stroke();

    context.fillStyle = "rgba(16, 16, 16, 0.72)";
    context.fillRect(80, 80, 90, 12);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const example = new File([blob], "example-window.jpg", {
        type: "image/jpeg",
      });
      void acceptFile(example);
    }, "image/jpeg", 0.9);
  };

  return (
    <div className="site-shell">
      <header className="topbar">
        <a className="wordmark" href="#top" aria-label="Image to Prompt home">
          <span className="wordmark-mark" aria-hidden="true" />
          <span>IMAGE</span>
          <span className="wordmark-slash">/</span>
          <span>TO PROMPT</span>
        </a>
        <p className="topbar-note">A visual direction, extracted</p>
        <nav className="topbar-links" aria-label="Primary">
          <a href="#method">Method</a>
          <a href="#privacy">Privacy</a>
          <a
            href="https://github.com/lab1207/image-to-prompt"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div>
            <p className="eyebrow">
              <span className="eyebrow-rule" aria-hidden="true" />
              Design read / 01
            </p>
            <h1 id="hero-title">
              Turn a picture
              <br />
              <em>into a direction.</em>
            </h1>
          </div>
          <div className="hero-note">
            <p>
              Drop a reference image. Read its palette, composition, and mood.
              Leave with a usable prompt and a starter scaffold for the place
              you are building.
            </p>
            <div className="hero-meta">
              <span>LOCAL PALETTE READ</span>
              <span>OPTIONAL CLOUDFLARE VISION</span>
            </div>
          </div>
        </section>

        <section className="tool-grid" aria-label="Image prompt workspace">
          <div className="source-panel">
            <div className="panel-heading">
              <span>01 / Source</span>
              <span>{file ? "READY TO READ" : "DROP OR CHOOSE"}</span>
            </div>

            <input
              ref={inputRef}
              className="visually-hidden"
              type="file"
              accept="image/*"
              onChange={handleInput}
              tabIndex={-1}
            />

            <div
              className={`dropzone${isDragging ? " is-dragging" : ""}${
                previewUrl ? " has-image" : ""
              }`}
              onClick={openPicker}
              onKeyDown={handleDropzoneKey}
              onDragEnter={handleDragEnter}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              role="button"
              tabIndex={0}
              aria-label="Drop an image here or choose one"
            >
              <span className="crop crop-tl" aria-hidden="true" />
              <span className="crop crop-tr" aria-hidden="true" />
              <span className="crop crop-bl" aria-hidden="true" />
              <span className="crop crop-br" aria-hidden="true" />
              {previewUrl ? (
                <>
                  <img className="preview-image" src={previewUrl} alt="" />
                  <span className="preview-label">
                    {isReading ? "READING PIXELS…" : "SOURCE IMAGE"}
                  </span>
                  <button
                    className="preview-clear"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      reset();
                    }}
                    aria-label="Remove image"
                  >
                    <CloseIcon />
                  </button>
                </>
              ) : (
                <div className="drop-empty">
                  <span className="upload-icon">
                    <UploadIcon />
                  </span>
                  <span className="drop-kicker">Reference / 01</span>
                  <strong>Drop an image here.</strong>
                  <span className="drop-sub">
                    Or click to choose. PNG, JPG, WebP, GIF.
                  </span>
                  <span className="drop-action">+ choose image</span>
                </div>
              )}
            </div>

            <div className="source-actions">
              <button className="text-button" type="button" onClick={openPicker}>
                {file ? "Replace image" : "Choose image"} <span aria-hidden="true">↗</span>
              </button>
              <button className="text-button" type="button" onClick={loadExample}>
                Load a study
              </button>
              {file && (
                <button className="text-button muted" type="button" onClick={reset}>
                  Clear
                </button>
              )}
            </div>

            {stats && (
              <div className="readout">
                <div className="readout-heading">
                  <span>02 / Read</span>
                  <span>
                    {stats.width} × {stats.height}
                  </span>
                </div>

                <div className="palette" aria-label="Extracted color palette">
                  {stats.palette.map((color) => (
                    <button
                      key={color.hex}
                      className="swatch"
                      type="button"
                      style={{ background: color.hex }}
                      onClick={() => void copyHex(color.hex)}
                      title={`Copy ${color.hex}`}
                      aria-label={`Copy ${color.hex}`}
                    >
                      <span>{color.hex}</span>
                    </button>
                  ))}
                </div>

                <div className="stat-grid">
                  <div>
                    <span>Format</span>
                    <strong>{stats.aspectLabel}</strong>
                    <small>{stats.orientation}</small>
                  </div>
                  <div>
                    <span>Exposure</span>
                    <strong>{stats.light}</strong>
                    <small>{Math.round(stats.luminance * 100)}% luminance</small>
                  </div>
                  <div>
                    <span>Contrast</span>
                    <strong>{stats.contrastLabel}</strong>
                    <small>{Math.round(stats.contrast * 100)}% spread</small>
                  </div>
                  <div>
                    <span>Temperature</span>
                    <strong>{stats.temperature}</strong>
                    <small>dominant {stats.palette[0]?.hex}</small>
                  </div>
                </div>

                <p className="file-line">
                  {file?.name} · {formatBytes(file?.size ?? 0)}
                </p>
              </div>
            )}
          </div>

          <div className="output-panel">
            <div className="panel-heading">
              <span>03 / Output</span>
              <span className={source ? `source-label source-${source}` : ""}>
                {sourceLabel(source)}
              </span>
            </div>

            <div className="settings-row">
              <label className="select-field">
                <span>Target</span>
                <select
                  value={target}
                  onChange={(event) => setTarget(event.target.value as Target)}
                >
                  {TARGETS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label} — {item.note}
                    </option>
                  ))}
                </select>
              </label>
              <label className="select-field">
                <span>Tone</span>
                <select
                  value={tone}
                  onChange={(event) => setTone(event.target.value as Tone)}
                >
                  {TONES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label} — {item.note}
                    </option>
                  ))}
                </select>
              </label>
              <label className="vision-toggle">
                <input
                  type="checkbox"
                  checked={useAI}
                  onChange={(event) => setUseAI(event.target.checked)}
                />
                <span className="toggle-track" aria-hidden="true">
                  <span />
                </span>
                <span>
                  Cloudflare vision
                  <small>Sends a compressed copy</small>
                </span>
              </label>
            </div>

            <div className="generate-row">
              <button
                className="button button-primary"
                type="button"
                onClick={() => void generate()}
                disabled={!hasOutput || isReading || isGenerating}
              >
                {isReading
                  ? "Reading image…"
                  : isGenerating
                    ? "Reading with vision…"
                    : "Generate direction"}
                <span aria-hidden="true">↘</span>
              </button>
              {analysisError && (
                <p className="analysis-warning" role="status">
                  {analysisError}
                </p>
              )}
            </div>

            <div className="output-tabs" role="tablist" aria-label="Output format">
              <button
                className={tab === "prompt" ? "tab is-active" : "tab"}
                type="button"
                role="tab"
                aria-selected={tab === "prompt"}
                onClick={() => setTab("prompt")}
              >
                Prompt
              </button>
              <button
                className={tab === "code" ? "tab is-active" : "tab"}
                type="button"
                role="tab"
                aria-selected={tab === "code"}
                onClick={() => setTab("code")}
              >
                Code
              </button>
              <div className="tab-actions">
                <button
                  className="mini-button"
                  type="button"
                  onClick={() => void copyOutput()}
                  disabled={!output}
                >
                  {copied ? "Copied" : "Copy"}
                </button>
                <button
                  className="mini-button"
                  type="button"
                  onClick={saveOutput}
                  disabled={!output}
                >
                  Save
                </button>
              </div>
            </div>

            <pre
              className={`output-code${tab === "code" ? " code-view" : ""}`}
              aria-live="polite"
            >
              {output ||
                (isReading
                  ? "Reading the image…"
                  : "Add an image to begin. The prompt will appear here.")}
            </pre>

            <p className="output-note">
              {source === "ai"
                ? "The read comes from Cloudflare Workers AI. The code is a starter scaffold, not a pixel recreation."
                : source === "fallback"
                  ? "Cloudflare vision was unavailable, so this read uses only local palette and composition data."
                  : "Local mode reads dimensions, palette, exposure, and contrast in this tab. The code is a starter scaffold."}
            </p>
          </div>
        </section>

        <section className="method" id="method" aria-labelledby="method-title">
          <div className="method-heading">
            <div>
              <p className="eyebrow">The method</p>
              <h2 id="method-title">A reference is not a brief yet.</h2>
            </div>
            <p className="method-intro">
              Image to Prompt turns a visual reference into language you can
              build from. It is a translation tool, not a screenshot-to-website
              machine.
            </p>
          </div>
          <div className="method-grid">
            <article>
              <span className="method-number">01</span>
              <h3>Read the surface</h3>
              <p>
                The browser samples dimensions, dominant colors, exposure, and
                tonal spread. This works offline and leaves the image on your
                device.
              </p>
            </article>
            <article>
              <span className="method-number">02</span>
              <h3>Add a description</h3>
              <p>
                Optional Cloudflare vision adds subject, texture, and mood to the
                local read. It receives a compressed copy of the image, never
                the original.
              </p>
            </article>
            <article>
              <span className="method-number">03</span>
              <h3>Use the direction</h3>
              <p>
                Choose a target and tone. Copy the prompt into your design
                process, or start from the scaffold and make it yours.
              </p>
            </article>
          </div>
          <div className="privacy-note" id="privacy">
            <span className="privacy-mark" aria-hidden="true">
              ◐
            </span>
            <p>
              <strong>Local by default.</strong> Palette and composition analysis
              happens in your browser. Cloudflare vision is an opt-in step. The
              AI endpoint does not store the image, and the generated code is a
              starting point rather than a reproduction.
            </p>
          </div>
        </section>
      </main>

      {notice && (
        <div className="notice" role="status" aria-live="polite">
          {notice}
        </div>
      )}

      <footer className="footer">
        <div className="footer-mark">
          <span className="wordmark-mark" aria-hidden="true" />
          IMAGE / TO PROMPT
        </div>
        <p>
          A small tool by{" "}
          <a href="https://github.com/lab1207" target="_blank" rel="noreferrer">
            lab1207
          </a>
          . Source under GPL-3.0.
        </p>
        <a
          className="footer-link"
          href="https://github.com/lab1207/image-to-prompt"
          target="_blank"
          rel="noreferrer"
        >
          View source <span aria-hidden="true">↗</span>
        </a>
      </footer>
    </div>
  );
}
