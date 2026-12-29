"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export function usePods(namespace?: string) {
  return useQuery({
    queryKey: ["pods", namespace],
    queryFn: () => api.listPods(namespace),
  });
}

export function useDeletePod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ name, namespace }: { name: string; namespace: string }) =>
      api.deletePod(name, namespace),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pods"] });
      queryClient.invalidateQueries({ queryKey: ["deployments"] });
    },
  });
}

export function usePodYaml(name: string, namespace = "default") {
  return useQuery({
    queryKey: ["pod-yaml", namespace, name],
    queryFn: () => api.getPodYaml(name, namespace),
    enabled: !!name,
  });
}

export function useApplyPodYaml() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      name,
      yamlContent,
      namespace = "default",
    }: {
      name: string;
      yamlContent: string;
      namespace?: string;
    }) => api.applyPodYaml(name, yamlContent, namespace),
    onSuccess: (_, variables) => Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["pod-yaml", variables.namespace, variables.name],
      }),
      queryClient.invalidateQueries({ queryKey: ["pods"] }),
    ]),
  });
}
