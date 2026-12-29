"use client";

import { useState } from "react";
import { Header } from "@/components/dashboard/header";
import { DeploymentTable } from "@/components/dashboard/deployment-table";
import { KubectlHint } from "@/components/dashboard/kubectl-hint";
import { MetricsOverview } from "@/components/dashboard/metrics-chart";
import { useDeployments } from "@/lib/hooks/use-deployments";
import { useNamespaceContext } from "@/components/dashboard/namespace-context";
import { DeployDialog } from "@/components/dashboard/deploy-dialog";

export default function DeploymentsPage() {
  const { namespace } = useNamespaceContext();
  const { data: deployments, isError, isLoading, refetch } = useDeployments(namespace);
  const [showMetrics, setShowMetrics] = useState(false);

  return (
    <div className="flex flex-col min-h-full">
      <Header
        title="Deployments"
        action={<DeployDialog />}
      />
      <div className="min-w-0 flex-1 space-y-5 px-4 py-5 sm:px-6">
        {isError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-3 text-sm">
            <span>Couldn&apos;t load deployments.</span>
            <button type="button" className="font-medium underline underline-offset-4" onClick={() => void refetch()}>
              Retry
            </button>
          </div>
        )}
        {(!isError || deployments) && (
          <DeploymentTable deployments={deployments} isLoading={isLoading} />
        )}
        <details className="rounded-md border bg-card p-4" onToggle={(event) => setShowMetrics(event.currentTarget.open)}>
          <summary className="cursor-pointer text-sm font-medium">CPU and memory</summary>
          {showMetrics && <div className="mt-4"><MetricsOverview /></div>}
        </details>
        <KubectlHint
          command={`kubectl get deployments -n ${namespace}`}
          explanation="Lists all deployments in the specified namespace, showing ready replicas, up-to-date status, and age."
        />
      </div>
    </div>
  );
}
