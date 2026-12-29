"use client";

import { useState } from "react";
import Editor from "@monaco-editor/react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { KubectlHint } from "./kubectl-hint";
import { useDeploymentYaml, useApplyDeploymentYaml } from "@/lib/hooks/use-deployments";
import { usePodYaml, useApplyPodYaml } from "@/lib/hooks/use-pods";
import { useServiceYaml, useApplyServiceYaml } from "@/lib/hooks/use-services";
import { Skeleton } from "@/components/ui/skeleton";
import { Save, AlertCircle } from "lucide-react";
import type { Deployment, Pod, Service } from "@/lib/types";

export type YamlResource =
  | { type: "deployments"; data: Deployment }
  | { type: "pods"; data: Pod }
  | { type: "services"; data: Service };

interface YamlDialogProps {
  resource: YamlResource | null;
  onClose: () => void;
}

export function YamlDialog({ resource, onClose }: YamlDialogProps) {
  if (!resource) return null;

  const { type, data: { namespace, name } } = resource;
  return <ResourceYamlDialog key={`${type}:${namespace}:${name}`} resource={resource} onClose={onClose} />;
}

function ResourceYamlDialog({ resource, onClose }: { resource: YamlResource; onClose: () => void }) {
  // Always call all hooks, but only enable the one that matches
  const deploymentYaml = useDeploymentYaml(
    resource?.type === "deployments" ? resource.data.name : "",
    resource?.type === "deployments" ? resource.data.namespace : ""
  );
  const podYaml = usePodYaml(
    resource?.type === "pods" ? resource.data.name : "",
    resource?.type === "pods" ? resource.data.namespace : ""
  );
  const serviceYaml = useServiceYaml(
    resource?.type === "services" ? resource.data.name : "",
    resource?.type === "services" ? resource.data.namespace : ""
  );

  const applyDeploymentYaml = useApplyDeploymentYaml();
  const applyPodYaml = useApplyPodYaml();
  const applyServiceYaml = useApplyServiceYaml();

  const query = resource.type === "deployments" ? deploymentYaml
              : resource.type === "pods" ? podYaml
              : serviceYaml;
  const applyYaml = resource.type === "deployments" ? applyDeploymentYaml
                  : resource.type === "pods" ? applyPodYaml
                  : applyServiceYaml;
  const [draft, setDraft] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const content = draft ?? query.data?.yaml ?? "";
  const isEdited = draft !== null && draft !== query.data?.yaml;

  const handleSave = () => {
    setFeedback(null);
    applyYaml.mutate(
      { name: resource.data.name, yamlContent: content, namespace: resource.data.namespace },
      {
        onSuccess: (res) => {
          setFeedback({ message: res.message, error: false });
          setDraft(null);
        },
        onError: (err: Error) => {
          setFeedback({ message: err.message, error: true });
        }
      }
    );
  };

  return (
    <Dialog open={!!resource} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[800px] max-h-[90vh] flex flex-col bg-card border-white/[0.08] overflow-hidden">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle className="break-all text-base font-mono">{resource.data.name}.yaml</DialogTitle>
          <DialogDescription>
            {resource.type === "pods"
              ? "Most Pod fields are immutable. Edit its owning workload to change settings managed by the controller."
              : `Namespace: ${resource.data.namespace}`}
          </DialogDescription>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => { setDraft(null); setFeedback(null); }}
              disabled={!isEdited || applyYaml.isPending}
            >
              Discard
            </Button>
            <Button
              size="sm"
              className="bg-yellow text-yellow-foreground hover:bg-yellow/90"
              onClick={handleSave}
              disabled={!isEdited || applyYaml.isPending || query.isError}
            >
              <Save className="h-4 w-4 mr-2" />
              {applyYaml.isPending ? "Applying..." : "Apply"}
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-hidden flex flex-col gap-4">
          <KubectlHint
            command={`kubectl apply -n ${resource.data.namespace} -f ${resource.data.name}.yaml`}
            explanation="Applies the configuration changes to the cluster."
          />
          
          {feedback && (
            <p role={feedback.error ? "alert" : "status"} className="whitespace-pre-line break-words text-sm">
              {feedback.message}
            </p>
          )}
          {isEdited && !feedback && (
            <div className="flex items-center gap-2 px-3 py-2 text-sm bg-yellow-500/10 text-yellow-500 rounded-md shrink-0">
              <AlertCircle className="h-4 w-4" />
              <span>You have unsaved changes. Apply to update the cluster.</span>
            </div>
          )}

          <div className="h-[500px] w-full relative rounded-md overflow-hidden border border-white/[0.08]">
            {query.isLoading ? (
              <Skeleton className="absolute inset-0" />
            ) : query.isError ? (
              <div role="alert" className="flex flex-wrap items-center gap-2 p-4 text-sm">
                Couldn&apos;t load the resource YAML.
                <Button variant="outline" size="sm" onClick={() => void query.refetch()}>Retry</Button>
              </div>
            ) : (
              <Editor
                height="500px"
                language="yaml"
                theme="vs-dark"
                value={content}
                onChange={(value) => {
                  if (value !== undefined) setDraft(value);
                  setFeedback(null);
                }}
                options={{
                  readOnly: applyYaml.isPending,
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: "JetBrains Mono, monospace",
                  scrollBeyondLastLine: false,
                  lineNumbers: "on",
                  wordWrap: "on",
                  padding: { top: 16, bottom: 16 },
                }}
              />
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
