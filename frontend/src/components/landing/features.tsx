const tasks = [
  { label: "Inspect a workload", description: "Check ready replicas, the running image, and Kubernetes events." },
  { label: "Read pod output", description: "Follow logs in the browser, filter lines, or open a shell when you need one." },
  { label: "Work with deployments", description: "Scale, restart, roll back, and edit resource YAML." },
];

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-10 sm:px-8">
      <h2 className="text-xl font-semibold sm:text-2xl">What you can do</h2>
      <ul className="mt-4 divide-y border-y">
        {tasks.map(({ label, description }) => (
          <li key={label} className="grid gap-1 py-3 text-sm sm:grid-cols-[12rem_1fr]">
            <h3 className="font-medium">{label}</h3>
            <p className="leading-relaxed text-muted-foreground">{description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
