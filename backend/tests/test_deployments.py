from copy import deepcopy

import pytest
from kubernetes.client.rest import ApiException
from kubernetes.client import (
    V1Deployment,
    V1DeploymentCondition,
    V1DeploymentSpec,
    V1DeploymentStatus,
    V1LabelSelector,
    V1LabelSelectorRequirement,
    V1ObjectMeta,
    V1OwnerReference,
    V1ReplicaSet,
    V1ReplicaSetSpec,
    V1PodTemplateSpec,
)


@pytest.mark.parametrize(
    ("reason", "updated_replicas", "expected_status"),
    [
        ("ReplicaSetUpdated", 1, "Progressing"),
        ("ProgressDeadlineExceeded", 1, "Failed"),
        ("NewReplicaSetAvailable", 3, "Available"),
    ],
)
def test_reports_rollout_even_when_old_pods_are_ready(
    client, mock_kube_client, reason, updated_replicas, expected_status
):
    deployment = V1Deployment(
        metadata=V1ObjectMeta(name="frontend", namespace="default", generation=2),
        spec=V1DeploymentSpec(
            replicas=3, selector=V1LabelSelector(), template=V1PodTemplateSpec()
        ),
        status=V1DeploymentStatus(
            observed_generation=2,
            replicas=3,
            ready_replicas=3,
            available_replicas=3,
            updated_replicas=updated_replicas,
            conditions=[V1DeploymentCondition(
                type="Progressing",
                status="False" if reason == "ProgressDeadlineExceeded" else "True",
                reason=reason,
            )],
        ),
    )
    mock_kube_client.apps_v1.list_namespaced_deployment.return_value.items = [deployment]

    response = client.get("/api/deployments?namespace=default")

    assert response.status_code == 200
    assert response.json()[0]["status"] == expected_status


def test_list_deployments_success(client, mock_kube_client):
    mock_kube_client.apps_v1.list_namespaced_deployment.return_value.items = []
    
    response = client.get("/api/deployments?namespace=default")
    assert response.status_code == 200
    assert response.json() == []

def test_list_deployments_error(client, mock_kube_client):
    from kubernetes.client.rest import ApiException
    mock_kube_client.apps_v1.list_namespaced_deployment.side_effect = ApiException(status=500, reason="Internal Server Error")
    
    response = client.get("/api/deployments?namespace=default")
    assert response.status_code == 500
    assert "Internal Server Error" in response.json()["detail"]

def test_scale_deployment_success(client, mock_kube_client):
    response = client.post("/api/deployments/test-dep/scale", json={"namespace": "default", "replicas": 3})
    assert response.status_code == 200
    assert response.json()["message"] == "Scaled test-dep to 3 replicas"
    mock_kube_client.apps_v1.patch_namespaced_deployment_scale.assert_called_once()

def test_restart_deployment_success(client, mock_kube_client):
    from kubernetes.client.models.v1_deployment import V1Deployment
    from kubernetes.client.models.v1_object_meta import V1ObjectMeta
    from kubernetes.client.models.v1_deployment_spec import V1DeploymentSpec
    from kubernetes.client.models.v1_pod_template_spec import V1PodTemplateSpec

    from kubernetes.client.models.v1_label_selector import V1LabelSelector
    mock_dep = V1Deployment(
        metadata=V1ObjectMeta(name="test-dep"),
        spec=V1DeploymentSpec(
            selector=V1LabelSelector(match_labels={"app": "test-dep"}),
            template=V1PodTemplateSpec(
                metadata=V1ObjectMeta(annotations={})
            )
        )
    )
    mock_kube_client.apps_v1.read_namespaced_deployment.return_value = mock_dep
    
    response = client.post("/api/deployments/test-dep/restart?namespace=default")
    assert response.status_code == 200
    assert "Restarted deployment" in response.json()["message"]
    mock_kube_client.apps_v1.patch_namespaced_deployment.assert_called_once()

@pytest.fixture
def rollback_history(mock_kube_client):
    selector = V1LabelSelector(
        match_labels={"component": "web"},
        match_expressions=[V1LabelSelectorRequirement(key="track", operator="In", values=["stable"])],
    )
    dep = V1Deployment(
        metadata=V1ObjectMeta(
            uid="web-uid", resource_version="123", annotations={"deployment.kubernetes.io/revision": "10"}
        ),
        spec=V1DeploymentSpec(selector=selector, template=V1PodTemplateSpec()),
    )

    def replica_set(revision, owner_uid="web-uid"):
        return V1ReplicaSet(
            metadata=V1ObjectMeta(
                annotations={"deployment.kubernetes.io/revision": revision},
                owner_references=[V1OwnerReference(
                    api_version="apps/v1", kind="Deployment", name="web", uid=owner_uid, controller=True
                )],
            ),
            spec=V1ReplicaSetSpec(
                selector=selector,
                template=V1PodTemplateSpec(metadata=V1ObjectMeta(labels={
                    "component": "web", "track": "stable", "version": revision, "pod-template-hash": "hash",
                })),
            ),
        )

    api = mock_kube_client.apps_v1
    api.read_namespaced_deployment.return_value = dep
    older = replica_set("9")
    api.list_namespaced_replica_set.return_value.items = [
        replica_set("2"), replica_set("10"), older, replica_set("invalid"), replica_set("11", "unrelated"),
    ]
    return api, older


def test_rollback_requires_previous_owned_revision(client, rollback_history):
    api, _ = rollback_history
    api.list_namespaced_replica_set.return_value.items = []

    response = client.post("/api/deployments/web/rollback?namespace=demo")

    assert response.status_code == 400
    assert response.json()["detail"] == "No previous revision found"
    api.replace_namespaced_deployment.assert_not_called()


def test_rollback_uses_selector_owner_and_numeric_revision(client, rollback_history):
    api, older = rollback_history
    before = deepcopy(older.spec.template.metadata.labels)

    response = client.post("/api/deployments/web/rollback?namespace=demo")

    assert response.status_code == 200
    assert response.json()["message"] == "Requested rollback of web to revision 9"
    api.list_namespaced_replica_set.assert_called_once_with("demo", label_selector="component=web,track in (stable)")
    deployment = api.replace_namespaced_deployment.call_args.args[2]
    assert deployment.metadata.resource_version == "123"
    assert deployment.spec.template.metadata.labels == {"component": "web", "track": "stable", "version": "9"}
    assert older.spec.template.metadata.labels == before


def test_rollback_reports_concurrent_deployment_change(client, rollback_history):
    api, _ = rollback_history
    api.replace_namespaced_deployment.side_effect = ApiException(status=409)

    response = client.post("/api/deployments/web/rollback?namespace=demo")

    assert response.status_code == 409
    assert "Refresh and retry" in response.json()["detail"]


def test_get_deployment_yaml(client, mock_kube_client):
    from unittest.mock import patch
    mock_kube_client.is_mock = False
    with patch("subprocess.run") as mock_run:
        mock_run.return_value.returncode = 0
        mock_run.return_value.stdout = "apiVersion: apps/v1"
        response = client.get("/api/deployments/test-dep/yaml?namespace=default")
        assert response.status_code == 200
        assert "apiVersion: apps/v1" in response.json()["yaml"]


def test_apply_deployment_yaml_error(client, mock_kube_client):
    mock_kube_client.is_mock = False
    
    # Invalid YAML
    response = client.put("/api/deployments/test-dep/yaml?namespace=default", json={"yaml_content": "invalid: yaml: :"})
    assert response.status_code == 400
    assert "Invalid YAML" in response.json()["detail"]
    
    # Missing name mismatch
    yaml_str = "apiVersion: v1\nmetadata:\n  name: other-dep"
    response = client.put("/api/deployments/test-dep/yaml?namespace=default", json={"yaml_content": yaml_str})
    assert response.status_code == 400
    assert "Deployment name in YAML does not match URL" in response.json()["detail"]
def test_apply_deployment_yaml(client):
    from unittest.mock import patch, MagicMock
    yaml_content = """
apiVersion: apps/v1
kind: Deployment
metadata:
  name: test-dep
  namespace: default
"""
    with patch("subprocess.run") as mock_run:
        mock_process = MagicMock()
        mock_process.returncode = 0
        mock_run.return_value = mock_process
        
        response = client.put("/api/deployments/test-dep/yaml", json={"yaml_content": yaml_content})
        assert response.status_code == 200
        assert "Applied YAML" in response.json()["message"]
