from subprocess import CompletedProcess, TimeoutExpired
from unittest.mock import patch

import pytest
import yaml

RESOURCES = [("pods", "Pod", "v1"), ("services", "Service", "v1"), ("deployments", "Deployment", "apps/v1")]


def url(path):
    return f"/api/{path}/web/yaml?namespace=target"


@pytest.mark.parametrize(("path", "kind", "version"), RESOURCES)
def test_yaml_get_preserves_text_and_namespace(client, mock_kube_client, path, kind, version):
    manifest = f"apiVersion: {version}\nkind: {kind}\n"
    with patch("app.k8s.resource_yaml.subprocess.run", return_value=CompletedProcess([], 0, manifest, "")) as run:
        response = client.get(url(path))

    assert response.json() == {"yaml": manifest}
    assert run.call_args.args[0] == ["kubectl", "--namespace=target", "--request-timeout=10s", "get", kind.lower(), "-o", "yaml", "--", "web"]
    assert run.call_args.kwargs["text"] is True


@pytest.mark.parametrize(("path", "kind", "version"), RESOURCES)
def test_yaml_apply_normalizes_namespace_and_preserves_output(client, mock_kube_client, path, kind, version):
    manifest = f"apiVersion: {version}\nkind: {kind}\nmetadata:\n  name: web\n"
    with patch("app.k8s.resource_yaml.subprocess.run", return_value=CompletedProcess([], 0, "resource configured\n", "")) as run:
        response = client.put(url(path), json={"yaml_content": manifest})

    assert response.status_code == 200
    assert response.json()["message"] == "Applied YAML configuration for web\nresource configured"
    assert run.call_args.args[0] == ["kubectl", "--namespace=target", "--request-timeout=10s", "apply", "-f", "-"]
    assert yaml.safe_load(run.call_args.kwargs["input"])["metadata"] == {"name": "web", "namespace": "target"}


@pytest.mark.parametrize(("path", "kind", "version"), RESOURCES)
@pytest.mark.parametrize("is_mock", [False, True])
def test_yaml_apply_rejects_wrong_resource_identity(client, mock_kube_client, path, kind, version, is_mock):
    mock_kube_client.is_mock = is_mock
    manifest = f"apiVersion: {version}\nkind: {kind}\nmetadata:\n  name: web\n  namespace: target\n"
    invalid = [
        "invalid: yaml: :",
        "[]",
        manifest.replace(f"kind: {kind}", "kind: Secret"),
        manifest.replace(f"apiVersion: {version}", "apiVersion: invalid/v1"),
        manifest.replace("name: web", "name: a-different-resource"),
        manifest.replace("namespace: target", "namespace: other"),
        manifest + "---\n" + manifest,
    ]
    with patch("app.k8s.resource_yaml.subprocess.run") as run:
        for value in invalid:
            response = client.put(url(path), json={"yaml_content": value})
            assert response.status_code == 400
    run.assert_not_called()


def test_yaml_get_reports_timeout(client, mock_kube_client):
    with patch("app.k8s.resource_yaml.subprocess.run", side_effect=TimeoutExpired("kubectl", 15)):
        response = client.get(url("pods"))

    assert response.status_code == 504


def test_demo_pod_yaml_is_stable_across_refreshes(client, mock_kube_client):
    mock_kube_client.is_mock = True
    pod = client.get("/api/pods").json()[0]
    path = f"/api/pods/{pod['name']}/yaml?namespace={pod['namespace']}"

    first = client.get(path).json()

    assert client.get(path).json() == first
    assert yaml.safe_load(first["yaml"])["metadata"]["name"] == pod["name"]


def test_service_listing_accepts_named_target_port(client, mock_kube_client):
    from kubernetes.client import V1ObjectMeta, V1Service, V1ServicePort, V1ServiceSpec

    service = V1Service(
        metadata=V1ObjectMeta(name="web", namespace="target"),
        spec=V1ServiceSpec(ports=[V1ServicePort(port=80, target_port="http")]),
    )
    mock_kube_client.core_v1.list_namespaced_service.return_value.items = [service]

    response = client.get("/api/services?namespace=target")

    assert response.status_code == 200
    assert response.json()[0]["target_port"] == "http"
