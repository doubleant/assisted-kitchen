import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PremiumWorkspace } from "@/components/premium-dialog";
import type { PremiumOverview } from "@/lib/premium-tools.functions";

const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(),
  generateAdvice: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/premium-tools.functions", () => ({
  getPremiumOverview: mocks.getOverview,
  generateShoppingAdvice: mocks.generateAdvice,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/hooks/use-cooking-profile", () => ({
  useCookingProfile: () => ({ data: { preferences: {} }, isError: false }),
}));
vi.mock("@/components/shopping-recommendations", () => ({ ShoppingRecommendations: () => null }));
vi.mock("@/components/meal-planner", () => ({ MealPlanner: () => null }));
vi.mock("@/components/saved-recipe-matches", () => ({ SavedRecipeMatches: () => null }));

const suggestion = {
  name: "Paprika",
  reason: "Season roasted vegetables",
  recipeIdeas: ["Roasted potatoes"],
};
let overview: PremiumOverview;
let declines: { name: string; item_key: string }[];
let client: QueryClient;

beforeEach(() => {
  vi.clearAllMocks();
  overview = {
    kitchen: [{ name: "Potatoes", quantity: 2 }],
    usage: [],
    shopping: [],
    advice: { orderReview: "You buy vegetables.", sauces: [suggestion], foods: [] },
    adviceDate: "2026-12-06T12:00:00.000Z",
  };
  declines = [];
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  mocks.getOverview.mockImplementation(async () => overview);
  mocks.generateAdvice.mockResolvedValue({ error: null });
  mocks.insert.mockImplementation(async ({ name }: { name: string }) => {
    declines.push({ name, item_key: name.toLowerCase() });
    return { error: null };
  });
  mocks.from.mockImplementation((table: string) => {
    const result = () => ({ data: table === "restock_declines" ? declines : [], error: null });
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      order: async () => result(),
      insert: mocks.insert,
      then: (resolve: (value: ReturnType<typeof result>) => unknown) =>
        Promise.resolve(result()).then(resolve),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    return query;
  });
});

afterEach(() => {
  cleanup();
  client.clear();
});

async function openWorkspace() {
  render(
    <QueryClientProvider client={client}>
      <PremiumWorkspace userId="test-user" onEditProfile={() => {}} />
    </QueryClientProvider>,
  );
  await screen.findByRole("tab", { name: "Add More Flavor" });
  await waitFor(() => {
    expect(client.getQueryState(["restock-declines", "test-user"])?.status).toBe("success");
    expect(client.isFetching()).toBe(0);
  });
}

function switchTab(name: string) {
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0, ctrlKey: false });
}

describe("Premium advice requires an explicit generation request", () => {
  it.each(["short", "empty"])(
    "does not generate on mounting or switching tabs with %s saved results",
    async (kind) => {
      if (kind === "empty")
        overview.advice = { orderReview: "No useful additions.", sauces: [], foods: [] };
      await openWorkspace();
      expect(mocks.generateAdvice).not.toHaveBeenCalled();

      switchTab("Add More Flavor");
      await screen.findByRole("button", { name: "Find new food & flavor ideas" });
      switchTab("Goal Getters");
      await screen.findByRole("button", { name: "Review orders & suggest foods" });
      fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
      await waitFor(() => expect(mocks.getOverview).toHaveBeenCalledTimes(2));
      expect(mocks.generateAdvice).not.toHaveBeenCalled();
    },
  );

  it("dismisses the last suggestion without requesting replacements", async () => {
    await openWorkspace();
    switchTab("Add More Flavor");
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss Paprika" }));
    await waitFor(() =>
      expect(mocks.insert).toHaveBeenCalledWith({ user_id: "test-user", name: "Paprika" }),
    );
    expect(
      await screen.findByText(
        "No suggestions remain here. Use the button above when you want new ideas.",
      ),
    ).toBeVisible();
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(mocks.generateAdvice).not.toHaveBeenCalled();
  });

  it("makes one request per explicit click and accepts empty refreshed results", async () => {
    let generation = 0;
    mocks.generateAdvice.mockImplementation(async () => {
      generation += 1;
      overview = {
        ...overview,
        advice: { orderReview: "No useful additions.", sauces: [], foods: [] },
        adviceDate: `2026-12-06T12:00:0${generation}.000Z`,
      };
      return { error: null };
    });
    await openWorkspace();
    switchTab("Add More Flavor");
    fireEvent.click(await screen.findByRole("button", { name: "Find new food & flavor ideas" }));
    await waitFor(() => {
      expect(mocks.getOverview).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: "Find new food & flavor ideas" })).toBeEnabled();
    });
    expect(mocks.generateAdvice).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText("No suggestions remain here. Use the button above when you want new ideas."),
    ).toBeVisible();

    switchTab("Goal Getters");
    fireEvent.click(await screen.findByRole("button", { name: "Review orders & suggest foods" }));
    await waitFor(() => {
      expect(mocks.getOverview).toHaveBeenCalledTimes(3);
      expect(screen.getByRole("button", { name: "Review orders & suggest foods" })).toBeEnabled();
    });
    expect(mocks.generateAdvice).toHaveBeenCalledTimes(2);
  });
});
