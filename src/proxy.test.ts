// @vitest-environment node
import { describe, it, vi, expect, beforeEach, afterEach } from "vitest";
import { type NextFetchEvent, NextRequest } from "next/server";

vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: () => () => {
    return new Response("clerk");
  },
}));
describe("proxy: anime ids", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it("returns a 404 for an id that isn't in the catalog", async () => {
    const { default: proxy } = await import("./proxy");
    const fakeFetch = vi.fn(async () => {
      return Response.json([1, 2, 3]);
    });
    vi.stubGlobal("fetch", fakeFetch);

    const request = new NextRequest("http://localhost:3000/anime/999");
    const response = await proxy(request, {} as NextFetchEvent);
    expect(response?.status).toBe(404);
  });

  it("passes a known id through to Clerk", async () => {
    const { default: proxy } = await import("./proxy");
    const fakeFetch = vi.fn(async () => {
      return Response.json([1, 2, 3]);
    });
    vi.stubGlobal("fetch", fakeFetch);

    const request = new NextRequest("http://localhost:3000/anime/1");
    const response = await proxy(request, {} as NextFetchEvent);
    expect(response?.status).toBe(200);
    expect(await response?.text()).toBe("clerk");
  });
  it("reuses the ids within 10 minutes", async () => {
    const { default: proxy } = await import("./proxy");
    const fakeFetch = vi
      .fn()
      .mockImplementation(async () => Response.json([1, 2, 3]));
    vi.stubGlobal("fetch", fakeFetch);

    const request = new NextRequest("http://localhost:3000/anime/1");
    await proxy(request, {} as NextFetchEvent);
    await proxy(request, {} as NextFetchEvent);
    expect(fakeFetch).toHaveBeenCalledTimes(1);
  });

  it("fetches the ids again after 10 minutes", async () => {
    const { default: proxy } = await import("./proxy");
    const fakeFetch = vi
      .fn()
      .mockImplementation(async () => Response.json([1, 2, 3]));
    vi.stubGlobal("fetch", fakeFetch);
    const request = new NextRequest("http://localhost:3000/anime/1");
    await proxy(request, {} as NextFetchEvent);
    vi.advanceTimersByTime(600000);
    await proxy(request, {} as NextFetchEvent);
    expect(fakeFetch).toHaveBeenCalledTimes(2);
  });

  it("returns 404 for ids containing non-integers", async () => {
    const { default: proxy } = await import("./proxy");
    const fakeFetch = vi
      .fn()
      .mockImplementation(async () => Response.json([1, 2, 3]));
    vi.stubGlobal("fetch", fakeFetch);
    const requestAlpha = new NextRequest("http://localhost:3000/anime/abc");
    const responseAlpha = await proxy(requestAlpha, {} as NextFetchEvent);
    expect(responseAlpha?.status).toBe(404);
    expect(fakeFetch).not.toHaveBeenCalled();

    const requestMixed = new NextRequest("http://localhost:3000/anime/12abc");
    const responseMixed = await proxy(requestMixed, {} as NextFetchEvent);
    expect(responseMixed?.status).toBe(404);
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});
