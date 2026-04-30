import { makeAssistantToolUI, useAui } from "@assistant-ui/react";
import { PackageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CatalogItemCardData {
  sys_id: string;
  name: string;
  short_description?: string;
}

interface CatalogItemsToolArgs {
  title?: string;
  items: CatalogItemCardData[];
}

function CatalogItemCard({ item }: { item: CatalogItemCardData }) {
  const api = useAui();

  const handleOrder = () => {
    api.thread().append({
      role: "user",
      content: [
        {
          type: "text",
          text: `Order this item: ${item.name} (sys_id: ${item.sys_id})`,
        },
      ],
    });
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-3 shadow-sm transition-shadow hover:shadow">
      <div className="flex items-start gap-2">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <PackageIcon className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{item.name}</div>
          {item.short_description ? (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {item.short_description}
            </p>
          ) : null}
        </div>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={handleOrder}
        className="self-end"
      >
        Order now
      </Button>
    </div>
  );
}

export const CatalogItemsToolUI = makeAssistantToolUI<
  CatalogItemsToolArgs,
  { ok: boolean }
>({
  toolName: "render_catalog_items",
  render: ({ args, status }) => {
    if (status.type !== "complete" || !args.items?.length) {
      return (
        <div className="my-2 rounded-md border bg-card p-4 text-sm text-muted-foreground">
          Loading catalog items…
        </div>
      );
    }

    return (
      <div className="my-2">
        {args.title ? (
          <div className="mb-2 text-sm font-medium">{args.title}</div>
        ) : null}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {args.items.map((item) => (
            <CatalogItemCard key={item.sys_id} item={item} />
          ))}
        </div>
      </div>
    );
  },
});
