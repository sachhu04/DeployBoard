"use client";

import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, request } from "@/lib/api";

export function DeployDialog() {
  const { data: health, isError: healthError } = useQuery({ queryKey: ["health"], queryFn: api.health });
  const isDemo = health?.mode === "mock";
  const [open, setOpen] = useState(false);
  const [repoUrl, setRepoUrl] = useState("");
  const [appName, setAppName] = useState("");
  const [status, setStatus] = useState<"idle" | "pending" | "cloning" | "building" | "loading" | "deploying" | "completed" | "failed">("idle");
  const [logs, setLogs] = useState<string[]>([]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (["pending", "cloning", "building", "loading", "deploying"].includes(status)) {
      interval = setInterval(async () => {
        try {
          interface StatusResponse {
            status: "idle" | "pending" | "cloning" | "building" | "loading" | "deploying" | "completed" | "failed";
            logs?: string[];
          }
          const res = await request<StatusResponse>(`/api/ci/status/${appName}`);
          setStatus(res.status);
          setLogs(res.logs || []);
        } catch (err) {
          console.error(err);
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [status, appName]);

  const handleDeploy = async () => {
    if (!repoUrl || !appName) return;
    setStatus("pending");
    setLogs([]);
    try {
      await request("/api/ci/deploy", {
        method: "POST",
        body: JSON.stringify({ app_name: appName, repo_url: repoUrl })
      });
    } catch {
      setStatus("failed");
      setLogs(["Failed to trigger deployment pipeline"]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        {isDemo ? "Simulate deploy" : "Deploy from GitHub"}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{isDemo ? "Simulate a deployment" : "Deploy from GitHub"}</DialogTitle>
          <DialogDescription>
            {healthError
              ? "The API is unavailable."
              : isDemo
                ? "The demo generates sample build output and workloads."
                : "Use a trusted repository with a Dockerfile for your local cluster."}
          </DialogDescription>
        </DialogHeader>

        {status === "idle" ? (
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <label htmlFor="appName" className="text-sm font-medium">Application name</label>
              <Input
                id="appName"
                placeholder="my-app"
                value={appName}
                onChange={(e) => setAppName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
              />
            </div>
            <div className="grid gap-2">
              <label htmlFor="repoUrl" className="text-sm font-medium">GitHub repository URL</label>
              <Input
                id="repoUrl"
                placeholder="https://github.com/user/repo"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
              />
            </div>
            <Button onClick={handleDeploy} disabled={!health || healthError || !appName || !repoUrl}>
              {isDemo ? "Start simulation" : "Start deployment"}
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 py-4">
            <p role="status" className="text-sm font-medium capitalize">
              {status === "completed"
                ? isDemo ? "Simulation complete" : "Resources submitted. Check the rollout in Deployments."
                : status}
            </p>
            <div className="h-48 overflow-auto rounded-md border bg-background p-3 font-mono text-xs">
              {logs.length === 0 ? "Waiting for output…" : logs.map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </div>

            {(status === "completed" || status === "failed") && (
              <Button onClick={() => setOpen(false)} variant="outline">
                Close
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
