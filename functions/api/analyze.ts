/// <reference types="@cloudflare/workers-types" />

type AiBinding = {
  run: (model: string, inputs: Record<string, unknown>) => Promise<unknown>;
};

type Env = {
  AI?: AiBinding;
};

const MODEL = "@cf/llava-hf/llava-1.5-7b-hf";
const MAX_BYTES = 8 * 1024 * 1024;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.AI) {
    return json(
      {
        error:
          "Cloudflare Workers AI is not bound to this project. Use local analysis instead.",
        code: "ai_unconfigured",
      },
      503,
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "Send the image as multipart form data.", code: "bad_form" }, 400);
  }

  const image = form.get("image");
  if (!(image instanceof File)) {
    return json({ error: "An image file is required.", code: "missing_image" }, 400);
  }
  if (image.size === 0 || image.size > MAX_BYTES) {
    return json(
      { error: "The image must be between 1 byte and 8 MB.", code: "image_size" },
      413,
    );
  }
  if (image.type && !image.type.startsWith("image/")) {
    return json({ error: "That file is not an image.", code: "image_type" }, 415);
  }

  const prompt = [
    "You are a visual analyst for a web designer.",
    "Describe the uploaded image in three or four compact sentences.",
    "Cover the subject, composition, lighting, dominant colors, texture, and mood.",
    "Use concrete visual language. Do not greet the reader, do not mention AI, and do not add a preamble.",
  ].join(" ");

  try {
    const bytes = new Uint8Array(await image.arrayBuffer());
    const result = (await env.AI.run(MODEL, {
      image: Array.from(bytes),
      prompt,
      max_tokens: 300,
      temperature: 0.2,
    })) as {
      description?: string;
      response?: string;
      result?: { description?: string; response?: string };
    };

    const description = (
      result.description ??
      result.response ??
      result.result?.description ??
      result.result?.response ??
      ""
    ).trim();

    if (!description) {
      return json(
        { error: "The vision model returned an empty description.", code: "empty_result" },
        502,
      );
    }

    return json({ description, model: MODEL });
  } catch (error) {
    console.error("analyze failed", error instanceof Error ? error.message : "unknown");
    return json(
      {
        error: "The vision model is unavailable right now. Local analysis still works.",
        code: "ai_failed",
      },
      502,
    );
  }
};
