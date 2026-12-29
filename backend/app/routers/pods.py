"""Pods router — list and detail."""

from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.k8s.client import get_kube_client
from app.k8s import mock_data
from app.k8s.resource_yaml import apply_resource_yaml, parse_resource_yaml, read_resource_yaml
import random
from datetime import datetime, timezone
from app.models.schemas import PodResponse, ActionResponse, ApplyYamlRequest

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/pods", tags=["pods"])


@router.get("", response_model=list[PodResponse])
def list_pods(namespace: Optional[str] = Query(None)):
    kube = get_kube_client()

    if kube.is_mock:
        return mock_data.mock_pods(namespace)

    try:
        if namespace and namespace != "all":
            pods = kube.core_v1.list_namespaced_pod(namespace)
        else:
            pods = kube.core_v1.list_pod_for_all_namespaces()

        results = []
        for p in pods.items:
            status_obj = getattr(p, "status", None)
            spec_obj = getattr(p, "spec", None)

            status = status_obj.phase if status_obj and status_obj.phase else "Unknown"
            restarts = 0
            if status_obj and status_obj.container_statuses:
                restarts = sum(cs.restart_count for cs in status_obj.container_statuses)
                for cs in status_obj.container_statuses:
                    state = cs.state
                    if not state:
                        continue
                    if state.waiting and state.waiting.reason:
                        status = state.waiting.reason
                        break
                    if state.terminated and state.terminated.exit_code != 0:
                        status = state.terminated.reason or "Error"

            if p.metadata and p.metadata.deletion_timestamp:
                status = "Terminating"

            node_name = spec_obj.node_name if spec_obj and spec_obj.node_name else "Pending"
            pod_ip = status_obj.pod_ip if status_obj and status_obj.pod_ip else "N/A"

            results.append(PodResponse(
                name=p.metadata.name,
                namespace=p.metadata.namespace,
                status=status,
                restarts=restarts,
                node=node_name,
                age=str(p.metadata.creation_timestamp),
                created_at=p.metadata.creation_timestamp.isoformat() if p.metadata.creation_timestamp else "",
                ip=pod_ip,
            ))
        return results
    except Exception as e:
        logger.error("Failed to list pods: %s", e)
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/{name}", response_model=ActionResponse)
def delete_pod(name: str, namespace: str = Query("default")):
    kube = get_kube_client()

    if kube.is_mock:
        mock_data._init_mock_state()
        
        # Find the pod
        target_pod = next((p for p in mock_data._MOCK_STATE["pods"] if p["name"] == name and p["namespace"] == namespace), None)
        if target_pod:
            # Remove it
            mock_data._MOCK_STATE["pods"].remove(target_pod)
            
            # Recreate it (since it's managed by a deployment)
            deployment_name = target_pod.get("deployment")
            if deployment_name:
                suffix = f"{''.join(random.choices('abcdef0123456789', k=5))}-{''.join(random.choices('abcdef0123456789', k=5))}"
                now_iso = datetime.now(timezone.utc).isoformat()
                
                mock_data._MOCK_STATE["pods"].append({
                    "name": f"{deployment_name}-{suffix}",
                    "namespace": namespace,
                    "status": "Running",
                    "restarts": 0,
                    "node": target_pod.get("node", "kind-worker"),
                    "age": "1s",
                    "created_at": now_iso,
                    "ip": f"10.244.{random.randint(0, 3)}.{random.randint(2, 254)}",
                    "deployment": deployment_name,
                })
        
        return ActionResponse(
            success=True,
            message=f"Deleted pod {name} (mock)",
            kubectl_command=f"kubectl delete pod {name} -n {namespace}",
            explanation=f"Deletes the pod '{name}'. A new pod will be created by the ReplicaSet."
        )

    try:
        kube.core_v1.delete_namespaced_pod(name=name, namespace=namespace)
        return ActionResponse(
            success=True,
            message=f"Pod {name} has been deleted and will be recreated if managed by a deployment.",
            kubectl_command=f"kubectl delete pod {name} -n {namespace}",
            explanation=f"Deletes the pod '{name}'. If it is part of a deployment, Kubernetes will automatically create a replacement."
        )
    except Exception as e:
        logger.error("Failed to delete pod %s: %s", name, e)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{name}/yaml")
def get_pod_yaml(name: str, namespace: str = Query("default")):
    if get_kube_client().is_mock:
        return {"yaml": mock_data.mock_pod_yaml(name, namespace)}
    return {"yaml": read_resource_yaml("Pod", name, namespace)}


@router.put("/{name}/yaml", response_model=ActionResponse)
def apply_pod_yaml(name: str, body: ApplyYamlRequest, namespace: str = Query("default")):
    resource = parse_resource_yaml(
        body.yaml_content, kind="Pod", api_version="v1", name=name, namespace=namespace
    )
    if get_kube_client().is_mock:
        message = f"Validated {name} YAML in demo mode"
    else:
        output = apply_resource_yaml(resource, namespace)
        message = "\n".join(filter(None, (f"Applied YAML configuration for {name}", output)))

    return ActionResponse(
        success=True,
        message=message,
        kubectl_command=f"kubectl apply -n {namespace} -f pod.yaml",
        explanation=(
            f"Applies the provided YAML configuration to the pod '{name}'."
        " Kubernetes rejects changes to immutable pod fields."
        ),
    )
