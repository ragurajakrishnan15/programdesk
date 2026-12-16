import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRules, isToken, setApiKey } from "../api.js";

const JWT = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1MSJ9.c2ln";

describe("isToken", () => {
  it("recognizes a JWT-shaped string", () => {
    expect(isToken(JWT)).toBe(true);
  });

  it("rejects a demo key", () => {
    expect(isToken("demo-underwriter-key")).toBe(false);
  });
});

describe("auth header", () => {
  let sent;
  beforeEach(() => {
    localStorage.clear();
    sent = null;
    vi.stubGlobal("fetch", async (_url, options) => {
      sent = options.headers;
      return { ok: true, json: async () => ({}) };
    });
  });

  it("sends a Bearer header for a token", async () => {
    setApiKey(JWT);
    await getRules();
    expect(sent.Authorization).toBe(`Bearer ${JWT}`);
    expect(sent["x-api-key"]).toBeUndefined();
  });

  it("sends x-api-key for a demo key", async () => {
    setApiKey("demo-underwriter-key");
    await getRules();
    expect(sent["x-api-key"]).toBe("demo-underwriter-key");
    expect(sent.Authorization).toBeUndefined();
  });

  it("sends no credential when signed out", async () => {
    await getRules();
    expect(sent.Authorization).toBeUndefined();
    expect(sent["x-api-key"]).toBeUndefined();
  });
});
