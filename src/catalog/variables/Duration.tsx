import { VariableRow, type VariableComponentProps } from "./VariableRow";

type DurationParts = { days: number; hours: number; minutes: number; seconds: number };

function parseDuration(value: unknown): DurationParts {
  if (typeof value !== "string" || !value) return { days: 0, hours: 0, minutes: 0, seconds: 0 };
  // ServiceNow stores duration as "1970-01-02 03:04:05" (epoch + offset). Day "01" = zero days.
  const match = value.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!match) return { days: 0, hours: 0, minutes: 0, seconds: 0 };
  const [, , , dayStr, hh, mm, ss] = match;
  const days = Math.max(0, parseInt(dayStr, 10) - 1);
  return { days, hours: parseInt(hh, 10), minutes: parseInt(mm, 10), seconds: parseInt(ss, 10) };
}

function formatDuration(p: DurationParts): string {
  const dd = String(p.days + 1).padStart(2, "0");
  const hh = String(p.hours).padStart(2, "0");
  const mm = String(p.minutes).padStart(2, "0");
  const ss = String(p.seconds).padStart(2, "0");
  return `1970-01-${dd} ${hh}:${mm}:${ss}`;
}

export default function Duration({ variable, value, onChange, error }: VariableComponentProps) {
  const parts = parseDuration(value);
  function set<K extends keyof DurationParts>(key: K, v: number) {
    onChange(formatDuration({ ...parts, [key]: v }));
  }
  return (
    <VariableRow variable={variable} error={error}>
      <div className="grid grid-cols-4 gap-2">
        {(["days", "hours", "minutes", "seconds"] as const).map((k) => (
          <label key={k} className="text-xs text-gray-700">
            <span className="block mb-0.5 capitalize">{k}</span>
            <input
              type="number"
              min={0}
              max={k === "hours" ? 23 : k === "days" ? 365 : 59}
              className="block w-full rounded border border-gray-300 px-2 py-1 text-sm"
              value={parts[k]}
              onChange={(e) => set(k, Math.max(0, Number(e.target.value) || 0))}
              disabled={variable.read_only}
            />
          </label>
        ))}
      </div>
    </VariableRow>
  );
}
