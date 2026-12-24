import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const options = {
  apiUrl: "https://api.example.test",
  projectKey: `pk_${"a".repeat(43)}`,
};
const manual = { ...options, trackInitialPage: false };
const sessionTimeout = 30 * 60 * 1000;
let browser;
let sdk;

function setupBrowser() {
  const values = new Map();
  return {
    crypto: globalThis.crypto,
    location: new URL("https://site.example.test/?from=demo#top"),
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
    fetch: vi.fn(async (_url, request) => {
      const { eventId } = JSON.parse(request.body);
      return Response.json({ eventId, status: "stored" }, { status: 201 });
    }),
  };
}

function eventAt(index) {
  return JSON.parse(browser.fetch.mock.calls[index][1].body);
}

beforeEach(async () => {
  vi.resetModules();
  browser = setupBrowser();
  vi.stubGlobal("window", browser);
  sdk = await import("../src/index.ts");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("browser analytics SDK", () => {
  it("sends one initial page view per document and strips search and hash from SPA paths", async () => {
    expect(sdk.init(options)).toBe(true);
    expect(sdk.init({ ...options, apiUrl: `${options.apiUrl}/` })).toBe(true);
    expect(browser.fetch).toHaveBeenCalledTimes(1);
    expect(browser.fetch).toHaveBeenCalledWith(
      `${options.apiUrl}/events`,
      expect.objectContaining({
        method: "POST",
        credentials: "omit",
        headers: {
          "Content-Type": "application/json",
          "X-Project-Key": options.projectKey,
        },
      }),
    );
    expect(eventAt(0)).toMatchObject({ name: "page_view", path: "/" });
    await expect(sdk.page("/pricing?from=demo#plans")).resolves.toBe(true);
    const pricing = eventAt(1);
    expect(pricing).toMatchObject({
      name: "page_view",
      path: "/pricing",
      visitorId: eventAt(0).visitorId,
    });
    expect(pricing.eventId).not.toBe(eventAt(0).eventId);

    vi.resetModules();
    const reloaded = await import("../src/index.ts");
    browser.location = new URL("https://site.example.test/signup?plan=plus");
    expect(reloaded.init(options)).toBe(true);
    expect(browser.fetch).toHaveBeenCalledTimes(3);
    expect(eventAt(2)).toMatchObject({
      path: "/signup",
      visitorId: pricing.visitorId,
      sessionId: pricing.sessionId,
    });
  });

  it("rotates the session at exactly 30 minutes since the last event", async () => {
    const start = Date.parse("2026-01-01T10:00:00Z");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(start);
    expect(sdk.init(manual)).toBe(true);
    expect(sdk.init(options)).toBe(true);
    expect(browser.fetch).not.toHaveBeenCalled();
    await expect(sdk.page()).resolves.toBe(true);

    const recent = start + sessionTimeout - 1;
    vi.setSystemTime(recent);
    await expect(sdk.track("signup")).resolves.toBe(true);
    expect(eventAt(1).sessionId).toBe(eventAt(0).sessionId);

    vi.setSystemTime(recent + sessionTimeout);
    await expect(sdk.page()).resolves.toBe(true);
    expect(eventAt(2).sessionId).not.toBe(eventAt(1).sessionId);
    expect(eventAt(2).visitorId).toBe(eventAt(1).visitorId);
  });

  it("keeps identifiers separate for projects and reuses them on return", async () => {
    expect(sdk.init(manual)).toBe(true);
    await expect(sdk.page()).resolves.toBe(true);
    expect(sdk.init({ ...manual, projectKey: `pk_${"b".repeat(43)}` })).toBe(
      true,
    );
    await expect(sdk.page()).resolves.toBe(true);
    expect(eventAt(1).visitorId).not.toBe(eventAt(0).visitorId);
    expect(eventAt(1).sessionId).not.toBe(eventAt(0).sessionId);
    expect(sdk.init(manual)).toBe(true);
    await expect(sdk.page()).resolves.toBe(true);
    expect(eventAt(2)).toMatchObject({
      visitorId: eventAt(0).visitorId,
      sessionId: eventAt(0).sessionId,
    });
  });

  it("persists opt-out across reload and resets both IDs without reenabling collection", async () => {
    expect(sdk.init(manual)).toBe(true);
    await expect(sdk.page()).resolves.toBe(true);
    sdk.setTrackingEnabled(false);
    vi.resetModules();
    const reloaded = await import("../src/index.ts");
    expect(reloaded.init(options)).toBe(true);
    reloaded.resetIdentifiers();
    await expect(reloaded.page()).resolves.toBe(false);
    await expect(reloaded.track("signup")).resolves.toBe(false);
    expect(browser.fetch).toHaveBeenCalledTimes(1);

    reloaded.setTrackingEnabled(true);
    await expect(reloaded.page()).resolves.toBe(true);
    expect(eventAt(1).visitorId).not.toBe(eventAt(0).visitorId);
    expect(eventAt(1).sessionId).not.toBe(eventAt(0).sessionId);
  });

  it("still honors opt-out when localStorage is unavailable", async () => {
    Object.defineProperty(browser, "localStorage", {
      get() {
        throw new Error("Storage denied");
      },
    });
    expect(sdk.init(manual)).toBe(true);
    await expect(sdk.page()).resolves.toBe(true);
    await expect(sdk.page()).resolves.toBe(true);
    expect(eventAt(1).visitorId).toBe(eventAt(0).visitorId);
    sdk.setTrackingEnabled(false);
    await expect(sdk.page()).resolves.toBe(false);
    expect(browser.fetch).toHaveBeenCalledTimes(2);
  });

  it("handles failed requests and bad receipts and can send after recovery", async () => {
    browser.fetch.mockRejectedValueOnce(new TypeError("Network unavailable"));
    expect(sdk.init(options)).toBe(true);
    browser.fetch.mockRejectedValueOnce(new TypeError("Network unavailable"));
    await expect(sdk.track("signup")).resolves.toBe(false);
    browser.fetch.mockResolvedValueOnce(Response.json({}, { status: 503 }));
    await expect(sdk.page()).resolves.toBe(false);
    browser.fetch.mockResolvedValueOnce(
      Response.json({ eventId: "wrong", status: "stored" }, { status: 201 }),
    );
    await expect(sdk.page()).resolves.toBe(false);
    await expect(sdk.page()).resolves.toBe(true);
    expect(browser.fetch).toHaveBeenCalledTimes(5);
  });
});
