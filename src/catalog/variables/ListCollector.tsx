import { useState } from "react";
import { VariableRow, type VariableComponentProps } from "./VariableRow";
import { useReferenceSearch } from "./useReferenceSearch";

function toIds(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string" && value)
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  return [];
}

export default function ListCollector({ variable, value, onChange, error }: VariableComponentProps) {
  const selected = toIds(value);
  const [query, setQuery] = useState("");
  const [labels, setLabels] = useState<Record<string, string>>({});
  const { rows, loading } = useReferenceSearch({
    table: variable.table ?? variable.reference,
    query,
    refQualifier: variable.ref_qualifier,
  });

  function add(id: string, label: string) {
    if (selected.includes(id)) return;
    const next = [...selected, id];
    setLabels({ ...labels, [id]: label });
    onChange(next.join(","));
  }
  function remove(id: string) {
    onChange(selected.filter((x) => x !== id).join(","));
  }

  return (
    <VariableRow variable={variable} error={error}>
      <div className="rounded border border-gray-300 p-2 bg-white">
        <div className="flex flex-wrap gap-1 mb-2">
          {selected.length === 0 && <span className="text-xs text-gray-500">None selected</span>}
          {selected.map((id) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded bg-blue-100 text-blue-800 px-2 py-0.5 text-xs"
            >
              {labels[id] ?? id}
              <button
                type="button"
                aria-label="Remove"
                className="text-blue-700 hover:text-blue-900"
                onClick={() => remove(id)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <input
          type="text"
          className="block w-full rounded border border-gray-200 px-2 py-1 text-sm"
          placeholder="Search to add…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <ul className="mt-1 max-h-40 overflow-auto rounded border border-gray-200 text-sm">
            {loading && <li className="px-2 py-1 text-gray-500">Loading…</li>}
            {!loading &&
              rows.map((r) => (
                <li
                  key={r.sys_id}
                  className="px-2 py-1 hover:bg-blue-50 cursor-pointer"
                  onClick={() => {
                    add(r.sys_id, r.display_value);
                    setQuery("");
                  }}
                >
                  {r.display_value}
                </li>
              ))}
          </ul>
        )}
      </div>
    </VariableRow>
  );
}
