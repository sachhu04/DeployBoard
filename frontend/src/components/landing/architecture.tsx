const layers = [
  { name: "Browser", detail: "Next.js displays resources and sends actions." },
  { name: "API", detail: "FastAPI serves resources and streams logs and terminal traffic over WebSockets." },
  { name: "Kubernetes", detail: "Live mode reads your cluster. Demo mode serves simulated data." },
];

export function Architecture() {
  return (
    <section id="architecture" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-10 sm:px-8">
      <h2 className="text-xl font-semibold sm:text-2xl">How it works</h2>
      <dl className="mt-4 divide-y rounded-lg border bg-card">
        {layers.map(({ name, detail }) => (
          <div key={name} className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[9rem_1fr]">
            <dt className="font-medium">{name}</dt>
            <dd className="leading-relaxed text-muted-foreground">{detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
