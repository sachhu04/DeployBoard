"""Services router."""

from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.k8s.client import get_kube_client
from app.k8s import mock_data
from app.k8s.resource_yaml import apply_resource_yaml, parse_resource_yaml, read_resource_yaml
from app.models.schemas import ServiceResponse, ActionResponse, ApplyYamlRequest

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/services", tags=["services"])


@router.get("", response_model=list[ServiceResponse])
def list_services(namespace: Optional[str] = Query(None)):
    kube = get_kube_client()

    if kube.is_mock:
        return mock_data.mock_services(namespace)

    try:
        if namespace and namespace != "all":
            svcs = kube.core_v1.list_namespaced_service(namespace)
        else:
            svcs = kube.core_v1.list_service_for_all_namespaces()

        results = []
        for s in svcs.items:
            port = s.spec.ports[0] if s.spec.ports else None
            results.append(ServiceResponse(
                name=s.metadata.name,
                namespace=s.metadata.namespace,
                type=s.spec.type or "ClusterIP",
                cluster_ip=s.spec.cluster_ip or "None",
                port=port.port if port else 0,
                target_port=port.target_port if port and port.target_port is not None else 0,
                age=str(s.metadata.creation_timestamp),
            ))
        return results
    except Exception as e:
        logger.error("Failed to list services: %s", e)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{name}/yaml")
def get_service_yaml(name: str, namespace: str = Query("default")):
    if get_kube_client().is_mock:
        return {"yaml": mock_data.mock_service_yaml(name, namespace)}
    return {"yaml": read_resource_yaml("Service", name, namespace)}


@router.put("/{name}/yaml", response_model=ActionResponse)
def apply_service_yaml(name: str, body: ApplyYamlRequest, namespace: str = Query("default")):
    resource = parse_resource_yaml(
        body.yaml_content, kind="Service", api_version="v1", name=name, namespace=namespace
    )
    if get_kube_client().is_mock:
        message = f"Validated {name} YAML in demo mode"
    else:
        output = apply_resource_yaml(resource, namespace)
        message = "\n".join(filter(None, (f"Applied YAML configuration for {name}", output)))

    return ActionResponse(
        success=True,
        message=message,
        kubectl_command=f"kubectl apply -n {namespace} -f service.yaml",
        explanation=(
            f"Applies the provided YAML configuration to the service '{name}'."
        ),
    )
