import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";

export default function DocsPage() {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-3xl space-y-10 px-5 pb-16 pt-28 sm:px-8">
        <header className="space-y-3">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">DeployBoard documentation</h1>
          <p className="text-muted-foreground">
            Use the dashboard to inspect Kubernetes workloads, follow pod logs, and
            learn the equivalent kubectl commands.
          </p>
        </header>

        <section className="space-y-4">
          <h2 className="text-xl font-semibold">Operating modes</h2>
          <dl className="divide-y rounded-lg border bg-card">
            <div className="space-y-1 p-4">
              <dt className="font-medium">Public demo</dt>
              <dd className="text-sm leading-relaxed text-muted-foreground">
                Explore simulated deployments, logs, and builds. Demo state is
                shared and resets when the server restarts.
              </dd>
            </div>
            <div className="space-y-1 p-4">
              <dt className="font-medium">Local cluster</dt>
              <dd className="text-sm leading-relaxed text-muted-foreground">
                The backend connects to your Kubernetes configuration. Use a
                disposable Kind cluster for local development and practice.
              </dd>
            </div>
          </dl>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">How it works</h2>
          <p className="leading-relaxed text-muted-foreground">
            Next.js renders the dashboard. FastAPI serves resource data over HTTP
            and streams pod logs and terminal input over WebSockets. The backend
            reads from either simulated state or the Kubernetes API.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Run it locally</h2>
          <p className="leading-relaxed text-muted-foreground">
            You need Python 3.12, Node.js 24, and a GitHub OAuth app for sign-in.
            Live mode also requires Docker, Kind, and kubectl.
          </p>
          <a
            className="inline-block font-medium text-yellow underline underline-offset-4"
            href="https://github.com/sachhu04/DeployBoard#run-locally"
          >
            Follow the local setup guide on GitHub
          </a>
        </section>
      </main>
      <Footer />
    </div>
  );
}
