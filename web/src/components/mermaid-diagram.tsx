import { useEffect, useId, useState } from "react";
import mermaid from "mermaid";

mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });

export function MermaidDiagram({ source }: { source: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    mermaid
      .render(`mmd-${id}`, source)
      .then(({ svg }) => {
        if (!cancelled) setSvg(svg);
      })
      .catch(() => {
        // partial source while streaming — keep last good render
      });
    return () => {
      cancelled = true;
    };
  }, [id, source]);

  if (!svg) {
    return <div className="text-sm text-muted-foreground">Rendering diagram…</div>;
  }
  return <div dangerouslySetInnerHTML={{ __html: svg }} />;
}
