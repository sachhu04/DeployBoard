import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("WebSocket URLs", () => {
  it.each([
    ["https://example.com", "wss://example.com"],
    ["http://localhost:8000", "ws://localhost:8000"],
  ])("uses the API origin %s for both streams", async (apiOrigin, socketOrigin) => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", apiOrigin);
    const { getExecWebSocketUrl, getLogWebSocketUrl } = await import("@/lib/api");

    expect(getExecWebSocketUrl("default", "test-pod")).toBe(
      `${socketOrigin}/ws/exec/default/test-pod`,
    );
    expect(getLogWebSocketUrl("default", "test-pod")).toBe(
      `${socketOrigin}/ws/logs/default/test-pod`,
    );
  });
});
