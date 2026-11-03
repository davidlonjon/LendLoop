import { describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { hasHiddenDetails, withoutHiddenDetails } from "./lib/photos";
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

/**
 * A file of `size` bytes that starts with `head`. A WebP head that leaves its
 * size at 0 gets the file's real size, as a real WebP has.
 */
function file(head: number[], size = 1000): ArrayBuffer {
  const bytes = new Uint8Array(size);
  bytes.set(head);
  const view = new DataView(bytes.buffer);
  if (head[0] === 0x52 && view.getUint32(4, true) === 0) {
    view.setUint32(4, size - 8, true);
  }
  return bytes.buffer;
}

/** A JPEG segment: its marker, its length, then its body. */
function segment(marker: number, body: number[]) {
  return [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body];
}

/** A PNG chunk: its length, its type, its body, then a checksum, left at 0. */
function chunk(type: string, body: number[]) {
  return [0, 0, body.length >> 8, body.length & 0xff, ...bytesOf(type), ...body, 0, 0, 0, 0];
}

/** A WebP chunk: its type, its length, then its body, padded to an even length. */
function webpChunk(type: string, body: number[]) {
  const size = body.length;
  return [...bytesOf(type), size & 0xff, size >> 8, 0, 0, ...body, ...(size % 2 ? [0] : [])];
}

/** A whole WebP file of these chunks, its header giving the size of what follows it. */
function webpOf(...chunks: number[][]) {
  const size = 4 + chunks.flat().length;
  return [...bytesOf("RIFF"), size & 0xff, size >> 8, 0, 0, ...bytesOf("WEBP"), ...chunks.flat()];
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
      // A JPEG with IPTC, in Photoshop's block, which can name the place.
      [
        0xff,
        0xd8,
        ...segment(0xe0, bytesOf("JFIF")),
        ...segment(0xed, [...bytesOf("Photoshop 3.0"), 0, ...bytesOf("8BIM")]),
        0xff,
        0xda,
      ],
      // A JPEG with a comment.
      [0xff, 0xd8, ...segment(0xfe, bytesOf("Taken at 12 Elm Street")), 0xff, 0xda],
      // A JPEG followed by a second image, as phones add, with its own EXIF.
      [
        0xff,
        0xd8,
        ...segment(0xe0, bytesOf("JFIF")),
        0xff,
        0xda,
        0x12,
        0x34,
        0xff,
        0xd9,
        0xff,
        0xd8,
        ...segment(0xe1, [...bytesOf("Exif"), 0, 0, ...bytesOf("MM")]),
      ],
      // A PNG with a plain text chunk, and one with bytes after its end.
      [...PNG, ...chunk("tEXt", [...bytesOf("Comment"), 0, ...bytesOf("Taken at 12 Elm Street")])],
      [...PNG, ...chunk("IHDR", new Array(13).fill(1)), ...chunk("IEND", []), ...bytesOf("Exif")],
      // A WebP whose header covers only part of the file.
      [...bytesOf("RIFF"), 12, 0, 0, 0, ...bytesOf("WEBPVP8 ")],
    ];
    for (const head of withDetails) {
      await expect(upload(world.alice, head)).rejects.toThrow(
        "A photo can't carry hidden details, such as where it was taken. Add it from the form, which removes them.",
      );
    }
    expect(await storedCount(world)).toBe(0);

    // Without them, the same kinds of file are stored, including a JPEG and
    // a PNG that end exactly where their image ends.
    await upload(world.alice, [0xff, 0xd8, ...segment(0xe0, bytesOf("JFIF")), 0xff, 0xda]);
    await upload(world.alice, [...PNG, ...chunk("IHDR", new Array(13).fill(1))]);
    const jpegEnd = [0xff, 0xd8, ...segment(0xe0, bytesOf("JFIF")), 0xff, 0xda, 0x12, 0xff, 0xd9];
    await upload(world.alice, jpegEnd, jpegEnd.length);
    const pngEnd = [...PNG, ...chunk("IHDR", new Array(13).fill(1)), ...chunk("IEND", [])];
    await upload(world.alice, pngEnd, pngEnd.length);
    await upload(world.alice, WEBP);
    expect(await storedCount(world)).toBe(5);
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

describe("RULE-005: the form sends the picture only", () => {
  // The form redraws each photo, then keeps only the picture's blocks: Safari
  // adds EXIF, with the picture's size and colors, and an empty IPTC block.
  test("removing the blocks besides the picture leaves the same file as one drawn without them", () => {
    const jfif = segment(0xe0, bytesOf("JFIF"));
    const imageData = [0xff, 0xda, 0, 2, 0x12, 0x34, 0xff, 0xd9];
    const exif = segment(0xe1, [...bytesOf("Exif"), 0, 0, ...bytesOf("MM")]);
    const iptc = segment(0xed, [...bytesOf("Photoshop 3.0"), 0, ...bytesOf("8BIM")]);
    const comment = segment(0xfe, bytesOf("Taken at 12 Elm Street"));
    const header = chunk("IHDR", new Array(13).fill(1));
    const pixels = chunk("IDAT", [1, 2, 3]);
    const end = chunk("IEND", []);
    const vp8x = (flags: number) => webpChunk("VP8X", [flags, 0, 0, 0, 3, 0, 0, 2, 0, 0]);
    const vp8 = webpChunk("VP8 ", [1, 2, 3]);
    const cases = [
      {
        type: "image/jpeg",
        clean: [0xff, 0xd8, ...jfif, ...imageData],
        // A second image after the first, as phones add.
        full: [0xff, 0xd8, ...jfif, ...exif, ...iptc, ...comment, ...imageData, 0xff, 0xd8],
      },
      {
        type: "image/png",
        clean: [...PNG, ...header, ...pixels, ...end],
        full: [
          ...PNG,
          ...header,
          ...chunk("eXIf", bytesOf("MM")),
          ...chunk("tEXt", [...bytesOf("Comment"), 0, ...bytesOf("Elm Street")]),
          ...pixels,
          ...end,
          ...bytesOf("Exif"),
        ],
      },
      {
        type: "image/webp",
        clean: webpOf(vp8x(0x10), vp8),
        // The VP8X chunk's flags say EXIF (0x08) and XMP (0x04) follow.
        full: [
          ...webpOf(vp8x(0x1c), vp8, webpChunk("EXIF", bytesOf("MM")), webpChunk("XMP ", [1])),
          ...bytesOf("Exif"),
        ],
      },
    ] as const;
    for (const { type, clean, full } of cases) {
      const bytes = new Uint8Array(full);
      expect(hasHiddenDetails(bytes, type)).toBe(true);
      expect([...withoutHiddenDetails(bytes, type)]).toEqual(clean);
      // A file with nothing to remove comes back as it was.
      expect(hasHiddenDetails(new Uint8Array(clean), type)).toBe(false);
      expect([...withoutHiddenDetails(new Uint8Array(clean), type)]).toEqual(clean);
    }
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
