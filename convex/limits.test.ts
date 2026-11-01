import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { drillFields, freezeToday, neighborhood } from "./test.fixtures";

freezeToday();

describe("RULE-020: limits per user", () => {
  test("the 10th active listing is accepted, the 11th refused, and removing one frees a place", async () => {
    const { alice } = await neighborhood();
    // The fixture's drill is Alice's first listing.
    const tools: Id<"tools">[] = [];
    for (let i = 2; i <= 10; i++) {
      tools.push(await alice.mutation(api.tools.create, { ...drillFields, name: `Tool ${i}` }));
    }
    await expect(
      alice.mutation(api.tools.create, { ...drillFields, name: "Tool 11" }),
    ).rejects.toThrow("You have 10 listings, the most allowed. Remove a listing to add another.");

    await alice.mutation(api.tools.remove, { toolId: tools[0]! });
    await alice.mutation(api.tools.create, { ...drillFields, name: "Tool 11" });
  });

  test("admins have the same listing limit", async () => {
    const { dana } = await neighborhood();
    for (let i = 1; i <= 10; i++) {
      await dana.mutation(api.tools.create, { ...drillFields, name: `Tool ${i}` });
    }
    await expect(
      dana.mutation(api.tools.create, { ...drillFields, name: "Tool 11" }),
    ).rejects.toThrow("Remove a listing to add another.");
  });

  test("the 10th pending request is accepted, the 11th refused, and an answer or a cancellation frees a place", async () => {
    const { alice, bob, drill } = await neighborhood();
    const ask = (day: number) =>
      bob.mutation(api.loans.request, {
        toolId: drill,
        startDate: `2026-11-${day}`,
        endDate: `2026-11-${day}`,
      });
    // Pending requests don't block each other, so all can be for the drill.
    const requests: Id<"loans">[] = [];
    for (let day = 11; day <= 20; day++) {
      requests.push(await ask(day));
    }
    await expect(ask(21)).rejects.toThrow(
      "You have 10 pending requests, the most allowed. Cancel a request or wait for answers.",
    );

    await bob.mutation(api.loans.cancel, { loanId: requests[0]! });
    await ask(21);
    await expect(ask(22)).rejects.toThrow("Cancel a request or wait for answers.");

    // A declined request is no longer pending either.
    await alice.mutation(api.loans.decline, { loanId: requests[1]! });
    await ask(22);
  });

  test("approved requests don't count toward the limit", async () => {
    const { alice, bob, drill } = await neighborhood();
    for (let day = 11; day <= 20; day++) {
      const loanId = await bob.mutation(api.loans.request, {
        toolId: drill,
        startDate: `2026-11-${day}`,
        endDate: `2026-11-${day}`,
      });
      await alice.mutation(api.loans.approve, { loanId });
    }
    await bob.mutation(api.loans.request, {
      toolId: drill,
      startDate: "2026-11-21",
      endDate: "2026-11-21",
    });
  });
});
