"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useNamespaces } from "@/lib/hooks/use-namespaces";
import { useNamespaceContext } from "./namespace-context";

export function NamespaceSwitcher() {
  const { namespace, setNamespace } = useNamespaceContext();
  const { data: namespaces, isPending } = useNamespaces();

  return (
    <Select value={namespace} onValueChange={(v) => v && setNamespace(v)} disabled={!namespaces?.length}>
      <SelectTrigger aria-label="Namespace" className="h-9 max-w-full text-sm">
        <SelectValue>
          {isPending ? "Loading namespaces…" : namespaces?.length ? namespace : "No namespaces available"}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {namespaces?.map((ns) => (
          <SelectItem key={ns.name} value={ns.name}>
            {ns.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
