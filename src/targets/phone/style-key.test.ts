import { afterEach, describe, expect, it, vi } from "vitest";
import { backend } from "./backend";

const ask = { mapID: "M", styleID: null, hidden: [], theme: "light" as const, tiles: "4.00" };

const phone = () => {
  const fetcher = vi.fn(async () => new Response('{"version":8}'));
  vi.stubGlobal("fetch", fetcher);
  return () => fetcher.mock.calls[0] as unknown as [string, RequestInit];
};

describe("the key on a style's request", () => {
  afterEach(() => {
    backend.useToken(() => null);
    vi.unstubAllGlobals();
  });

  // 416 the phone draws its own layers only for the key
  it("goes in a header to the phone's own address, never in the URL", async () => {
    const asked = phone();
    backend.useToken(() => "secret-key");
    await backend.style(ask);
    const [url, init] = asked();
    expect(url.startsWith("/riki/v1/maps/M/style?")).toBe(true);
    expect(url).not.toContain("secret-key");
    expect(init.headers).toEqual({ Authorization: "Bearer secret-key" });
  });

  // 416 a browser that may not edit asks as before
  it("is not sent by a browser without one", async () => {
    const asked = phone();
    await backend.style(ask);
    expect(asked()[1].headers).toBeUndefined();
  });

  // 416 a wrong key, or a phone from before this, answers the style all the same
  it("draws whatever the phone answers to it", async () => {
    phone();
    backend.useToken(() => "stale");
    expect(await backend.style(ask)).toEqual({ ok: true, value: { version: 8 } });
  });
});
