import { describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { allItems, drillFields, first, freezeToday, neighborhood, pageOf } from "./test.fixtures";

freezeToday();

type World = Awaited<ReturnType<typeof neighborhood>>;
type Caller = World["alice"];

// The first bytes of each kind of file, as the upload checks them.
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP = [...bytesOf("RIFF"), 0, 0, 0, 0, ...bytesOf("WEBPVP8 ")];

function bytesOf(text: string) {
  return [...new TextEncoder().encode(text)];
}

/** A file of `size` bytes that starts with `head`. */
function file(head: number[], size = 1000): ArrayBuffer {
  const bytes = new Uint8Array(size);
  bytes.set(head);
  return bytes.buffer;
}

async function upload(caller: Caller, head = PNG, size?: number): Promise<Id<"_storage">> {
  const { photoId } = await caller.action(api.photos.upload, { bytes: file(head, size) });
  return photoId;
}

const stored = (world: World, id: Id<"_storage">) =>
  world.t.run(async (ctx) => (await ctx.db.system.get("_storage", id)) !== null);

const storedCount = (world: World) =>
  world.t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length);

describe("RULE-006: a listing's photo is checked in Convex", () => {
  test("a JPEG, PNG or WebP of 5 MB at most is stored with the type its bytes show, and shows on the listing", async () => {
    const world = await neighborhood();
    const { alice } = world;
    for (const [head, type] of [
      [JPEG, "image/jpeg"],
      [PNG, "image/png"],
      [WEBP, "image/webp"],
    ] as const) {
      const { photoId, url } = await alice.action(api.photos.upload, { bytes: file(head) });
      expect(url).toMatch(/^https:\/\//);
      const kept = await world.t.run((ctx) => ctx.db.system.get("_storage", photoId));
      expect(kept?.contentType).toBe(type);
      await alice.mutation(api.tools.create, { ...drillFields, name: type, photoId });
    }
    const big = await upload(alice, JPEG, 5 * 1024 * 1024);
    await alice.mutation(api.tools.create, { ...drillFields, name: "Five MB", photoId: big });

    const mine = await pageOf(alice.query(api.tools.listMine, { ...allItems }));
    expect(mine.find((tool) => tool.name === "image/png")?.photoUrl).toMatch(/^https:\/\//);
    // The fixture's drill has none.
    expect(mine.find((tool) => tool.name === "Drill")?.photoUrl).toBeNull();
  });

  test("any other file, whatever it claims to be, or a bigger one, is refused before it is stored", async () => {
    const world = await neighborhood();
    const notPhotos = [
      file(bytesOf("just some text")),
      file(bytesOf('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')),
      file(bytesOf("<!doctype html><title>Not a photo</title>")),
      file([]),
    ];
    for (const bytes of notPhotos) {
      await expect(world.alice.action(api.photos.upload, { bytes })).rejects.toThrow(
        "A photo must be a JPEG, PNG or WebP image.",
      );
    }
    await expect(upload(world.alice, PNG, 5 * 1024 * 1024 + 1)).rejects.toThrow(
      "Keep the photo to 5 MB or less.",
    );
    expect(await storedCount(world)).toBe(0);
  });

  test("a photo carrying hidden details, such as where it was taken, is refused (RULE-005)", async () => {
    const world = await neighborhood();
    const segment = (marker: number, body: number[]) => [
      0xff,
      marker,
      (body.length + 2) >> 8,
      (body.length + 2) & 0xff,
      ...body,
    ];
    const chunk = (type: string, body: number[]) => [
      0,
      0,
      body.length >> 8,
      body.length & 0xff,
      ...bytesOf(type),
      ...body,
      0,
      0,
      0,
      0,
    ];
    const withDetails = [
      // A JPEG with an EXIF block, where phones write the GPS position.
      [0xff, 0xd8, ...segment(0xe1, [...bytesOf("Exif"), 0, 0, ...bytesOf("MM")]), 0xff, 0xda],
      // A JPEG with XMP, which can hold a location too.
      [
        0xff,
        0xd8,
        ...segment(0xe0, bytesOf("JFIF")),
        ...segment(0xe1, [...bytesOf("http://ns.adobe.com/xap/1.0/"), 0, ...bytesOf("<x/>")]),
        0xff,
        0xda,
      ],
      // A PNG with an eXIf chunk, and one with XMP in a text chunk.
      [...PNG, ...chunk("IHDR", new Array(13).fill(1)), ...chunk("eXIf", bytesOf("MM"))],
      [...PNG, ...chunk("iTXt", [...bytesOf("XML:com.adobe.xmp"), 0, ...bytesOf("<x/>")])],
      // A WebP with an EXIF chunk.
      [...WEBP.slice(0, 12), ...bytesOf("EXIF"), 2, 0, 0, 0, ...bytesOf("MM")],
    ];
    for (const head of withDetails) {
      await expect(upload(world.alice, head)).rejects.toThrow(
        "A photo can't carry hidden details, such as where it was taken. Add it from the form, which removes them.",
      );
    }
    expect(await storedCount(world)).toBe(0);

    // Without them, the same kinds of file are stored.
    await upload(world.alice, [0xff, 0xd8, ...segment(0xe0, bytesOf("JFIF")), 0xff, 0xda]);
    await upload(world.alice, [...PNG, ...chunk("IHDR", new Array(13).fill(1))]);
    expect(await storedCount(world)).toBe(2);
  });

  test("only the user who uploaded a photo can save it, and only with one listing", async () => {
    const world = await neighborhood();
    const { alice, bob, drill } = world;
    const photoId = await upload(alice);
    await expect(
      bob.mutation(api.tools.create, { ...drillFields, name: "Copy", photoId }),
    ).rejects.toThrow("That photo isn't one you uploaded. Add it again.");

    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, photoId });
    // Saving it again with the same listing keeps it.
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, photoId });
    expect(await stored(world, photoId)).toBe(true);
    await expect(
      alice.mutation(api.tools.create, { ...drillFields, name: "Second", photoId }),
    ).rejects.toThrow("That photo isn't one you uploaded. Add it again.");
  });

  test("replacing or removing a photo deletes the old file, and so does removing the listing", async () => {
    const world = await neighborhood();
    const { alice, drill } = world;
    const firstPhoto = await upload(alice, PNG);
    const secondPhoto = await upload(alice, JPEG);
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

    const thirdPhoto = await upload(alice, WEBP);
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, photoId: thirdPhoto });
    await alice.mutation(api.tools.remove, { toolId: drill });
    expect(await stored(world, thirdPhoto)).toBe(false);
  });

  test("a photo dropped before saving is deleted at once, by its uploader only, and never once saved", async () => {
    const world = await neighborhood();
    const { alice, bob, drill } = world;
    const dropped = await upload(alice);
    await bob.mutation(api.photos.discardUpload, { photoId: dropped });
    expect(await stored(world, dropped)).toBe(true);
    await alice.mutation(api.photos.discardUpload, { photoId: dropped });
    expect(await stored(world, dropped)).toBe(false);

    const saved = await upload(alice);
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, photoId: saved });
    await alice.mutation(api.photos.discardUpload, { photoId: saved });
    expect(await stored(world, saved)).toBe(true);
  });

  test("at most 10 photos wait to be saved per user, and the daily job deletes those a day old", async () => {
    const world = await neighborhood();
    const { alice, bob, drill } = world;
    const saved = await upload(alice);
    await alice.mutation(api.tools.update, { toolId: drill, ...drillFields, photoId: saved });
    for (let i = 0; i < 10; i++) {
      await upload(alice);
    }
    await expect(upload(alice)).rejects.toThrow(
      "You have 10 photos waiting to be saved with a listing. Save one, or try again tomorrow.",
    );
    // Others aren't held back.
    await upload(bob);

    // They came at noon. A minute short of a day later, they are kept.
    vi.setSystemTime(new Date("2026-11-11T11:59:00Z"));
    await world.t.mutation(internal.photos.deleteUnsavedUploads, {});
    expect(await storedCount(world)).toBe(12);

    vi.setSystemTime(new Date("2026-11-11T12:01:00Z"));
    await world.t.mutation(internal.photos.deleteUnsavedUploads, {});
    expect(await storedCount(world)).toBe(1);
    expect(await stored(world, saved)).toBe(true);
    await upload(alice);
  });

  test("only signed-in users can upload a photo (RULE-001)", async () => {
    const world = await neighborhood();
    await expect(world.t.action(api.photos.upload, { bytes: file(PNG) })).rejects.toThrow(
      "Sign in to continue.",
    );
    expect(await storedCount(world)).toBe(0);
  });
});

describe("RULE-005: the public list shows a tool's photo too", () => {
  test("name, category and the photo's address, nothing else", async () => {
    const world = await neighborhood();
    const photoId = await upload(world.alice);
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
    const photoId = await upload(world.alice);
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
