import {
  storyDraftSchema,
  type Brief,
  type ImageProvider,
  type ImageRequest,
  type TextProvider,
} from "./types";

function textKey() {
  return process.env.OPENAI_TEXT_API_KEY || process.env.OPENAI_API_KEY || "";
}

function imageKey() {
  return process.env.OPENAI_IMAGE_API_KEY || process.env.OPENAI_API_KEY || "";
}

export function usesOpenAIText() {
  return textKey().length > 0;
}

export function usesOpenAIImages() {
  return imageKey().length > 0;
}

function textCostCents(usage?: { prompt_tokens?: number; completion_tokens?: number }) {
  const prompt = usage?.prompt_tokens ?? 0;
  const completion = usage?.completion_tokens ?? 0;
  const dollars = (prompt * 0.4 + completion * 1.6) / 1_000_000;
  return Math.max(1, Math.ceil(dollars * 100));
}

async function openAI(path: string, key: string, init: RequestInit) {
  const response = await fetch(`https://api.openai.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      ...init.headers,
    },
  });
  const data = (await response.json()) as {
    error?: { message?: string };
    [key: string]: unknown;
  };

  if (!response.ok) {
    throw new Error(data.error?.message ?? `OpenAI request failed (${response.status}).`);
  }

  return data;
}

export class OpenAITextProvider implements TextProvider {
  async generate(brief: Brief) {
    const model = process.env.OPENAI_TEXT_MODEL || "gpt-4.1-mini";
    const data = await openAI("/chat/completions", textKey(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: [
              "You write a single illustrated bedtime story for one child.",
              "Use only the character facts in the brief. Do not invent new body traits, colors, or marks.",
              "Never mention the child's avoid topics.",
              "If avoidPatterns are present, do not repeat those patterns.",
              "Follow vocabGuidance: short sentences and at most newWordBudget new words.",
              "The lesson, if any, appears once as something the character does. No lecture and no moral summary.",
              "The last scene winds down: calm, safe, sleepy. No cliffhanger and no question.",
              'Return JSON: {"title": string, "scenes": [{"text": string, "imagePrompt": string}], "vocabWords": string[]}.',
              "Each imagePrompt repeats the character name, bible, signature colors, distinctive mark, age stage, and outfit, and says no text in the image.",
            ].join(" "),
          },
          { role: "user", content: JSON.stringify(brief) },
        ],
      }),
    });

    const content = (
      data as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      }
    ).choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("OpenAI returned an empty story.");
    }

    return {
      draft: storyDraftSchema.parse(JSON.parse(content)),
      model: `openai:${model}`,
      costCents: textCostCents(
        (data as { usage?: { prompt_tokens?: number; completion_tokens?: number } }).usage,
      ),
    };
  }
}

const IMAGE_SIZE = "1024x1024";

function imageQuality() {
  const quality = process.env.OPENAI_IMAGE_QUALITY || "medium";

  if (quality === "low" || quality === "medium" || quality === "high") {
    return quality;
  }

  throw new Error("OPENAI_IMAGE_QUALITY must be low, medium, or high.");
}

function imageCostCents(model: string, size: string, quality: "low" | "medium" | "high") {
  const dollars: Record<string, Record<string, number>> = {
    low: { "1024x1024": 0.011, "1024x1536": 0.016, "1536x1024": 0.016 },
    medium: { "1024x1024": 0.042, "1024x1536": 0.063, "1536x1024": 0.063 },
    high: { "1024x1024": 0.167, "1024x1536": 0.25, "1536x1024": 0.25 },
  };
  const price = dollars[quality]?.[size];

  if (!price || !model.startsWith("gpt-image-1")) {
    throw new Error(`No image price for ${model} at ${size} ${quality}.`);
  }

  return Math.max(1, Math.ceil(price * 100));
}

function assertPng(bytes: Uint8Array) {
  const png =
    bytes.length > 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;

  if (!png) {
    throw new Error("OpenAI image was not a PNG.");
  }
}

export class OpenAIImageProvider implements ImageProvider {
  async generate(request: ImageRequest) {
    const model = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";
    const quality = imageQuality();
    const key = imageKey();
    const prompt = [
      request.prompt,
      `Reference images attached: ${request.referencePngs.length}.`,
      "Keep the character identical to the references and the identity anchors.",
    ].join(" ");

    let data: { data?: Array<{ b64_json?: string; url?: string }> };

    if (request.referencePngs.length > 0) {
      const form = new FormData();
      form.set("model", model);
      form.set("prompt", prompt);
      form.set("size", IMAGE_SIZE);
      form.set("quality", quality);
      form.set("output_format", "png");

      request.referencePngs.forEach((png, index) => {
        form.append(
          "image[]",
          new Blob([Buffer.from(png)], { type: "image/png" }),
          `ref-${index}.png`,
        );
      });

      data = (await openAI("/images/edits", key, { method: "POST", body: form })) as typeof data;
    } else {
      data = (await openAI("/images/generations", key, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          prompt,
          size: IMAGE_SIZE,
          quality,
          output_format: "png",
          n: 1,
        }),
      })) as typeof data;
    }

    const first = data.data?.[0];
    let png: Uint8Array;

    if (first?.b64_json) {
      png = Buffer.from(first.b64_json, "base64");
    } else if (first?.url) {
      const image = await fetch(first.url);

      if (!image.ok) {
        throw new Error("OpenAI image URL could not be downloaded.");
      }

      png = new Uint8Array(await image.arrayBuffer());
    } else {
      throw new Error("OpenAI returned no image.");
    }

    assertPng(png);

    return {
      png,
      model: `openai:${model}:${IMAGE_SIZE}:${quality}`,
      costCents: imageCostCents(model, IMAGE_SIZE, quality),
    };
  }
}
