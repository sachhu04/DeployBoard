import { KubectlHint } from "@/components/dashboard/kubectl-hint";

const examples = [
  {
    title: "List deployments",
    command: "kubectl get deployments -n default",
    explanation: "List deployments and their ready replicas in the default namespace.",
  },
  {
    title: "Check rollout progress",
    command: "kubectl rollout status deployment/frontend -n default",
    explanation: "Wait for the frontend deployment to finish rolling out.",
  },
  {
    title: "Scale a deployment",
    command: "kubectl scale deployment frontend --replicas=4 -n default",
    explanation: "Set the number of frontend replicas to four.",
  },
  {
    title: "Restart a deployment",
    command: "kubectl rollout restart deployment frontend -n default",
    explanation: "Replace the frontend's pods in a rolling update.",
  },
  {
    title: "Roll back a deployment",
    command: "kubectl rollout undo deployment frontend -n default",
    explanation: "Restore the previous revision of the frontend deployment.",
  },
  {
    title: "Follow deployment logs",
    command: "kubectl logs -f deployment/frontend -n default",
    explanation: "Follow output from a pod in the frontend deployment.",
  },
];

export function LearnKubectl() {
  return (
    <section id="learn" className="mx-auto max-w-3xl scroll-mt-20 space-y-4 px-5 py-10 sm:px-8">
      <h2 className="text-xl font-semibold sm:text-2xl">Try the kubectl commands</h2>
      {examples.map((example) => (
        <KubectlHint key={example.command} {...example} />
      ))}
    </section>
  );
}
