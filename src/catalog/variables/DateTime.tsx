import { VariableRow, type VariableComponentProps } from "./VariableRow";

export default function DateTime({ variable, value, onChange, error }: VariableComponentProps) {
  // SN expects "YYYY-MM-DD HH:mm:ss" — the input provides "YYYY-MM-DDTHH:mm".
  // We translate on edit, and pre-format on render.
  const inputValue = typeof value === "string" ? value.replace(" ", "T").slice(0, 16) : "";

  return (
    <VariableRow variable={variable} error={error}>
      <input
        id={variable.name}
        type="datetime-local"
        className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        value={inputValue}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v ? v.replace("T", " ") + ":00" : "");
        }}
        required={variable.mandatory}
        readOnly={variable.read_only}
      />
    </VariableRow>
  );
}
