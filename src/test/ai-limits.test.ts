import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { AiRequestLimitError, reserveAiRequest } from "@/lib/ai-limits.server";

function rpcClient(error: { code: string; message: string } | null) {
  const rpc = vi.fn().mockResolvedValue({ error });
  return { rpc, client: { rpc } as unknown as Pick<SupabaseClient<Database>, "rpc"> };
}

describe("AI request reservations", () => {
  it.each(["recipes", "shopping"] as const)(
    "reserves %s once before proceeding",
    async (feature) => {
      const { client, rpc } = rpcClient(null);
      await expect(reserveAiRequest(client, feature)).resolves.toBeUndefined();
      expect(rpc).toHaveBeenCalledExactlyOnceWith("reserve_ai_request", {
        request_feature: feature,
      });
    },
  );

  it.each([
    ["AI_LIMIT_USER_DAILY", "user_daily"],
    ["AI_LIMIT_GLOBAL_DAILY", "global_daily"],
    ["AI_LIMIT_COOLDOWN", "cooldown"],
  ])("maps %s to a safe actionable error", async (message, reason) => {
    const { client, rpc } = rpcClient({ code: "P0001", message });
    await expect(reserveAiRequest(client, "recipes")).rejects.toMatchObject({
      name: "AiRequestLimitError",
      reason,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it.each([
    { code: "PGRST202", message: "Missing RPC; internal configuration details" },
    { code: "42501", message: "Private authorization details" },
    { code: "P0001", message: "AI_LIMIT_UNAVAILABLE" },
    { code: "unexpected", message: "AI_LIMIT_USER_DAILY" },
  ])("fails closed without leaking an unrecognized database error", async (error) => {
    const { client } = rpcClient(error);
    await expect(reserveAiRequest(client, "shopping")).rejects.toEqual(
      new AiRequestLimitError("unavailable"),
    );
  });

  it("fails closed on network failure and does not retry a possibly committed reservation", async () => {
    const { client, rpc } = rpcClient(null);
    rpc.mockRejectedValue(new Error("transport details that must stay private"));
    await expect(reserveAiRequest(client, "recipes")).rejects.toEqual(
      new AiRequestLimitError("unavailable"),
    );
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
