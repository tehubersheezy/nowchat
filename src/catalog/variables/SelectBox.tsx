import { VariableRow, type VariableComponentProps } from "./VariableRow";

export default function SelectBox({ variable, value, onChange, error }: VariableComponentProps) {
  const choices = variable.choices ?? [];
  // The Catalog API includes its own blank entry in `choices` when the variable
  // wants one (typically for non-mandatory fields). Only synthesize our own
  // blank when neither the API supplied one nor the field is mandatory —
  // otherwise we'd render a duplicate "-- None --".
  const hasApiBlank = choices.some((c) => c.value === "");
  const showSyntheticBlank = !hasApiBlank && !variable.mandatory;
  return (
    <VariableRow variable={variable} error={error}>
      <select
        id={variable.name}
        className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        value={(value as string) ?? ""}
        onChange={(e) => onChange(e.target.value)}
        required={variable.mandatory}
        disabled={variable.read_only}
      >
        {showSyntheticBlank && <option value="">-- None --</option>}
        {choices.map((c) => (
          <option key={c.value} value={c.value} disabled={c.disabled}>
            {c.label}
          </option>
        ))}
      </select>
    </VariableRow>
  );
}
