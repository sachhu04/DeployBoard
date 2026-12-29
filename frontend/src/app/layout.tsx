import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "DeployBoard — Kubernetes Management Platform",
  description:
    "Operate Kubernetes from your browser. Inspect deployments, stream logs, scale workloads, perform rollbacks, and learn kubectl commands — all from one dashboard.",
  keywords: [
    "kubernetes",
    "k8s",
    "devops",
    "cloud-native",
    "container orchestration",
    "kubectl",
    "deployment management",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
