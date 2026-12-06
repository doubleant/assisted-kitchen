import { AiRequestLimitError } from "./ai-limits.server";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_OPENROUTER_MODEL = "google/gemini-3.1-flash-lite";
const MAX_PROMPT_CHARACTERS = 30_000;

export class AiGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiGenerationError";
  }
}

function boundedSetting(name: string, fallback: number, min: number, max: number): number {
  const value = process.env[name]?.trim();
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new AiGenerationError("AI settings need attention. Please contact the site owner.");
  }
  return parsed;
}

function providerError(status: number): AiGenerationError {
  if (status === 402)
    return new AiGenerationError(
      "AI generation is paused because the site's OpenRouter budget or balance is exhausted. Please contact the site owner.",
    );
  if (status === 429)
    return new AiGenerationError(
      "The AI service is busy. Please wait a moment before trying again.",
    );
  if ([400, 401, 403, 404, 422].includes(status))
    return new AiGenerationError(
      "The site's AI connection needs attention. Please contact the site owner.",
    );
  return new AiGenerationError(
    "The AI service is temporarily unavailable. Please try again later.",
  );
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function nonnegativeNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function aiErrorMessage(error: unknown, fallback: string): string {
  // Never send upstream response bodies, credentials, prompts, or database errors to a browser.
  return error instanceof AiGenerationError || error instanceof AiRequestLimitError
    ? error.message
    : fallback;
}

type StructuredRequest<T> = {
  feature: "recipes" | "shopping";
  instructions: string;
  input: string;
  schemaName: string;
  schema: object;
  parse: (value: unknown) => T;
  reserve: () => Promise<void>;
};

/** Imported only inside server handlers. Each reservation makes at most one provider request. */
export async function generateStructuredResponse<T>(request: StructuredRequest<T>): Promise<T> {
  const key = process.env["OPENROUTER_API_KEY"]?.trim();
  if (!key)
    throw new AiGenerationError(
      "AI generation is not configured yet. Please contact the site owner.",
    );
  const model = process.env["OPENROUTER_MODEL"]?.trim() || DEFAULT_OPENROUTER_MODEL;
  const maxTokens = boundedSetting("OPENROUTER_MAX_OUTPUT_TOKENS", 4096, 512, 8192);
  const timeoutMs = boundedSetting("OPENROUTER_TIMEOUT_MS", 45_000, 5_000, 55_000);
  if (request.instructions.length + request.input.length > MAX_PROMPT_CHARACTERS) {
    throw new AiGenerationError(
      "There is too much kitchen information for one request. Use a smaller selection and try again.",
    );
  }

  // Fail closed if the shared database limit cannot be checked. Do this after local validation.
  await request.reserve();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "X-Title": "Assisted Kitchen",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: request.instructions },
          { role: "user", content: request.input },
        ],
        stream: false,
        max_tokens: maxTokens,
        provider: { require_parameters: true, allow_fallbacks: false },
        response_format: {
          type: "json_schema",
          json_schema: { name: request.schemaName, strict: true, schema: request.schema },
        },
      }),
    });
    if (!response.ok) {
      console.warn("AI provider request failed", {
        feature: request.feature,
        status: response.status,
      });
      throw providerError(response.status);
    }
    const payload = record(await response.json());
    if (!payload)
      throw new AiGenerationError(
        "The AI service returned an unreadable response. Please try again later.",
      );
    if (payload["error"]) {
      const code = record(payload["error"])?.["code"];
      throw providerError(typeof code === "number" ? code : 502);
    }
    // Only usage metadata is logged. Recipe contents, dietary information and keys stay out of logs.
    const usage = record(payload["usage"]);
    console.info("AI request completed", {
      feature: request.feature,
      model,
      inputTokens: nonnegativeNumber(usage?.["prompt_tokens"]),
      outputTokens: nonnegativeNumber(usage?.["completion_tokens"]),
      cost: nonnegativeNumber(usage?.["cost"]),
    });
    const choice = Array.isArray(payload["choices"]) ? record(payload["choices"][0]) : undefined;
    const message = record(choice?.["message"]);
    if (choice?.["finish_reason"] === "length") {
      throw new AiGenerationError(
        "The AI response was too long to finish. Try a smaller request or ask the site owner to adjust the response limit.",
      );
    }
    if (message?.["refusal"] || choice?.["finish_reason"] === "content_filter") {
      throw new AiGenerationError(
        "The AI could not provide suggestions for this request. Please adjust your ingredients or notes.",
      );
    }
    const content = message?.["content"];
    if (choice?.["finish_reason"] !== "stop" || typeof content !== "string" || !content.trim()) {
      throw new AiGenerationError(
        "The AI service returned an incomplete response. Please try again later.",
      );
    }
    try {
      return request.parse(JSON.parse(content));
    } catch {
      throw new AiGenerationError(
        "The AI response did not match the recipe format. Please try again later.",
      );
    }
  } catch (error) {
    if (error instanceof AiGenerationError) throw error;
    if (controller.signal.aborted)
      throw new AiGenerationError(
        "The AI request took too long. Please wait a moment before trying again.",
      );
    throw new AiGenerationError("The AI service could not be reached. Please try again later.");
  } finally {
    clearTimeout(timeout);
  }
}
