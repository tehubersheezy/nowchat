import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ServerIcon } from "lucide-react";
import {
  loadSnowCredentials,
  saveSnowCredentials,
  type SnowCredentials,
} from "@/lib/snow-client";

const normalizeInstance = (value: string): string => {
  const trimmed = value.trim().replace(/\/$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

export function SnowSettings() {
  const [open, setOpen] = useState(false);
  const [configured, setConfigured] = useState<boolean>(false);
  const [instance, setInstance] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    const creds = loadSnowCredentials();
    setConfigured(!!creds);
    if (creds) {
      setInstance(creds.instance);
      setUsername(creds.username);
      setPassword(creds.password);
    }
  }, [open]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const next: SnowCredentials = {
      instance: normalizeInstance(instance),
      username: username.trim(),
      password,
    };
    if (!next.instance || !next.username || !next.password) return;
    saveSnowCredentials(next);
    setConfigured(true);
    setOpen(false);
  };

  const handleClear = () => {
    saveSnowCredentials(null);
    setInstance("");
    setUsername("");
    setPassword("");
    setConfigured(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
        >
          <ServerIcon className="size-3.5" />
          <span>
            ServiceNow{" "}
            <span
              className={
                configured ? "text-emerald-600" : "text-muted-foreground"
              }
            >
              ({configured ? "connected" : "not configured"})
            </span>
          </span>
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>ServiceNow connection</DialogTitle>
          <DialogDescription>
            Credentials are stored in your browser's localStorage. The Vite dev
            server proxies requests to your instance — credentials never leave
            your machine.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="space-y-1">
            <label
              htmlFor="snow-instance"
              className="text-sm font-medium"
            >
              Instance URL
            </label>
            <input
              id="snow-instance"
              type="text"
              value={instance}
              onChange={(e) => setInstance(e.target.value)}
              placeholder="dev123.service-now.com"
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="snow-username" className="text-sm font-medium">
              Username
            </label>
            <input
              id="snow-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              spellCheck={false}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="snow-password" className="text-sm font-medium">
              Password
            </label>
            <input
              id="snow-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <DialogFooter className="!justify-between">
            <Button
              type="button"
              variant="ghost"
              onClick={handleClear}
              disabled={!configured}
            >
              Disconnect
            </Button>
            <Button
              type="submit"
              disabled={!instance.trim() || !username.trim() || !password}
            >
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
