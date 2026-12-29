from app.routers.metrics import parse_cpu, parse_mem

def test_parse_cpu():
    assert parse_cpu("100m") == 0.1
    assert parse_cpu("1") == 1.0
    assert parse_cpu("500u") == 0.0005
    assert parse_cpu("500n") == 0.0000005
    assert parse_cpu("invalid") == 0.0

def test_parse_memory():
    assert parse_mem("100Ki") == 100 * 1024
    assert parse_mem("100Mi") == 100 * 1024 * 1024
    assert parse_mem("100Gi") == 100 * 1024 * 1024 * 1024
    assert parse_mem("invalid") == 0.0

def test_mock_cluster_metrics(client, mock_kube_client):
    mock_kube_client.is_mock = True
    response = client.get("/api/metrics/cluster")
    assert response.status_code == 200
    assert "current" in response.json()


def test_live_metrics_never_fall_back_to_simulation(client, mock_kube_client):
    from unittest.mock import patch
    from kubernetes.client.rest import ApiException

    with patch("app.routers.metrics.client.CustomObjectsApi") as api, patch(
        "app.routers.metrics.get_mock_metrics"
    ) as mock_metrics:
        api.return_value.list_cluster_custom_object.side_effect = ApiException(status=404)

        response = client.get("/api/metrics/cluster")

    assert response.status_code == 503
    assert response.json()["detail"] == "Cluster metrics are unavailable"
    mock_metrics.assert_not_called()
