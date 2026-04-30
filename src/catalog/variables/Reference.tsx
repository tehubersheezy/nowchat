import { useState } from "react";
import { VariableRow, type VariableComponentProps } from "./VariableRow";
import { useReferenceSearch } from "./useReferenceSearch";

export default function Reference({ variable, value, onChange, error }: VariableComponentProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState<string>("");
  const { rows, loading, error: refError } = useReferenceSearch({
    table: variable.reference,
    query,
    refQualifier: variable.ref_qualifier,
  });

  const displayLabel = label || (variable.displayvalue as string) || "";

  return (
    <VariableRow variable={variable} error={error}>
      <div className="relative">
        <input
          id={variable.name}
          type="text"
          className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          value={query || displayLabel}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            if (!e.target.value) onChange("");
          }}
          placeholder="Type to search…"
          required={variable.mandatory}
          readOnly={variable.read_only}
        />
        {open && (
          <ul className="absolute z-10 left-0 right-0 top-full mt-1 max-h-56 overflow-auto rounded border border-gray-200 bg-white shadow-md text-sm">
            {loading && <li className="px-2 py-1 text-gray-500">Loading…</li>}
            {refError && <li className="px-2 py-1 text-red-600">Unable to load suggestions</li>}
            {!loading && !refError && rows.length === 0 && (
              <li className="px-2 py-1 text-gray-500">No matches</li>
            )}
            {rows.map((r) => (
              <li
                key={r.sys_id}
                className="px-2 py-1 hover:bg-blue-50 cursor-pointer"
                onMouseDown={() => {
                  onChange(r.sys_id);
                  setLabel(r.display_value);
                  setQuery("");
                  setOpen(false);
                }}
              >
                {r.display_value}
              </li>
            ))}
          </ul>
        )}
      </div>
      {!!value && !open && (
        <p className="text-xs text-gray-500 mt-1">
          Selected: <span className="font-mono">{displayLabel || String(value)}</span>
        </p>
      )}
    </VariableRow>
  );
}
