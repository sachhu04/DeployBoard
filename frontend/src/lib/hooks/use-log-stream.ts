"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getLogWebSocketUrl } from "@/lib/api";

interface UseLogStreamOptions {
  namespace: string;
  podName: string;
}

interface UseLogStreamReturn {
  logs: string[];
  isConnected: boolean;
  isPaused: boolean;
  pause: () => void;
  resume: () => void;
  clear: () => void;
}

export function useLogStream({
  namespace,
  podName,
}: UseLogStreamOptions): UseLogStreamReturn {
  const streamId = `${namespace}/${podName}`;
  const [previousStreamId, setPreviousStreamId] = useState(streamId);
  const [logs, setLogs] = useState<string[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const bufferRef = useRef<string[]>([]);

  if (streamId !== previousStreamId) {
    setPreviousStreamId(streamId);
    setLogs([]);
    setIsConnected(false);
  }

  useEffect(() => {
    if (!namespace || !podName || isPaused) return;

    const ws = new WebSocket(getLogWebSocketUrl(namespace, podName));

    function flush() {
      if (bufferRef.current.length === 0) return;
      const batch = bufferRef.current;
      bufferRef.current = [];
      setLogs((previous) => [...previous, ...batch].slice(-1000));
    }

    ws.onopen = () => setIsConnected(true);

    ws.onmessage = (event: MessageEvent) => {
      bufferRef.current.push(event.data as string);
      if (bufferRef.current.length >= 5) flush();
    };

    ws.onclose = () => setIsConnected(false);
    ws.onerror = () => setIsConnected(false);

    const flushInterval = setInterval(flush, 200);

    return () => {
      clearInterval(flushInterval);
      bufferRef.current = [];
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      ws.close();
    };
  }, [namespace, podName, isPaused]);

  const pause = useCallback(() => {
    setIsPaused(true);
    setIsConnected(false);
  }, []);

  const resume = useCallback(() => {
    if (!isPaused) return;
    // The backend sends a fresh tail when a socket connects.
    setLogs([]);
    setIsPaused(false);
  }, [isPaused]);

  const clear = useCallback(() => {
    setLogs([]);
    bufferRef.current = [];
  }, []);

  return { logs, isConnected, isPaused, pause, resume, clear };
}
