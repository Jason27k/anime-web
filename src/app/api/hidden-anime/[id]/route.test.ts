// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, revalidateTag } = vi.hoisted(() => ({
  db: {
    found: [] as object[],
    insert: vi.fn(),
    delete: vi.fn(),
  },
  revalidateTag: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidateTag }));
vi.mock("@/lib/catalog", () => ({ CATALOG_TAG: "catalog" }));
vi.mock("@/lib/db", () => ({
  ownerDb: {
    select: () => ({ from: () => ({ where: async () => db.found }) }),
    insert: () => ({
      values: (row: object) => ({
        onConflictDoNothing: async () => db.insert(row),
      }),
    }),
    delete: () => ({ where: async () => db.delete() }),
  },
}));

import { DELETE, PUT } from "./route";

const call = (handler: typeof PUT, id: string, secret = "s3cret") =>
  handler(
    new Request(`http://localhost/api/hidden-anime/${id}`, {
      headers: { authorization: `Bearer ${secret}` },
    }),
    { params: Promise.resolve({ id }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CRON_SECRET", "s3cret");
  db.found = [{ romaji: "Wan Pisu", english: "One Piece" }];
});

describe("hidden-anime route", () => {
  it("hides an anime and expires the cached schedule", async () => {
    const res = await call(PUT, "21");
    expect(await res.json()).toEqual({
      id: 21,
      title: "One Piece",
      hidden: true,
    });
    expect(db.insert).toHaveBeenCalledWith({ animeId: 21 });
    expect(revalidateTag).toHaveBeenCalledWith("catalog", { expire: 0 });
  });

  it("shows an anime again", async () => {
    const res = await call(DELETE, "21");
    expect((await res.json()).hidden).toBe(false);
    expect(db.delete).toHaveBeenCalledOnce();
    expect(revalidateTag).toHaveBeenCalledOnce();
  });

  it.each([
    ["a wrong secret", "21", "nope", 401],
    ["a malformed id", "21abc", "s3cret", 400],
    ["an id too big for Postgres", "9999999999", "s3cret", 400],
  ])("rejects %s without writing", async (_, id, secret, status) => {
    expect((await call(PUT, id, secret)).status).toBe(status);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it("returns 404 for an anime that isn't in the catalog", async () => {
    db.found = [];
    expect((await call(PUT, "21")).status).toBe(404);
    expect(db.insert).not.toHaveBeenCalled();
  });
});
