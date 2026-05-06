import { makeAssistantToolUI } from "@assistant-ui/react";
import {
  ArrowRightIcon,
  BarChart3Icon,
  EraserIcon,
  GitBranchIcon,
  PackageIcon,
  ClipboardListIcon,
  type LucideIcon,
} from "lucide-react";

interface UpdateWorkspaceArgs {
  artifact?: {
    kind?: string;
    title?: string;
  };
}

const KIND_META: Record<string, { label: string; icon: LucideIcon }> = {
  chart: { label: "chart", icon: BarChart3Icon },
  mermaid: { label: "diagram", icon: GitBranchIcon },
  catalog_form: { label: "order form", icon: ClipboardListIcon },
  catalog_items: { label: "catalog items", icon: PackageIcon },
  empty: { label: "cleared", icon: EraserIcon },
};

export const WorkspaceToolUI = makeAssistantToolUI<
  UpdateWorkspaceArgs,
  unknown
>({
  toolName: "update_workspace",
  render: ({ args, status }) => {
    const kind = args.artifact?.kind;
    const meta = kind ? KIND_META[kind] : undefined;
    const Icon = meta?.icon ?? ArrowRightIcon;
    const running = status.type === "running";

    return (
      <div className="my-1 inline-flex items-center gap-1.5 rounded-md bg-muted/60 px-2 py-1 text-xs text-muted-foreground">
        <ArrowRightIcon className="size-3" />
        <span>Workspace</span>
        {meta ? (
          <>
            <span aria-hidden>·</span>
            <Icon className="size-3" />
            <span>{meta.label}</span>
          </>
        ) : null}
        {args.artifact?.title ? (
          <>
            <span aria-hidden>·</span>
            <span className="max-w-[20ch] truncate font-medium text-foreground/80">
              {args.artifact.title}
            </span>
          </>
        ) : null}
        {running ? (
          <span className="ms-1 animate-pulse" aria-hidden>
            …
          </span>
        ) : null}
      </div>
    );
  },
});
