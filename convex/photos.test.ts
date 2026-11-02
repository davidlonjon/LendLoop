import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { allItems, drillFields, first, freezeToday, neighborhood, pageOf } from "./test.fixtures";

freezeToday();

type World = Awaited<ReturnType<typeof neighborhood>>;

/** A file in Convex's storage, as an upload from the browser leaves it. */
async function upload(world: World, type: string, bytes = 1000): Promise<Id<"_storage">> {
  return await world.t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(bytes)], { type })));
}

const stored = (world: World, id: Id<"_storage">) =>
  world.t.run(async (ctx) => (await ctx.db.system.get("_storage", id)) !== null);

describe("RULE-006: a listing's photo is checked in Convex", () => {
  test("a JPEG, PNG or WebP of 5 MB at most is accepted, and shows on the listing", async () => {
    const world = await neighborhood();
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      const photoId = await upload(world, type);
      await world.alice.mutation(api.tools.create, { ...drillFields, name: type, photoId });
    }
    const big = await upload(world, "image/jpeg", 5 * 1024 * 1024);
    await world.alice.mutation(api.tools.create, { ...drillFields, name: "Five MB", photoId: big });

    const mine = await pageOf(world.alice.query(api.tools.listMine, { ...allItems }));
    expect(mine.find((tool) => tool.name === "image/png")?.photoUrl).toMatch(/^https:\/\//);
    // The fixture's drill has none.
    expect(mine.find((tool) => tool.name === "Drill")?.photoUrl).toBeNull();
  });

  test("another kind of file, or a bigger one, is refused, and nothing is saved", async () => {
    const world = await neighborhood();
    const text = await upload(world, "text/plain");
    const svg = await upload(world, "image/svg+xml");
    const huge = await upload(world, "image/png", 5 * 1024 * 1024 + 1);
    for (const photoId of [text, svg]) {
      await expect(
        world.alice.mutation(api.tools.create, { ...drillFields, photoId }),
      ).rejects.toThrow("A photo must be a JPEG, PNG or WebP image.");
    }
    await expect(
      world.alice.mutation(api.tools.create, { ...drillFields, photoId: huge }),
    ).rejects.toThrow("Keep the photo to 5 MB or less.");
    expect(await pageOf(world.alice.query(api.tools.listMine, { ...allItems }))).toHaveLength(1);
  });

  test("a photo belongs to one listing: another can't take it", async () => {
    const world = await neighborhood();
    const photoId = await upload(world, "image/png");
    await world.alice.mutation(api.tools.update, { toolId: world.drill, ...drillFields, photoId });
    await expect(
      world.bob.mutation(api.tools.create, { ...drillFields, name: "Copy", photoId }),
    ).rejects.toThrow("That photo belongs to another listing.");
  });

  test("replacing or removing a photo deletes the old file, and so does removing the listing", async () => {
    const world = await neighborhood();
    const { alice, drill } = world;
    const firstPhoto = await upload(world, "image/png");
    const secondPhoto = await upload(world, "image/jpeg");
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, photoId: firstPhoto });

    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, photoId: secondPhoto });
    expect(await stored(world, firstPhoto)).toBe(false);

    // Without photoId, the photo stays; with null, it goes.
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields });
    expect(await stored(world, secondPhoto)).toBe(true);
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, photoId: null });
    expect(await stored(world, secondPhoto)).toBe(false);
    expect(
      first(await pageOf(alice.query(api.tools.listMine, { ...allItems }))).photoUrl,
    ).toBeNull();

    const thirdPhoto = await upload(world, "image/webp");
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, photoId: thirdPhoto });
    await alice.mutation(api.tools.remove, { toolId: drill });
    expect(await stored(world, thirdPhoto)).toBe(false);
  });

  test("only signed-in users get an upload address (RULE-001)", async () => {
    const { t, bob } = await neighborhood();
    expect(await bob.mutation(api.tools.generateUploadUrl, {})).toMatch(/^https:\/\//);
    await expect(t.mutation(api.tools.generateUploadUrl, {})).rejects.toThrow(
      "Sign in to continue.",
    );
  });
});

describe("RULE-005: the public list shows a tool's photo too", () => {
  test("name, category and the photo's address, nothing else", async () => {
    const world = await neighborhood();
    const photoId = await upload(world, "image/png");
    await world.alice.mutation(api.tools.update, {
      toolId: world.drill,
      ...drillFields,
      photoId,
    });
    const [tool] = await pageOf(world.t.query(api.tools.listPublic, { ...allItems }));
    expect(Object.keys(tool!).sort()).toEqual(["category", "name", "photoUrl"]);
    expect(tool).toMatchObject({ name: "Drill", category: "Power tools" });
    expect(tool!.photoUrl).toMatch(/^https:\/\//);
  });

  test("request lists show the tool's photo for its thumbnail", async () => {
    const world = await neighborhood();
    const photoId = await upload(world, "image/png");
    await world.alice.mutation(api.tools.update, { toolId: world.drill, ...drillFields, photoId });
    await world.bob.mutation(api.loans.request, {
      toolId: world.drill,
      startDate: "2026-11-15",
      endDate: "2026-11-16",
    });
    const mine = first(await pageOf(world.bob.query(api.loans.listMine, { ...allItems })));
    expect(mine.toolPhotoUrl).toMatch(/^https:\/\//);
  });
});
