from threading import Event
from unittest.mock import MagicMock

import pytest
from kubernetes.client.rest import ApiException
from starlette.websockets import WebSocketDisconnect


def test_mock_logs_stream_until_client_disconnects(client, mock_kube_client):
    mock_kube_client.is_mock = True
    with client.websocket_connect("/ws/logs/default/test-pod") as websocket:
        assert websocket.receive_text()


def test_live_logs_forward_output_and_release_response(client, mock_kube_client):
    response = MagicMock()
    response.stream.return_value = iter([b"line1\n", b"line2\n"])
    mock_kube_client.core_v1.read_namespaced_pod_log.return_value = response

    with client.websocket_connect("/ws/logs/default/test-pod?container=app") as websocket:
        assert websocket.receive_text() == "line1"
        assert websocket.receive_text() == "line2"
        with pytest.raises(WebSocketDisconnect):
            websocket.receive_text()

    assert mock_kube_client.core_v1.read_namespaced_pod_log.call_args.kwargs["container"] == "app"
    response.close.assert_called_once()
    response.release_conn.assert_called_once()


def test_disconnecting_quiet_live_logs_unblocks_reader(client, mock_kube_client):
    reading = Event()
    interrupted = Event()
    stopped = Event()

    def quiet_stream():
        reading.set()
        interrupted.wait(timeout=3)
        stopped.set()
        yield from ()

    response = MagicMock()
    response.stream.return_value = quiet_stream()
    response.shutdown.side_effect = interrupted.set
    mock_kube_client.core_v1.read_namespaced_pod_log.return_value = response

    with client.websocket_connect("/ws/logs/default/test-pod"):
        assert reading.wait(timeout=1)

    assert interrupted.is_set()
    assert stopped.wait(timeout=1)
    response.close.assert_called_once()
    response.release_conn.assert_called_once()


def test_live_logs_report_kubernetes_error(client, mock_kube_client):
    mock_kube_client.core_v1.read_namespaced_pod_log.side_effect = ApiException(status=404, reason="Not Found")

    with client.websocket_connect("/ws/logs/default/test-pod") as websocket:
        assert "ERROR: (404)" in websocket.receive_text()
