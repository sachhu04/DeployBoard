/* ─── API client abstraction ─── */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new ApiError(res.status, body);
  }

  return res.json();
}

/* ─── Deployments ─── */

import type {
  ActionResponse,
  ClusterEvent,
  Deployment,
  HealthCheck,
  Namespace,
  Pod,
  Service,
  ConfigMap,
  Secret,
  ClusterMetrics,
} from "./types";

export const api = {
  health: () => request<HealthCheck>("/api/health"),

  /* Deployments */
  listDeployments: (namespace?: string) => {
    const params = namespace ? `?namespace=${namespace}` : "";
    return request<Deployment[]>(`/api/deployments${params}`);
  },
  scaleDeployment: (name: string, replicas: number, namespace = "default") =>
    request<ActionResponse>(
      `/api/deployments/${name}/scale?namespace=${namespace}`,
      { method: "POST", body: JSON.stringify({ replicas }) },
    ),
  deleteDeployment: (name: string, namespace = "default") =>
    request<ActionResponse>(`/api/deployments/${name}?namespace=${namespace}`, {
      method: "DELETE",
    }),
  restartDeployment: (name: string, namespace = "default") =>
    request<ActionResponse>(
      `/api/deployments/${name}/restart?namespace=${namespace}`,
      { method: "POST" },
    ),
  rollbackDeployment: (name: string, namespace = "default") =>
    request<ActionResponse>(
      `/api/deployments/${name}/rollback?namespace=${namespace}`,
      { method: "POST" },
    ),
  getDeploymentYaml: (name: string, namespace = "default") =>
    request<{ yaml: string }>(
      `/api/deployments/${name}/yaml?namespace=${namespace}`,
    ),
  applyDeploymentYaml: (name: string, yamlContent: string, namespace = "default") =>
    request<ActionResponse>(
      `/api/deployments/${name}/yaml?namespace=${namespace}`,
      { method: "PUT", body: JSON.stringify({ yaml_content: yamlContent }) },
    ),

  /* Pods */
  listPods: (namespace?: string) => {
    const params = namespace ? `?namespace=${namespace}` : "";
    return request<Pod[]>(`/api/pods${params}`);
  },
  deletePod: (name: string, namespace = "default") =>
    request<ActionResponse>(
      `/api/pods/${name}?namespace=${namespace}`,
      { method: "DELETE" },
    ),
  getPodYaml: (name: string, namespace = "default") =>
    request<{ yaml: string }>(
      `/api/pods/${name}/yaml?namespace=${namespace}`,
    ),
  applyPodYaml: (name: string, yamlContent: string, namespace = "default") =>
    request<ActionResponse>(
      `/api/pods/${name}/yaml?namespace=${namespace}`,
      { method: "PUT", body: JSON.stringify({ yaml_content: yamlContent }) },
    ),

  /* Services */
  listServices: (namespace?: string) => {
    const params = namespace ? `?namespace=${namespace}` : "";
    return request<Service[]>(`/api/services${params}`);
  },
  getServiceYaml: (name: string, namespace = "default") =>
    request<{ yaml: string }>(
      `/api/services/${name}/yaml?namespace=${namespace}`,
    ),
  applyServiceYaml: (name: string, yamlContent: string, namespace = "default") =>
    request<ActionResponse>(
      `/api/services/${name}/yaml?namespace=${namespace}`,
      { method: "PUT", body: JSON.stringify({ yaml_content: yamlContent }) },
    ),

  /* Namespaces */
  listNamespaces: () => request<Namespace[]>("/api/namespaces"),

  /* Events */
  listEvents: (namespace?: string) => {
    const params = namespace ? `?namespace=${namespace}` : "";
    return request<ClusterEvent[]>(`/api/events${params}`);
  },

  /* ConfigMaps */
  listConfigMaps: (namespace?: string) => {
    const params = namespace ? `?namespace=${namespace}` : "";
    return request<ConfigMap[]>(`/api/configmaps${params}`);
  },

  /* Secrets */
  listSecrets: (namespace?: string) => {
    const params = namespace ? `?namespace=${namespace}` : "";
    return request<Secret[]>(`/api/secrets${params}`);
  },

  /* Metrics */
  getClusterMetrics: () => request<ClusterMetrics>("/api/metrics/cluster"),
} as const;

/* ─── WebSocket helpers ─── */

export function getLogWebSocketUrl(namespace: string, podName: string) {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  
  // If API_BASE is absolute (e.g. http://localhost:8000), parse it
  if (API_BASE.startsWith("http")) {
    const url = new URL(API_BASE);
    const wsProtocol = url.protocol === "https:" ? "wss:" : "ws:";
    return `${wsProtocol}//${url.host}/ws/logs/${namespace}/${podName}`;
  }
  
  // Fallback to relative
  return `${protocol}//${window.location.host}/ws/logs/${namespace}/${podName}`;
}

export function getExecWebSocketUrl(namespace: string, podName: string) {
  // If API_BASE is absolute (e.g. http://localhost:8000), parse it
  if (API_BASE.startsWith("http")) {
    const url = new URL(API_BASE);
    const wsProtocol = url.protocol === "https:" ? "wss:" : "ws:";
    return `${wsProtocol}//${url.host}/ws/exec/${namespace}/${podName}`;
  }
  
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/exec/${namespace}/${podName}`;
}
