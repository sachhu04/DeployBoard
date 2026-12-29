"""WebSocket log streaming endpoint."""

from __future__ import annotations

import asyncio
import logging
from contextlib import suppress

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from urllib3.response import HTTPResponse

from app.k8s.client import get_kube_client
from app.k8s.mock_data import mock_log_line

logger = logging.getLogger(__name__)
router = APIRouter(tags=["logs"])


async def _wait_for_disconnect(websocket: WebSocket) -> None:
    async for _ in websocket.iter_text():
        pass


async def _send_mock_logs(websocket: WebSocket) -> None:
    while True:
        await websocket.send_text(mock_log_line())
        await asyncio.sleep(0.3 + (asyncio.get_running_loop().time() % 0.7))


def _interrupt_read(response: HTTPResponse) -> None:
    with suppress(OSError, ValueError, RuntimeError):
        response.shutdown()


def _close_log_response(response: HTTPResponse) -> None:
    response.close()
    response.release_conn()


async def _send_live_logs(websocket: WebSocket, namespace: str, pod_name: str, container: str | None) -> None:
    kube = get_kube_client()
    opening = asyncio.create_task(asyncio.to_thread(
        kube.core_v1.read_namespaced_pod_log,
        name=pod_name,
        namespace=namespace,
        container=container,
        follow=True,
        tail_lines=100,
        _preload_content=False,
        _request_timeout=(5, None),
    ))
    try:
        response = await asyncio.shield(opening)
        chunks = iter(response.stream())
        while (chunk := await asyncio.to_thread(next, chunks, None)) is not None:
            text = chunk.decode("utf-8", errors="replace").rstrip("\n")
            if text:
                await websocket.send_text(text)
    finally:
        if opening.done():
            if not opening.cancelled() and opening.exception() is None:
                response = opening.result()
                # Free the reader before queuing work on the same thread pool.
                _interrupt_read(response)
                await asyncio.to_thread(_close_log_response, response)
        else:
            # A cancelled handshake can still produce a response in the worker.
            opening.add_done_callback(_close_abandoned_response)


def _close_abandoned_response(opening: asyncio.Task[HTTPResponse]) -> None:
    if not opening.cancelled() and opening.exception() is None:
        _close_log_response(opening.result())


@router.websocket("/ws/logs/{namespace}/{pod_name}")
async def stream_pod_logs(
    websocket: WebSocket,
    namespace: str,
    pod_name: str,
    container: str | None = None,
):
    await websocket.accept()
    sender = asyncio.create_task(
        _send_mock_logs(websocket) if get_kube_client().is_mock
        else _send_live_logs(websocket, namespace, pod_name, container)
    )
    disconnect = asyncio.create_task(_wait_for_disconnect(websocket))
    try:
        done, _ = await asyncio.wait({sender, disconnect}, return_when=asyncio.FIRST_COMPLETED)
        if sender in done:
            sender.result()
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.warning("Log stream failed for %s/%s: %s", namespace, pod_name, exc)
        with suppress(RuntimeError, WebSocketDisconnect, OSError):
            await websocket.send_text(f"ERROR: {exc}")
    finally:
        sender.cancel()
        disconnect.cancel()
        await asyncio.gather(sender, disconnect, return_exceptions=True)
        with suppress(RuntimeError, WebSocketDisconnect, OSError):
            await websocket.close()
