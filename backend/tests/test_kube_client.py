from unittest.mock import patch

import pytest
from kubernetes.config import ConfigException

from app.k8s.client import KubeClient


def test_explicit_mock_mode_skips_cluster_configuration(monkeypatch):
    monkeypatch.setattr(KubeClient, "_instance", None)
    monkeypatch.setenv("DEPLOYBOARD_MODE", "mock")

    with patch("app.k8s.client.config.load_incluster_config") as incluster, patch(
        "app.k8s.client.config.load_kube_config"
    ) as kubeconfig:
        assert KubeClient().is_mock
        incluster.assert_not_called()
        kubeconfig.assert_not_called()


def test_explicit_live_mode_rejects_missing_configuration(monkeypatch):
    monkeypatch.setattr(KubeClient, "_instance", None)
    monkeypatch.setenv("DEPLOYBOARD_MODE", "live")

    with patch("app.k8s.client.config.load_incluster_config", side_effect=ConfigException), patch(
        "app.k8s.client.config.load_kube_config", side_effect=ConfigException
    ):
        with pytest.raises(RuntimeError, match="Live mode requires Kubernetes configuration"):
            KubeClient()
    assert KubeClient._instance is None
