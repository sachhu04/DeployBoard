# DeployBoard roadmap

## Product direction

The current app reduces command-line friction for people learning or operating Kubernetes. The browser demo illustrates that workflow with simulated data. Headlamp already offers a Kubernetes resource browser, logs, terminal access, and editing. Killercoda offers browser-based practice on a real Kubernetes cluster. That overlap makes a larger dashboard or hosted build system hard to justify as the next investment. [Headlamp](https://github.com/kubernetes-sigs/headlamp) · [Killercoda Kubernetes playground](https://killercoda.com/playgrounds/scenario/kubernetes)

If the audience must include the general public, the strongest related direction is outage communication for a specific group whose services people depend on. Start with one campus club or community organization that runs a public service and can describe a real incident. When the registration portal breaks, a visitor should be able to see what is affected, when the last update was posted, and what they can do in the meantime. A maintainer should be able to publish that update quickly. Existing tools already cover generic status pages and monitoring, so the case for building this depends on a group with a concrete workflow or access gap. [Better Stack status pages](https://betterstack.com/status-page)

Validate the direction with one maintainer and a few users. Ask where the last outage was announced, what people still needed to know, and whether the organization would pilot a shared status link. Test the prototype by asking visitors to identify the affected service and available workaround on their first visit. Measure time to publish an update and how often users need to ask for clarification.

### Developer workflow to extend

Give a developer a single view for figuring out why a release stalled. Show the active and previous revisions, the first warning event, the failing container's previous logs, and the result of the rollback after Kubernetes confirms the workload is available. Test whether someone can find the cause and recover a sample workload using that view. A private pilot against a real namespace would then test access, reliability, and adoption with an actual team.

## Engineering priorities

1. **Keep public demo operation explicit.** Use forced mock mode for public hosting and maintain test and build checks on source changes. Document how to verify live behavior against a disposable local cluster.
2. **Constrain real-cluster access.** Authorize REST and WebSocket operations at FastAPI, use a namespace-scoped Kubernetes account, and keep arbitrary repository builds outside the shared API process. Make live integration tests cover permissions, rollout behavior, and stream cleanup.
3. **Build one public workflow after validation.** A maintainer publishes an incident and updates. A visitor reads the current impact and suggested workaround without signing in. Persist the incident timeline and test that retries cannot publish duplicate updates. Kubernetes rollout data can become optional operator evidence if the pilot needs it.
4. **Refine around observed use.** Prioritize the main task on mobile and desktop and verify empty, unavailable, and resolved states. Decide whether the operator dashboard is worth maintaining based on the pilot's needs.
