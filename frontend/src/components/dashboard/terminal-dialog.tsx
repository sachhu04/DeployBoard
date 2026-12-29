"use client";

import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getExecWebSocketUrl } from "@/lib/api";
import type { Pod } from "@/lib/types";

interface TerminalDialogProps {
  pod: Pod | null;
  onClose: () => void;
}

export function TerminalDialog({ pod, onClose }: TerminalDialogProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const [isConnected, setIsConnected] = useState(false);
  
  useEffect(() => {
    if (!pod || !terminalRef.current) return;

    // Initialize xterm.js
    const term = new Terminal({
      cursorBlink: true,
      theme: {
        background: "#09090b", // match bg-card
        foreground: "#fafafa",
        cursor: "#06b6d4", // yellow-500
        selectionBackground: "rgba(16, 185, 129, 0.3)",
        black: "#000000",
        red: "#ef4444",
        green: "#06b6d4",
        yellow: "#eab308",
        blue: "#3b82f6",
        magenta: "#d946ef",
        cyan: "#06b6d4",
        white: "#fafafa",
      },
      fontFamily: "JetBrains Mono, monospace",
      fontSize: 13,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    
    // Mount terminal after a short delay to let Dialog CSS animation finish
    const timer = setTimeout(() => {
      if (terminalRef.current) {
        try {
          term.open(terminalRef.current);
          fitAddon.fit();
        } catch (e) {
          console.warn("xterm mount/fit error", e);
        }
      }
    }, 100);

    // Connect WebSocket
    const wsUrl = getExecWebSocketUrl(pod.namespace, pod.name);
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setIsConnected(true);
    };

    ws.onmessage = (event) => {
      term.write(event.data);
    };

    ws.onclose = () => {
      setIsConnected(false);
      term.write("\r\n\x1b[1;31m[Disconnected]\x1b[0m\r\n");
    };

    // Forward keystrokes to WebSocket
    term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
        
        // Local echo for simple mock mode typing
        if (data === '\r') {
           // enter key is handled by backend in mock
        } else if (data === '\x7f') {
          // simple backspace for visual feedback
          term.write('\b \b');
        } else {
          term.write(data);
        }
      }
    });

    // Handle resize
    const handleResize = () => fitAddon.fit();
    window.addEventListener("resize", handleResize);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
      ws.close();
      term.dispose();
    };
  }, [pod]);

  if (!pod) return null;

  return (
    <Dialog open={!!pod} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[75dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <DialogHeader className="shrink-0 gap-2 border-b px-4 py-3 pr-12">
          <DialogTitle>Pod terminal</DialogTitle>
          <DialogDescription className="break-all font-mono text-xs">
            {pod.namespace}/{pod.name}
          </DialogDescription>
          <p role="status" className="text-xs text-muted-foreground">
            {isConnected ? "Connected" : "Disconnected"}
          </p>
        </DialogHeader>
        <div className="min-h-0 flex-1 bg-[#09090b] p-3">
          <div ref={terminalRef} className="h-full w-full" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
