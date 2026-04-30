import { makeAssistantToolUI } from "@assistant-ui/react";
import CatalogItemForm from "@/catalog/CatalogItemForm";

interface CatalogFormToolArgs {
  sys_id: string;
  title?: string;
  instructions?: string;
}

export const CatalogFormToolUI = makeAssistantToolUI<
  CatalogFormToolArgs,
  { ok: boolean }
>({
  toolName: "render_catalog_form",
  render: ({ args, status }) => {
    if (status.type !== "complete" || !args.sys_id) {
      return (
        <div className="my-2 rounded-md border bg-card p-4 text-sm text-muted-foreground">
          Loading catalog form…
        </div>
      );
    }

    return (
      <div className="my-2 rounded-md border bg-card p-4">
        {args.title ? (
          <div className="mb-2 text-sm font-medium">{args.title}</div>
        ) : null}
        {args.instructions ? (
          <p className="mb-3 text-sm text-muted-foreground">
            {args.instructions}
          </p>
        ) : null}
        <CatalogItemForm sysId={args.sys_id} />
      </div>
    );
  },
});
