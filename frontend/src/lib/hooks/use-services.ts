"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export function useServices(namespace?: string) {
  return useQuery({
    queryKey: ["services", namespace],
    queryFn: () => api.listServices(namespace),
  });
}

export function useServiceYaml(name: string, namespace = "default") {
  return useQuery({
    queryKey: ["service-yaml", namespace, name],
    queryFn: () => api.getServiceYaml(name, namespace),
    enabled: !!name,
  });
}

export function useApplyServiceYaml() {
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
    }) => api.applyServiceYaml(name, yamlContent, namespace),
    onSuccess: (_, variables) => Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["service-yaml", variables.namespace, variables.name],
      }),
      queryClient.invalidateQueries({ queryKey: ["services"] }),
    ]),
  });
}
