"""Deployments router — list, scale, restart, rollback, YAML."""

from __future__ import annotations

import logging
from copy import deepcopy
from typing import Optional

import yaml
from fastapi import APIRouter, HTTPException, Query
from kubernetes.client import V1Deployment
from kubernetes.client.rest import ApiException

from app.k8s.client import get_kube_client
from app.k8s import mock_data
from app.models.schemas import ActionResponse, ApplyYamlRequest, DeploymentResponse, ScaleRequest
import random
from datetime import datetime, timezone

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/deployments", tags=["deployments"])


def _rollout_status(deployment: V1Deployment, desired: int) -> str:
    if deployment.metadata.deletion_timestamp:
        return "Terminating"

    status = deployment.status
    if not status or (status.observed_generation or 0) < (deployment.metadata.generation or 0):
        return "Progressing"

    if any(
        condition.type == "Progressing" and condition.reason == "ProgressDeadlineExceeded"
        for condition in status.conditions or []
    ):
        return "Failed"

    if desired == 0 and not status.replicas:
        return "Scaled Down"

    if desired == status.updated_replicas == status.replicas == status.available_replicas:
        return "Available"

    return "Progressing"


@router.get("", response_model=list[DeploymentResponse])
def list_deployments(namespace: Optional[str] = Query(None)):
    kube = get_kube_client()

    if kube.is_mock:
        return mock_data.mock_deployments(namespace)

    try:
        if namespace and namespace != "all":
            deps = kube.apps_v1.list_namespaced_deployment(namespace)
        else:
            deps = kube.apps_v1.list_deployment_for_all_namespaces()

        results = []
        for d in deps.items:
            status_obj = getattr(d, "status", None)
            spec_obj = getattr(d, "spec", None)
            
            ready = (status_obj.ready_replicas or 0) if status_obj else 0
            desired = (spec_obj.replicas or 0) if spec_obj else 0
            age_delta = d.metadata.creation_timestamp
            
            containers = spec_obj.template.spec.containers if spec_obj and spec_obj.template and spec_obj.template.spec else []
            image = containers[0].image if containers else "unknown"

            results.append(DeploymentResponse(
                name=d.metadata.name,
                namespace=d.metadata.namespace,
                ready_replicas=ready,
                desired_replicas=desired,
                status=_rollout_status(d, desired),
                image=image,
                age=str(age_delta),
                created_at=age_delta.isoformat() if age_delta else "",
            ))
        return results
    except Exception as e:
        logger.error("Failed to list deployments: %s", e)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{name}/scale", response_model=ActionResponse)
def scale_deployment(
    name: str,
    body: ScaleRequest,
    namespace: str = Query("default"),
):
    kube = get_kube_client()
    kubectl_cmd = f"kubectl scale deployment {name} --replicas={body.replicas} -n {namespace}"
    explanation = (
        f"Scales the deployment '{name}' to {body.replicas} replica(s). "
        f"Kubernetes will create or terminate pods to match the desired count."
    )

    if kube.is_mock:
        mock_data._init_mock_state()
        dep = next((d for d in mock_data._MOCK_STATE["deployments"] if d["name"] == name and d["namespace"] == namespace), None)
        if dep:
            dep["desired_replicas"] = body.replicas
            dep["ready_replicas"] = body.replicas
            dep["status"] = "Available" if body.replicas > 0 else "Scaled Down"
            
            # Sync pods
            pods = [p for p in mock_data._MOCK_STATE["pods"] if p["deployment"] == name and p["namespace"] == namespace]
            current_replicas = len(pods)
            
            if body.replicas > current_replicas:
                # Add pods
                for _ in range(body.replicas - current_replicas):
                    suffix = f"{''.join(random.choices('abcdef0123456789', k=5))}-{''.join(random.choices('abcdef0123456789', k=5))}"
                    now_iso = datetime.now(timezone.utc).isoformat()
                    mock_data._MOCK_STATE["pods"].append({
                        "name": f"{name}-{suffix}",
                        "namespace": namespace,
                        "status": "Running",
                        "restarts": 0,
                        "node": random.choice(["kind-worker", "kind-worker2"]),
                        "age": "1s",
                        "created_at": now_iso,
                        "ip": f"10.244.{random.randint(0, 3)}.{random.randint(2, 254)}",
                        "deployment": name,
                    })
            elif body.replicas < current_replicas:
                # Remove pods
                pods_to_remove = current_replicas - body.replicas
                for pod in pods[:pods_to_remove]:
                    mock_data._MOCK_STATE["pods"].remove(pod)
                    
        return ActionResponse(
            success=True,
            message=f"Scaled {name} to {body.replicas} replicas (mock)",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )

    try:
        kube.apps_v1.patch_namespaced_deployment_scale(
            name, namespace, {"spec": {"replicas": body.replicas}}
        )
        return ActionResponse(
            success=True,
            message=f"Scaled {name} to {body.replicas} replicas",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{name}/restart", response_model=ActionResponse)
def restart_deployment(name: str, namespace: str = Query("default")):
    kube = get_kube_client()
    kubectl_cmd = f"kubectl rollout restart deployment {name} -n {namespace}"
    explanation = (
        f"Triggers a rolling restart of deployment '{name}'. Kubernetes will "
        f"create new pods with a fresh start and gradually terminate old ones."
    )

    if kube.is_mock:
        mock_data._init_mock_state()
        now_iso = datetime.now(timezone.utc).isoformat()
        
        # Remove old pods and create new ones with new hashes
        old_pods = [p for p in mock_data._MOCK_STATE["pods"] if p["deployment"] == name and p["namespace"] == namespace]
        for p in old_pods:
            mock_data._MOCK_STATE["pods"].remove(p)
            
        for p in old_pods:
            suffix = f"{''.join(random.choices('abcdef0123456789', k=5))}-{''.join(random.choices('abcdef0123456789', k=5))}"
            mock_data._MOCK_STATE["pods"].append({
                "name": f"{name}-{suffix}",
                "namespace": namespace,
                "status": "Running",
                "restarts": 0,
                "node": p.get("node", random.choice(["kind-worker", "kind-worker2"])),
                "age": "1s",
                "created_at": now_iso,
                "ip": f"10.244.{random.randint(0, 3)}.{random.randint(2, 254)}",
                "deployment": name,
            })
                
        return ActionResponse(
            success=True,
            message=f"Restarted deployment {name} (mock)",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )

    try:
        now = datetime.now(timezone.utc).isoformat()
        body = {
            "spec": {
                "template": {
                    "metadata": {
                        "annotations": {"kubectl.kubernetes.io/restartedAt": now}
                    }
                }
            }
        }
        kube.apps_v1.patch_namespaced_deployment(name, namespace, body)
        return ActionResponse(
            success=True,
            message=f"Restarted deployment {name}",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/{name}/rollback", response_model=ActionResponse)
def rollback_deployment(name: str, namespace: str = Query("default")):
    kube = get_kube_client()
    kubectl_cmd = f"kubectl rollout undo deployment {name} -n {namespace}"
    explanation = (
        f"Rolls back deployment '{name}' to the previous revision. "
        "Check rollout status to confirm the previous template becomes available."
    )

    if kube.is_mock:
        mock_data._init_mock_state()
        now_iso = datetime.now(timezone.utc).isoformat()
        dep = next((d for d in mock_data._MOCK_STATE["deployments"] if d["name"] == name and d["namespace"] == namespace), None)
        if dep:
            # Downgrade image version if possible to simulate rollback
            img = dep["image"]
            if ":" in img:
                base, tag = img.split(":", 1)
                # Just append '-rollback' or strip it to toggle
                if "-rollback" in tag:
                    dep["image"] = f"{base}:{tag.replace('-rollback', '')}"
                else:
                    dep["image"] = f"{base}:{tag}-rollback"
            else:
                dep["image"] = f"{img}:previous"

        # Replace pods
        old_pods = [p for p in mock_data._MOCK_STATE["pods"] if p["deployment"] == name and p["namespace"] == namespace]
        for p in old_pods:
            mock_data._MOCK_STATE["pods"].remove(p)
            
        for p in old_pods:
            suffix = f"{''.join(random.choices('abcdef0123456789', k=5))}-{''.join(random.choices('abcdef0123456789', k=5))}"
            mock_data._MOCK_STATE["pods"].append({
                "name": f"{name}-{suffix}",
                "namespace": namespace,
                "status": "Running",
                "restarts": 0,
                "node": p.get("node", random.choice(["kind-worker", "kind-worker2"])),
                "age": "1s",
                "created_at": now_iso,
                "ip": f"10.244.{random.randint(0, 3)}.{random.randint(2, 254)}",
                "deployment": name,
            })
                
        return ActionResponse(
            success=True,
            message=f"Rolled back deployment {name} (mock)",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )

    try:
        dep = kube.apps_v1.read_namespaced_deployment(name, namespace)
        selector = dep.spec.selector
        labels = [f"{key}={value}" for key, value in (selector.match_labels or {}).items()]
        for expression in selector.match_expressions or []:
            if expression.operator in {"In", "NotIn"}:
                labels.append(f"{expression.key} {expression.operator.lower()} ({','.join(expression.values)})")
            elif expression.operator == "DoesNotExist":
                labels.append(f"!{expression.key}")
            else:
                labels.append(expression.key)

        rs_list = kube.apps_v1.list_namespaced_replica_set(
            namespace, label_selector=",".join(labels)
        )
        revision_key = "deployment.kubernetes.io/revision"
        revisions = {}
        for rs in rs_list.items:
            if not any(owner.controller and owner.uid == dep.metadata.uid for owner in rs.metadata.owner_references or []):
                continue
            try:
                revision = int((rs.metadata.annotations or {}).get(revision_key, ""))
            except ValueError:
                continue
            if revision > 0:
                revisions[revision] = rs

        try:
            current_revision = int((dep.metadata.annotations or {}).get(revision_key, ""))
        except ValueError:
            current_revision = max(revisions, default=0)
        previous_revision = max((revision for revision in revisions if revision < current_revision), default=None)
        if previous_revision is None:
            raise HTTPException(status_code=400, detail="No previous revision found")

        template = deepcopy(revisions[previous_revision].spec.template)
        if template.metadata and template.metadata.labels:
            template.metadata.labels.pop("pod-template-hash", None)
        dep.spec.template = template
        # Kubernetes uses resourceVersion on replace to reject concurrent edits.
        kube.apps_v1.replace_namespaced_deployment(name, namespace, dep)

        return ActionResponse(
            success=True,
            message=f"Requested rollback of {name} to revision {previous_revision}",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )
    except HTTPException:
        raise
    except ApiException as exc:
        if exc.status == 409:
            raise HTTPException(status_code=409, detail="Deployment changed during rollback. Refresh and retry.") from exc
        raise HTTPException(status_code=exc.status or 500, detail=exc.reason) from exc
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{name}/yaml")
def get_deployment_yaml(name: str, namespace: str = Query("default")):
    kube = get_kube_client()

    if kube.is_mock:
        return {"yaml": mock_data.mock_deployment_yaml(name, namespace)}

    try:
        import subprocess
        process = subprocess.run(
            ["kubectl", "get", "deployment", name, "-n", namespace, "-o", "yaml"],
            capture_output=True,
            text=True
        )
        if process.returncode != 0:
            raise HTTPException(status_code=500, detail=process.stderr)
            
        return {"yaml": process.stdout}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/{name}/yaml", response_model=ActionResponse)
def apply_deployment_yaml(
    name: str,
    body: ApplyYamlRequest,
    namespace: str = Query("default"),
):
    kube = get_kube_client()
    kubectl_cmd = "kubectl apply -f deployment.yaml"
    explanation = (
        f"Applies the provided YAML configuration to the deployment '{name}'. "
        f"Kubernetes will calculate the difference and update the resource."
    )

    if kube.is_mock:
        try:
            dep_dict = yaml.safe_load(body.yaml_content)
        except yaml.YAMLError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid YAML: {exc}")
            
        mock_data._init_mock_state()
        dep = next((d for d in mock_data._MOCK_STATE["deployments"] if d["name"] == name and d["namespace"] == namespace), None)
        if dep:
            spec = dep_dict.get("spec", {})
            if "replicas" in spec:
                dep["desired_replicas"] = spec["replicas"]
                dep["ready_replicas"] = spec["replicas"]
            
            containers = spec.get("template", {}).get("spec", {}).get("containers", [])
            if containers and "image" in containers[0]:
                dep["image"] = containers[0]["image"]
                
        return ActionResponse(
            success=True,
            message=f"Applied YAML configuration for {name} (mock)",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )

    try:
        # Load YAML just to validate it's valid YAML and matches the name
        try:
            dep_dict = yaml.safe_load(body.yaml_content)
        except yaml.YAMLError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid YAML: {exc}")
            
        if dep_dict.get("metadata", {}).get("name") != name:
            raise HTTPException(status_code=400, detail="Deployment name in YAML does not match URL")

        # Use kubectl apply directly for robust 3-way merge patching
        import subprocess
        process = subprocess.run(
            ["kubectl", "apply", "-n", namespace, "-f", "-"],
            input=body.yaml_content.encode("utf-8"),
            capture_output=True
        )
        
        if process.returncode != 0:
            raise HTTPException(status_code=500, detail=process.stderr.decode("utf-8"))

        return ActionResponse(
            success=True,
            message=f"Applied YAML configuration for {name}\\n{process.stdout.decode('utf-8').strip()}",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/{name}", response_model=ActionResponse)
def delete_deployment(name: str, namespace: str = Query("default")):
    kube = get_kube_client()
    kubectl_cmd = f"kubectl delete deployment {name} -n {namespace}"
    explanation = f"Deletes the deployment '{name}' and all its associated pods."

    if kube.is_mock:
        mock_data._init_mock_state()
        mock_data._MOCK_STATE["deployments"] = [d for d in mock_data._MOCK_STATE["deployments"] if not (d["name"] == name and d["namespace"] == namespace)]
        mock_data._MOCK_STATE["pods"] = [p for p in mock_data._MOCK_STATE["pods"] if not (p["deployment"] == name and p["namespace"] == namespace)]
        
        return ActionResponse(
            success=True,
            message=f"Deleted {name} (mock)",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )

    try:
        kube.apps_v1.delete_namespaced_deployment(name, namespace)
        return ActionResponse(
            success=True,
            message=f"Deleted deployment {name}",
            kubectl_command=kubectl_cmd,
            explanation=explanation,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
