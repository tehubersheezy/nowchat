import { VariableRow, type VariableComponentProps } from "./VariableRow";

const IPV4_REGEX =
  "^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$";

export default function IPAddress({ variable, value, onChange, error }: VariableComponentProps) {
  return (
    <VariableRow variable={variable} error={error}>
      <input
        id={variable.name}
        type="text"
        className="block w-full rounded border border-gray-300 px-2 py-1.5 text-sm font-mono focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        value={(value as string) ?? ""}
        onChange={(e) => onChange(e.target.value)}
        pattern={IPV4_REGEX}
        placeholder="0.0.0.0"
        required={variable.mandatory}
        readOnly={variable.read_only}
      />
    </VariableRow>
  );
}
