# DeployBoard

DeployBoard is a browser interface for exploring and operating a Kubernetes cluster. It brings deployments, pod logs, events, and common workload actions into one view and shows the corresponding `kubectl` commands. It is designed for local development and learning.

## Choose a mode

| Mode | What the backend does |
| --- | --- |
| `mock` | Serves simulated resources and build logs from memory. The public Render configuration uses this mode. State is shared within one server process and resets when it restarts. |
| `live` | Loads Kubernetes configuration and fails to start when that configuration is unavailable. Kubernetes actions run with the backend's credentials. |
| `auto` (default) | Tries in-cluster configuration, then the local kubeconfig, then simulated data if both configurations are unavailable. |

Use `mock` for a public demo. Run `live` on loopback for trusted local use. GitHub sign-in protects the Next.js dashboard pages. The FastAPI REST and WebSocket endpoints currently rely on who can reach the backend, so they require backend authorization and scoped Kubernetes credentials before use in a shared live deployment.

## Run locally

Install Python 3.12 and Node.js 24. For the dashboard, register a GitHub OAuth app with the callback URL `http://localhost:3000/api/auth/callback/github`. Copy `frontend/.env.example` to `frontend/.env.local` and fill in the OAuth credentials and a randomly generated NextAuth secret.

Start the API in one terminal.

```bash
cd backend
python3.12 -m venv venv
venv/bin/python -m pip install -r requirements-dev.txt
DEPLOYBOARD_MODE=mock venv/bin/python -m uvicorn app.main:app --reload --port 8000
```

Start the frontend in another terminal.

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:3000` and use **Sign in with GitHub** to open the dashboard. The backend exposes its active mode at `http://localhost:8000/api/health`.

### Connect a local Kind cluster

Start Docker and install Kind and `kubectl`. From the repository root, create and seed the cluster.

```bash
make cluster
kubectl --context kind-deployboard apply -f k8s/demo.yaml
```

Confirm that `kubectl config current-context` shows `kind-deployboard`. Restart the API with `DEPLOYBOARD_MODE=live` and select the `demo-app` namespace in the dashboard. The header displays the mode reported by the API. CPU and memory charts require a separate installation of Metrics Server. The GitHub build flow requires Docker, Git, Kind, `kubectl`, and a trusted repository containing a Dockerfile.

The YAML editor uses local `kubectl`. It accepts one manifest for the selected resource and namespace. Kubernetes enforces Pod field immutability. To change settings managed by a controller, edit the owning workload.

In a disposable cluster, verify the dashboard against Kubernetes by following logs from a `frontend` pod, changing the deployment's replica count, and checking that the new count becomes ready. For a recovery test, make a deliberate startup error in a sample deployment, confirm the failing pod and rollout state, then roll back. Check that the prior pod template is restored and Kubernetes reports the deployment available.

## Architecture

Next.js renders the dashboard and uses TanStack Query to fetch data from FastAPI. FastAPI uses REST for Kubernetes resources and actions, plus WebSockets for pod logs and the interactive terminal. GitHub builds use a worker thread with status polling and in-process state. In live mode the API uses the Kubernetes Python client, and the build worker invokes local tools. In mock mode those paths use simulated resources and build output.

## Validate changes

```bash
(cd backend && venv/bin/python -m pytest tests)
(cd frontend && npm run lint && npm test && npm run build)
```

The production frontend build includes a TypeScript check. These suites exercise API behavior and frontend components with fixtures and mocks. Live cluster and GitHub OAuth checks require their respective services.
