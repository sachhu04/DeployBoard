"use client";

import { Copy, Check } from "lucide-react";
import { useState } from "react";

interface KubectlHintProps {
  title?: string;
  command: string;
  explanation: string;
}

export function KubectlHint({ title = "kubectl equivalent", command, explanation }: KubectlHintProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <details className="rounded-md border bg-card p-3">
      <summary className="cursor-pointer text-sm font-medium">{title}</summary>
      <div className="mt-3 flex items-center gap-3 rounded-md border bg-background px-3 py-2">
        <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-xs">{command}</code>
        <button
          type="button"
          onClick={handleCopy}
          className="shrink-0 rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={copied ? "Command copied" : "Copy kubectl command"}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-yellow" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {explanation}
      </p>
    </details>
  );
}
