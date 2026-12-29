import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useLogStream } from "@/lib/hooks/use-log-stream";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("clears old logs and closes the previous socket when the selected pod changes", () => {
  vi.useFakeTimers();
  const sockets: FakeSocket[] = [];

  class FakeSocket {
    close = vi.fn();
    onopen: (() => void) | null = null;
    onmessage: ((event: MessageEvent<string>) => void) | null = null;

    constructor() {
      sockets.push(this);
    }
  }

  vi.stubGlobal("WebSocket", FakeSocket);
  const { result, rerender } = renderHook(
    (podName) => useLogStream({ namespace: "default", podName }),
    { initialProps: "first-pod" },
  );

  act(() => {
    sockets[0].onopen?.();
    sockets[0].onmessage?.(new MessageEvent("message", { data: "first log" }));
    vi.advanceTimersByTime(200);
  });
  expect(result.current.isConnected).toBe(true);
  expect(result.current.logs).toEqual(["first log"]);

  rerender("second-pod");
  expect(sockets[0].close).toHaveBeenCalledOnce();
  expect(sockets[0].onmessage).toBeNull();
  expect(result.current.isConnected).toBe(false);
  expect(result.current.logs).toEqual([]);

  act(() => {
    sockets[1].onopen?.();
    sockets[1].onmessage?.(new MessageEvent("message", { data: "second log" }));
    vi.advanceTimersByTime(200);
  });
  expect(result.current.isConnected).toBe(true);
  expect(result.current.logs).toEqual(["second log"]);
});
