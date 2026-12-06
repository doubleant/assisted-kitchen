import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type AiFeature = "recipes" | "shopping";
type LimitReason = "user_daily" | "global_daily" | "cooldown" | "unavailable";

const limitMessages: Record<LimitReason, string> = {
  user_daily:
    "You've reached today's recipe and shopping idea limit. Please try again after midnight UTC.",
  global_daily: "AI ideas have reached today's usage limit. Please try again after midnight UTC.",
  cooldown: "Please wait a little before generating more AI ideas.",
  unavailable: "AI ideas are temporarily unavailable. Please try again later.",
};

export class AiRequestLimitError extends Error {
  readonly reason: LimitReason;

  constructor(reason: LimitReason) {
    super(limitMessages[reason]);
    this.name = "AiRequestLimitError";
    this.reason = reason;
  }
}

// Extend the local RPC type without rewriting Lovable's generated database types.
// The additive SQL in deploy/001_ai_request_limits.sql must be installed first.
type DatabaseWithAiLimits = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Functions"> & {
    Functions: Database["public"]["Functions"] & {
      reserve_ai_request: {
        Args: { request_feature: AiFeature };
        Returns: undefined;
      };
    };
  };
};

type AuthenticatedRpcClient = Pick<SupabaseClient<Database>, "rpc">;

/** Reserve before any paid call; an unavailable limiter always blocks generation. */
export async function reserveAiRequest(
  supabase: AuthenticatedRpcClient,
  feature: AiFeature,
): Promise<void> {
  const client = supabase as unknown as Pick<SupabaseClient<DatabaseWithAiLimits>, "rpc">;
  try {
    const { error } = await client.rpc("reserve_ai_request", { request_feature: feature });
    if (!error) return;

    if (error.code === "P0001") {
      if (error.message === "AI_LIMIT_USER_DAILY") throw new AiRequestLimitError("user_daily");
      if (error.message === "AI_LIMIT_GLOBAL_DAILY") throw new AiRequestLimitError("global_daily");
      if (error.message === "AI_LIMIT_COOLDOWN") throw new AiRequestLimitError("cooldown");
    }
    throw new AiRequestLimitError("unavailable");
  } catch (error) {
    if (error instanceof AiRequestLimitError) throw error;
    // Never pass database or transport error details through to the browser.
    throw new AiRequestLimitError("unavailable");
  }
}
