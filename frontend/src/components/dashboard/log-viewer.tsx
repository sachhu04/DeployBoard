"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { KubectlHint } from "./kubectl-hint";
import { useLogStream } from "@/lib/hooks/use-log-stream";
import { usePods } from "@/lib/hooks/use-pods";
import { useNamespaceContext } from "./namespace-context";

export function LogViewer() {
  const { namespace } = useNamespaceContext();
  const { data: pods, isError, isLoading } = usePods(namespace);
  const [selectedPod, setSelectedPod] = useState("");
  const activePod = pods?.find((pod) => pod.name === selectedPod)?.name ?? pods?.[0]?.name ?? "";
  const [searchQuery, setSearchQuery] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const outputRef = useRef<HTMLDivElement>(null);

  const { logs, isConnected, isPaused, pause, resume, clear } = useLogStream({
    namespace,
    podName: activePod,
  });

  const filter = searchQuery.trim().toLowerCase();
  const filteredLogs = filter ? logs.filter((line) => line.toLowerCase().includes(filter)) : logs;
  const visibleLineCount = filteredLogs.length;

  useEffect(() => {
    if (autoScroll && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [logs, filter, autoScroll]);

  let emptyMessage = "Waiting for log output…";
  if (isLoading) emptyMessage = "Loading pods…";
  else if (isError && !activePod) emptyMessage = "Couldn’t load pods.";
  else if (!activePod) emptyMessage = "No pods in this namespace.";
  else if (filter && logs.length) emptyMessage = "No log lines match this filter.";
  else if (isPaused) emptyMessage = "Log stream paused.";
  else if (!isConnected) emptyMessage = "Waiting for the log connection…";

  return (
    <div className="min-w-0 space-y-4">
      <section aria-label="Pod log viewer" className="overflow-hidden rounded-lg border bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <Select value={activePod} onValueChange={(value) => value && setSelectedPod(value)} disabled={!pods?.length}>
            <SelectTrigger aria-label="Pod" className="h-9 w-full min-w-0 sm:w-auto sm:max-w-72">
              <SelectValue placeholder="Select a pod" />
            </SelectTrigger>
            <SelectContent>
              {pods?.map((pod) => (
                <SelectItem key={pod.name} value={pod.name}>
                  {pod.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            aria-label="Filter log lines"
            placeholder="Filter log lines"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="h-9 w-full sm:max-w-56"
          />
          <Button variant="outline" size="sm" onClick={isPaused ? resume : pause} disabled={!activePod}>
            {isPaused ? "Resume" : "Pause"}
          </Button>
          <Button variant="ghost" size="sm" onClick={clear} disabled={!logs.length}>
            Clear
          </Button>
          {activePod && (
            <span role="status" className="ml-auto text-xs text-muted-foreground">
              {isPaused ? "Paused" : isConnected ? "Connected" : "Disconnected"}
            </span>
          )}
        </div>

        <div
          ref={outputRef}
          tabIndex={0}
          aria-label="Log output"
          className="h-[52dvh] min-h-64 overflow-auto px-3 py-2 focus-visible:outline focus-visible:outline-ring sm:px-4"
        >
          {visibleLineCount === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>
          ) : (
            filteredLogs.map((line, index) => (
              <div key={index} className="flex gap-3 py-0.5 font-mono text-xs leading-relaxed">
                <span aria-hidden="true" className="min-w-8 shrink-0 select-none text-right text-muted-foreground">
                  {index + 1}
                </span>
                <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{line}</span>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 sm:px-4">
          <span className="text-xs text-muted-foreground">
            {filter ? `${visibleLineCount} of ${logs.length} lines` : `${logs.length} lines`}
          </span>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="accent-yellow"
              checked={autoScroll}
              onChange={(event) => setAutoScroll(event.target.checked)}
            />
            Auto-scroll
          </label>
        </div>
      </section>

      {activePod && (
        <KubectlHint
          command={`kubectl logs -f ${activePod} -n ${namespace}`}
          explanation="Follow new output from the selected pod."
        />
      )}
    </div>
  );
}
