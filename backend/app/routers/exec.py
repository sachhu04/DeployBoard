import asyncio
import logging
from contextlib import suppress
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from kubernetes.stream import stream

from app.k8s.client import get_kube_client

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/ws/exec", tags=["exec"])

@router.websocket("/{namespace}/{pod}")
async def exec_shell(websocket: WebSocket, namespace: str, pod: str):
    logger.info(f"Incoming Exec WebSocket request for {namespace}/{pod}")
    await websocket.accept()
    logger.info("WebSocket accepted!")
    kube = get_kube_client()
    
    if kube.is_mock:
        # Mock mode fallback
        welcome_msg = f"\r\n\033[1;32mConnected to pod {pod} in namespace {namespace} (MOCK MODE)\033[0m\r\n"
        await websocket.send_text(welcome_msg)
        prompt = f"\033[1;36mroot@{pod}\033[0m:\033[1;34m/app\033[0m# "
        await websocket.send_text(prompt)
        line = ""
        outputs = {
            "ls": "\r\napp.py  requirements.txt  config.json\r\n",
            "pwd": "\r\n/app\r\n",
            "whoami": "\r\nroot\r\n",
            "clear": "\033[2J\033[3J\033[H",
            "": "\r\n",
        }
        try:
            while True:
                data = (await websocket.receive_text()).replace("\r\n", "\n")
                if data.startswith("\x1b"):
                    continue
                echo = ""
                for key in data:
                    if key in "\r\n":
                        command = line.strip()
                        line = echo = ""
                        if command == "exit":
                            await websocket.send_text("\r\nexit\r\n")
                            await websocket.close()
                            return
                        await websocket.send_text(outputs.get(command, f"\r\nbash: {command}: command not found\r\n"))
                        await websocket.send_text(prompt)
                    elif key == "\x03":
                        line = ""
                        echo += "^C\r\n" + prompt
                    elif key in "\x08\x7f" and line:
                        line = line[:-1]
                        echo += "\b \b"
                    elif key.isprintable() and len(line) < 512:
                        line += key
                        echo += key
                if echo:
                    await websocket.send_text(echo)
        except WebSocketDisconnect:
            pass
        return

    exec_command = ["/bin/sh"]
    
    try:
        resp = stream(
            kube.core_v1.connect_get_namespaced_pod_exec,
            pod,
            namespace,
            command=exec_command,
            stderr=True, stdin=True,
            stdout=True, tty=True,
            _preload_content=False
        )

        async def read_from_ws():
            try:
                while True:
                    data = await websocket.receive_text()
                    resp.write_stdin(data)
            except WebSocketDisconnect:
                return

        # Spawn task to read from browser and write to k8s
        ws_task = asyncio.create_task(read_from_ws())

        try:
            await websocket.send_text(f"\r\n\033[1;32mConnected to pod {pod}\033[0m\r\n")
            while not ws_task.done() and resp.is_open():
                resp.update(timeout=0)

                if resp.peek_stdout():
                    out = resp.read_stdout()
                    await websocket.send_text(out)

                if resp.peek_stderr():
                    err = resp.read_stderr()
                    await websocket.send_text(err)

                await asyncio.sleep(0.01)
            if ws_task.done():
                ws_task.result()
        finally:
            ws_task.cancel()
            await asyncio.gather(ws_task, return_exceptions=True)
            await asyncio.to_thread(resp.close, timeout=0)

    except WebSocketDisconnect:
        logger.info(f"Exec WebSocket disconnected for pod {pod}")
    except asyncio.CancelledError:
        logger.info(f"Exec WebSocket cancelled for pod {pod}")
        raise
    except Exception as e:
        logger.error(f"Exec WebSocket error: {e}")
    finally:
        with suppress(RuntimeError, WebSocketDisconnect, OSError):
            await websocket.close()
