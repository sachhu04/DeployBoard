"use client";

import { Header } from "@/components/dashboard/header";
import { LogViewer } from "@/components/dashboard/log-viewer";

export default function LogsPage() {
  return (
    <div className="flex flex-col min-h-full">
      <Header title="Pod logs" />
      <div className="min-w-0 flex-1 px-4 py-5 sm:px-6">
        <LogViewer />
      </div>
    </div>
  );
}
