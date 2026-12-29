"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const exampleDeployments = [
  { name: "registration-web", ready: "2/2", status: "Available" },
  { name: "notifications", ready: "0/1", status: "Progressing" },
];

export function Hero() {
  return (
    <section className="px-5 pb-16 pt-28 sm:px-8 sm:pt-36">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-6xl">
          Explore <span className="text-yellow">Kubernetes</span> in your browser
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          Inspect deployments, read pod logs, and see the kubectl commands behind common
          actions. The public demo uses simulated cluster data.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            onClick={() => signIn("github", { callbackUrl: "/dashboard" })}
            size="lg"
            className="bg-yellow text-yellow-foreground hover:bg-yellow/90"
          >
            Sign in with GitHub
          </Button>
          <Button render={<Link href="/docs" />} variant="outline" size="lg" nativeButton={false}>
            Read the docs
          </Button>
        </div>

        <div className="mx-auto mt-10 max-w-xl rounded-lg border bg-card text-left sm:mt-14">
          <table className="w-full table-fixed text-sm">
            <caption className="caption-top border-b px-4 py-3 text-left font-medium">
              Example deployments
            </caption>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="w-[46%] px-4 py-2.5 font-medium">Deployment</th>
                <th scope="col" className="w-[19%] px-2 py-2.5 font-medium">Ready</th>
                <th scope="col" className="px-2 py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {exampleDeployments.map(({ name, ready, status }) => (
                <tr key={name} className="border-t">
                  <th scope="row" className="break-words px-4 py-2.5 font-mono text-xs font-normal">{name}</th>
                  <td className="px-2 py-2.5 font-mono text-xs">{ready}</td>
                  <td className={status === "Available" ? "px-2 py-2.5" : "px-2 py-2.5 text-yellow"}>{status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
