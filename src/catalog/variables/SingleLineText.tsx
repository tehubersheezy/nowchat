import { VariableRow, type VariableComponentProps } from "./VariableRow";

export default function SingleLineText({ variable, value, onChange, error }: VariableComponentProps) {
  return (
    <VariableRow variable={variable} error={error}>
      <input
        id={variable.name}
        type="text"
        className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        value={(value as string) ?? ""}
        maxLength={
          typeof variable.max_length === "number" && variable.max_length > 0
            ? variable.max_length
            : undefined
        }
        onChange={(e) => onChange(e.target.value)}
        required={variable.mandatory}
        readOnly={variable.read_only}
      />
    </VariableRow>
  );
}
