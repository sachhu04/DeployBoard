"""Read and apply single, namespaced resource manifests through kubectl."""

import subprocess
from typing import Any

import yaml
from fastapi import HTTPException


def parse_resource_yaml(
    content: str, *, kind: str, api_version: str, name: str, namespace: str
) -> dict[str, Any]:
    try:
        resource = yaml.safe_load(content)
    except yaml.YAMLError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid YAML: {exc}") from exc

    if not isinstance(resource, dict):
        raise HTTPException(status_code=400, detail="Enter a single Kubernetes resource")
    if resource.get("kind") != kind or resource.get("apiVersion") != api_version:
        raise HTTPException(status_code=400, detail=f"Expected {api_version} {kind} YAML")
    metadata = resource.get("metadata")
    if not isinstance(metadata, dict) or metadata.get("name") != name:
        raise HTTPException(status_code=400, detail=f"{kind} name in YAML does not match URL")
    if metadata.get("namespace", namespace) != namespace:
        raise HTTPException(status_code=400, detail="YAML namespace does not match URL")
    metadata["namespace"] = namespace
    return resource


def _run_kubectl(args: list[str], *, namespace: str, manifest: str | None = None) -> str:
    try:
        process = subprocess.run(
            ["kubectl", f"--namespace={namespace}", "--request-timeout=10s", *args],
            input=manifest,
            capture_output=True,
            text=True,
            timeout=15,
        )
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(status_code=504, detail="kubectl timed out") from exc
    except OSError as exc:
        raise HTTPException(status_code=503, detail="kubectl could not be started") from exc

    if process.returncode:
        stderr = process.stderr.strip()
        if "(NotFound)" in stderr:
            status = 404
        elif "(Forbidden)" in stderr:
            status = 403
        elif "(Conflict)" in stderr:
            status = 409
        elif "(Invalid)" in stderr or "(BadRequest)" in stderr:
            status = 422
        else:
            status = 502
        raise HTTPException(status_code=status, detail=stderr or "kubectl could not complete the request")
    return process.stdout


def read_resource_yaml(kind: str, name: str, namespace: str) -> str:
    return _run_kubectl(["get", kind.lower(), "-o", "yaml", "--", name], namespace=namespace)


def apply_resource_yaml(resource: dict[str, Any], namespace: str) -> str:
    # Send the parsed manifest so kubectl sees the same identity we validated.
    return _run_kubectl(["apply", "-f", "-"], namespace=namespace, manifest=yaml.safe_dump(resource)).strip()
