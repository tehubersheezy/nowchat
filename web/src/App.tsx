import { useEffect, useState } from "react";
import {
  AssistantRuntimeProvider,
  AuiProvider,
  Interactables,
  Suggestions,
  useAui,
} from "@assistant-ui/react";
import {
  AssistantChatTransport,
  useChatRuntime,
} from "@assistant-ui/react-ai-sdk";
import { PanelRightIcon } from "lucide-react";
import { Thread } from "@/components/assistant-ui/thread";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { Workspace, useWorkspaceInteractable } from "@/components/workspace";
import { SuggestFollowupsToolUI } from "@/components/suggest-followups";
import { ROLE_OPTIONS, ROLE_SUGGESTIONS, isRole, type Role } from "@/lib/roles";

const ROLE_STORAGE = "nowchat:role";
const VIEW_STORAGE = "nowchat:viewMode";

type ViewMode = "thread" | "sidebar";
const isViewMode = (v: string): v is ViewMode => v === "thread" || v === "sidebar";

function Chat({
  role,
  viewMode,
  onViewModeChange,
}: {
  role: Role;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}) {
  const runtime = useChatRuntime({
    transport: new AssistantChatTransport({
      api: "/api/chat",
      body: { role },
    }),
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChatBody role={role} viewMode={viewMode} onViewModeChange={onViewModeChange} />
    </AssistantRuntimeProvider>
  );
}

function ChatBody({
  role,
  viewMode,
  onViewModeChange,
}: {
  role: Role;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}) {
  const aui = useAui({
    suggestions: Suggestions(ROLE_SUGGESTIONS[role]),
    interactables: Interactables(),
  });

  return (
    <AuiProvider value={aui}>
      <SuggestFollowupsToolUI />
      <ChatLayout viewMode={viewMode} onViewModeChange={onViewModeChange} />
    </AuiProvider>
  );
}

function ChatLayout({
  viewMode,
  onViewModeChange,
}: {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}) {
  const sidebar = viewMode === "sidebar";
  const { artifact } = useWorkspaceInteractable(sidebar);

  // Auto-open the pane the first time an artifact lands.
  useEffect(() => {
    if (artifact.kind !== "empty" && !sidebar) onViewModeChange("sidebar");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact]);

  return (
    <div
      className="min-h-0 flex-1 grid grid-rows-1 transition-[grid-template-columns] duration-200 ease-out"
      style={{ gridTemplateColumns: sidebar ? "1fr 520px" : "0fr 1fr" }}
    >
      <div className="min-w-0 min-h-0 overflow-hidden border-r">
        <Workspace artifact={artifact} />
      </div>
      <div className="min-w-0 min-h-0 overflow-hidden">
        <Thread />
      </div>
    </div>
  );
}

export default function App() {
  const [role, setRole] = useState<Role>("team_lead");
  const [viewMode, setViewMode] = useState<ViewMode>("thread");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const storedRole = window.localStorage.getItem(ROLE_STORAGE);
    if (storedRole && isRole(storedRole)) setRole(storedRole);
    const storedView = window.localStorage.getItem(VIEW_STORAGE);
    if (storedView && isViewMode(storedView)) setViewMode(storedView);
    setHydrated(true);
  }, []);

  const handleRoleChange = (next: Role) => {
    window.localStorage.setItem(ROLE_STORAGE, next);
    setRole(next);
  };
  const handleViewModeChange = (next: ViewMode) => {
    window.localStorage.setItem(VIEW_STORAGE, next);
    setViewMode(next);
  };

  if (!hydrated) return null;
  return (
    <TooltipProvider>
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b px-4 py-2 text-sm">
          <span className="font-medium">nowchat · IT Ops Analytics</span>
          <div className="flex items-center gap-4">
            <Button
              type="button"
              variant={viewMode === "sidebar" ? "secondary" : "ghost"}
              size="icon-sm"
              onClick={() =>
                handleViewModeChange(viewMode === "sidebar" ? "thread" : "sidebar")
              }
              aria-label="Toggle workspace pane"
              aria-pressed={viewMode === "sidebar"}
            >
              <PanelRightIcon />
            </Button>
            <div className="flex items-center gap-2">
              <label htmlFor="role-picker" className="text-muted-foreground">
                Role
              </label>
              <select
                id="role-picker"
                value={role}
                onChange={(e) => {
                  if (isRole(e.target.value)) handleRoleChange(e.target.value);
                }}
                className="rounded-md border bg-background px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>
        {/* key={role} resets the thread on role switch — intentional */}
        <Chat
          key={role}
          role={role}
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
        />
      </div>
    </TooltipProvider>
  );
}
