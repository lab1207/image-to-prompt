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
  TONES,
  USE_CASES,
  analyzeImage,
  buildPrompt,
  type ImageStats,
  type Tone,
  type UseCase,
} from "./lib/image";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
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
  const [isReading, setIsReading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [useCase, setUseCase] = useState<UseCase>("landing");
  const [tone, setTone] = useState<Tone>("editorial");
  const [context, setContext] = useState("");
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
    () => (stats ? buildPrompt(stats, useCase, tone, context) : null),
    [stats, useCase, tone, context],
  );

  const selectedUseCase =
    USE_CASES.find((item) => item.value === useCase) ?? USE_CASES[0];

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
    setAnalysisError(null);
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
    setAnalysisError(null);
    setIsReading(false);
  };

  const copyOutput = async () => {
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt.text);
      setCopied(true);
      setNotice("Prompt copied. Paste it into your design tool.");
    } catch {
      setNotice("Clipboard access is unavailable here.");
    }
  };

  const saveOutput = () => {
    if (!prompt) return;
    const blob = new Blob([prompt.text], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `image-to-prompt-${useCase}-${new Date()
      .toISOString()
      .slice(0, 10)}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Prompt saved as a text file.");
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
    const context2d = canvas.getContext("2d");
    if (!context2d) return;

    const gradient = context2d.createLinearGradient(0, 0, 1200, 800);
    gradient.addColorStop(0, "#f4cf3a");
    gradient.addColorStop(0.45, "#ff4d2e");
    gradient.addColorStop(1, "#101010");
    context2d.fillStyle = gradient;
    context2d.fillRect(0, 0, 1200, 800);

    context2d.fillStyle = "#f2eee5";
    context2d.beginPath();
    context2d.arc(920, 200, 125, 0, Math.PI * 2);
    context2d.fill();

    context2d.fillStyle = "rgba(0, 167, 167, 0.92)";
    context2d.beginPath();
    context2d.arc(260, 610, 210, 0, Math.PI * 2);
    context2d.fill();

    context2d.strokeStyle = "#101010";
    context2d.lineWidth = 3;
    context2d.beginPath();
    context2d.moveTo(70, 180);
    context2d.lineTo(1120, 180);
    context2d.stroke();

    context2d.fillStyle = "rgba(16, 16, 16, 0.72)";
    context2d.fillRect(80, 80, 90, 12);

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
        <p className="topbar-note">A visual brief, written from your image</p>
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
              Image to prompt / 01
            </p>
            <h1 id="hero-title">
              Turn a reference
              <br />
              <em>into a prompt.</em>
            </h1>
          </div>
          <div className="hero-note">
            <p>
              Drop a reference image. We measure its palette, light, and
              composition, then write a prompt you can paste into a design
              tool. Everything happens in your browser.
            </p>
            <div className="hero-meta">
              <span>Local only</span>
              <span>No image upload</span>
              <span>No account</span>
            </div>
          </div>
        </section>

        <section className="tool-grid" aria-label="Image prompt workspace">
          <div className="source-panel">
            <div className="panel-heading">
              <span>01 / Reference</span>
              <span>
                {isReading ? "READING" : file ? "READY" : "DROP OR CHOOSE"}
              </span>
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
                  <strong>Drop a reference.</strong>
                  <span className="drop-sub">
                    Or click to choose. PNG, JPG, WebP, GIF.
                  </span>
                  <span className="drop-action">+ choose image</span>
                </div>
              )}
            </div>

            <div className="source-actions">
              <button className="text-button" type="button" onClick={openPicker}>
                {file ? "Replace image" : "Choose image"}{" "}
                <span aria-hidden="true">↗</span>
              </button>
              <button className="text-button" type="button" onClick={loadExample}>
                Try a sample
              </button>
              {file && (
                <button className="text-button muted" type="button" onClick={reset}>
                  Clear
                </button>
              )}
            </div>

            {analysisError && (
              <p className="analysis-warning" role="alert">
                {analysisError}
              </p>
            )}

            {stats && (
              <div className="readout">
                <div className="readout-heading">
                  <span>02 / Read</span>
                  <span>
                    {stats.width} × {stats.height}
                  </span>
                </div>

                <div className="palette" aria-label="Extracted color palette">
                  {stats.palette.map((color, index) => (
                    <button
                      key={`${color.hex}-${index}`}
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
                    <span>Aspect</span>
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
                    <small>top sample {stats.palette[0]?.hex}</small>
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
              <span>03 / Prompt</span>
              <span className={stats ? "read-state is-live" : "read-state"}>
                {stats ? "LIVE / LOCAL" : "WAITING FOR IMAGE"}
              </span>
            </div>

            <div className="settings-row">
              <label className="select-field">
                <span>Use case</span>
                <select
                  value={useCase}
                  onChange={(event) => setUseCase(event.target.value as UseCase)}
                >
                  {USE_CASES.map((item) => (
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
              <label className="brief-field">
                <span>
                  Brief <small>optional</small>
                </span>
                <input
                  type="text"
                  value={context}
                  onChange={(event) => setContext(event.target.value)}
                  placeholder={`e.g. ${selectedUseCase.hint}`}
                  maxLength={180}
                />
              </label>
            </div>

            <p className="settings-hint">
              A brief names the subject or goal. Without one, the prompt stays
              purely visual.
            </p>

            <div className="prompt-frame">
              <div className="prompt-frame-head">
                <span>{prompt ? "YOUR PROMPT" : "PROMPT"}</span>
                <div className="prompt-actions">
                  <button
                    className="mini-button"
                    type="button"
                    onClick={saveOutput}
                    disabled={!prompt}
                  >
                    Save .txt
                  </button>
                  <button
                    className="copy-button"
                    type="button"
                    onClick={() => void copyOutput()}
                    disabled={!prompt}
                  >
                    {copied ? "Copied" : "Copy prompt"}{" "}
                    <span aria-hidden="true">↘</span>
                  </button>
                </div>
              </div>

              <div className="prompt-content">
                {prompt ? (
                  prompt.sections.map((section) => (
                    <section className="prompt-section" key={section.heading}>
                      <h3>{section.heading}</h3>
                      {section.paragraphs?.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                      {section.bullets && (
                        <ul>
                          {section.bullets.map((bullet) => (
                            <li key={bullet}>{bullet}</li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))
                ) : isReading ? (
                  <div className="prompt-empty">
                    <p>Reading the image…</p>
                  </div>
                ) : (
                  <div className="prompt-empty">
                    <span className="prompt-empty-mark" aria-hidden="true">
                      ↘
                    </span>
                    <p>
                      Add a reference image to write a prompt from its color,
                      light, and composition.
                    </p>
                    <small>
                      Nothing is uploaded. The image stays in this tab.
                    </small>
                  </div>
                )}
              </div>
            </div>

            <p className="output-note">
              Written from measured color, light, and composition. This tool
              does not guess what is in the image — add a brief to name the
              subject or goal.
            </p>
          </div>
        </section>

        <section className="method" id="method" aria-labelledby="method-title">
          <div className="method-heading">
            <div>
              <p className="eyebrow">The method</p>
              <h2 id="method-title">
                The image is the reference. The prompt is the direction.
              </h2>
            </div>
            <p className="method-intro">
              Image to Prompt reads visual qualities, not objects, and turns
              them into a brief you can use. It is a starting point, not a
              screenshot-to-website machine.
            </p>
          </div>
          <div className="method-grid">
            <article>
              <span className="method-number">01</span>
              <h3>Read the surface</h3>
              <p>
                The browser samples palette, exposure, contrast, and aspect
                ratio on a local canvas. No upload, no server, no third-party
                model.
              </p>
            </article>
            <article>
              <span className="method-number">02</span>
              <h3>Add the brief</h3>
              <p>
                Choose what you are making, a tone, and an optional subject. The
                prompt updates live as you refine it.
              </p>
            </article>
            <article>
              <span className="method-number">03</span>
              <h3>Paste it in</h3>
              <p>
                Copy a structured prompt into an AI design tool, an image model,
                or a designer's brief. No generated code, no fake screenshot.
              </p>
            </article>
          </div>
          <div className="privacy-note" id="privacy">
            <span className="privacy-mark" aria-hidden="true">
              ◐
            </span>
            <p>
              <strong>Local by default.</strong> Every image read happens in
              your browser. There is no upload endpoint, no account, no image
              database, and no third-party AI. The only external service is
              Google Fonts.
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
