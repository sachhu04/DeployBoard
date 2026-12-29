"use client";

import { useQuery } from "@tanstack/react-query";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { api } from "@/lib/api";
import { NamespaceSwitcher } from "./namespace-switcher";

interface HeaderProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function Header({ title, description, action }: HeaderProps) {
  const { data: health, isError } = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
  });
  const mode = health?.mode === "live" ? "Live mode" : "Demo mode";

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger />
        <div>
          <h1 className="text-base font-semibold tracking-tight">{title}</h1>
          {description && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <NamespaceSwitcher />
        <span role="status" className="rounded-md border px-2 py-1 text-xs text-muted-foreground">
          {isError ? "API unavailable" : health ? mode : "Checking API…"}
        </span>
        {action}
      </div>
    </header>
  );
}
