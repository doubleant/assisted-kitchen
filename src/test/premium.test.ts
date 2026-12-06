import { describe, expect, it } from "vitest";
import { premiumToolsPolicy } from "@/lib/premium";

describe("Free Premium tools", () => {
  it("requires no subscription while keeping private tools signed-in", () => {
    expect(premiumToolsPolicy.requiresSubscription).toBe(false);
    expect(premiumToolsPolicy.requiresSignIn).toBe(true);
  });
});