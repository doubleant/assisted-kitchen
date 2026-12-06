import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiRequestLimitError } from "@/lib/ai-limits.server";
import { aiErrorMessage, generateStructuredResponse } from "@/lib/openrouter.server";
import { shoppingAdviceJsonSchema, shoppingAdviceSchema } from "@/lib/premium-insights";

const advice = { orderReview: "A few options", sauces: [], foods: [] };
const reserve = vi.fn(async () => {});
const request = () => ({
  feature: "shopping" as const,
  instructions: "Return grocery suggestions as JSON.",
  input: "PRIVATE_DIETARY_NOTES",
  schemaName: "shopping_advice",
  schema: shoppingAdviceJsonSchema,
  parse: (value: unknown) => shoppingAdviceSchema.parse(value),
  reserve,
});
const success = (content = JSON.stringify(advice), finishReason = "stop") =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content }, finish_reason: finishReason }],
      usage: { prompt_tokens: 120, completion_tokens: 60, cost: 0.0002 },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );

beforeEach(() => {
  vi.stubEnv("OPENROUTER_API_KEY", "TEST_KEY_NOT_A_REAL_SECRET");
  vi.stubEnv("OPENROUTER_MODEL", "google/gemini-3.1-flash-lite");
  vi.stubEnv("OPENROUTER_MAX_OUTPUT_TOKENS", "4096");
  vi.stubEnv("OPENROUTER_TIMEOUT_MS", "45000");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  reserve.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("OpenRouter server integration", () => {
  it("reserves quota before one authenticated, schema-constrained call and validates the result", async () => {
    const fetchMock = vi.fn(async () => {
      expect(reserve).toHaveBeenCalledOnce();
      return success();
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await generateStructuredResponse(request())).toEqual(advice);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(init.headers).toMatchObject({ Authorization: "Bearer TEST_KEY_NOT_A_REAL_SECRET" });
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: "google/gemini-3.1-flash-lite",
      max_tokens: 4096,
      stream: false,
      provider: { require_parameters: true, allow_fallbacks: false },
      response_format: {
        type: "json_schema",
        json_schema: { strict: true, name: "shopping_advice" },
      },
    });
    const logs = JSON.stringify(vi.mocked(console.info).mock.calls);
    expect(logs).toContain("inputTokens");
    expect(logs).not.toContain("PRIVATE_DIETARY_NOTES");
    expect(logs).not.toContain("TEST_KEY_NOT_A_REAL_SECRET");
  });

  it.each([402, 429, 401, 500])("maps HTTP %s safely without automatic retries", async (status) => {
    const fetchMock = vi.fn(async () => new Response("PRIVATE_PROVIDER_ERROR", { status }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(generateStructuredResponse(request())).rejects.toThrow(
      status === 402
        ? "OpenRouter"
        : status === 429
          ? "busy"
          : status === 401
            ? "connection"
            : "unavailable",
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
      "PRIVATE_PROVIDER_ERROR",
    );
  });

  it("handles an error envelope even when HTTP status is 200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: 402, message: "PRIVATE_PROVIDER_ERROR" } })),
      ),
    );
    await expect(generateStructuredResponse(request())).rejects.toThrow("OpenRouter");
  });

  it.each(["not JSON", '{"orderReview":"ok","sauces":42,"foods":[]}'])(
    "rejects malformed or invalid output: %s",
    async (content) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => success(content)),
      );
      await expect(generateStructuredResponse(request())).rejects.toThrow("recipe format");
    },
  );

  it("rejects truncated responses even when their content looks like valid JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => success(JSON.stringify(advice), "length")),
    );
    await expect(generateStructuredResponse(request())).rejects.toThrow("too long to finish");
  });

  it("does not contact the provider when durable quota checking fails", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    reserve.mockRejectedValue(new AiRequestLimitError("user_daily"));
    await expect(generateStructuredResponse(request())).rejects.toThrow("limit");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["OPENROUTER_API_KEY", "OPENROUTER_MAX_OUTPUT_TOKENS", "OPENROUTER_TIMEOUT_MS"])(
    "rejects invalid %s before reserving quota",
    async (name) => {
      vi.stubEnv(name, name === "OPENROUTER_API_KEY" ? "" : "99999999");
      vi.stubGlobal("fetch", vi.fn());
      await expect(generateStructuredResponse(request())).rejects.toThrow();
      expect(reserve).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("rejects oversized prompts before reserving quota", async () => {
    vi.stubGlobal("fetch", vi.fn());
    await expect(
      generateStructuredResponse({ ...request(), input: "x".repeat(30_001) }),
    ).rejects.toThrow("too much");
    expect(reserve).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("aborts a slow request without retrying it", async () => {
    vi.useFakeTimers();
    vi.stubEnv("OPENROUTER_TIMEOUT_MS", "5000");
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new Error("aborted")), {
            once: true,
          });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const pending = expect(generateStructuredResponse(request())).rejects.toThrow("took too long");
    await vi.advanceTimersByTimeAsync(5000);
    await pending;
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("never exposes an unknown error through the public error mapper", () => {
    expect(aiErrorMessage(new Error("PRIVATE_SECRET"), "Try again")).toBe("Try again");
  });
});
