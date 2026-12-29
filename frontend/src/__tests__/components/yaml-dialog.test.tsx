import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { YamlDialog } from "@/components/dashboard/yaml-dialog";

vi.mock("@monaco-editor/react", () => ({
  default: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <textarea aria-label="YAML source" value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}));

afterEach(() => vi.unstubAllGlobals());

it("keeps an edited Service manifest during a refresh and applies it to the selected namespace", async () => {
  const fetched = "kind: Service\nmetadata:\n  name: web\n";
  const edited = `${fetched}spec:\n  type: ClusterIP\n`;
  let stored = fetched;
  const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => {
    if (options?.method === "PUT") {
      stored = JSON.parse(String(options.body)).yaml_content;
      return Response.json({ message: "Applied YAML configuration for web" });
    }
    return Response.json({ yaml: stored });
  });
  vi.stubGlobal("fetch", fetchMock);

  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <YamlDialog
        resource={{
          type: "services",
          data: { name: "web", namespace: "target", port: 80, target_port: "http", type: "ClusterIP", cluster_ip: "10.0.0.2", age: "5m" },
        }}
        onClose={() => undefined}
      />
    </QueryClientProvider>,
  );

  const editor = await screen.findByRole("textbox", { name: "YAML source" });
  expect(editor).toHaveValue(fetched);
  fireEvent.change(editor, { target: { value: edited } });
  act(() => {
    queryClient.setQueryData(["service-yaml", "target", "web"], { yaml: `${fetched}# refreshed\n` });
  });
  expect(editor).toHaveValue(edited);
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));

  expect(await screen.findByRole("status")).toHaveTextContent("Applied YAML configuration for web");
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/api/services/web/yaml?namespace=target"), expect.objectContaining({
    method: "PUT",
    body: JSON.stringify({ yaml_content: edited }),
  }));
});
