import { VariableRow, type VariableComponentProps } from "./VariableRow";

export default function Unsupported({ variable, value }: VariableComponentProps) {
  return (
    <VariableRow variable={variable}>
      <div className="border border-dashed border-amber-400 bg-amber-50 rounded p-2 text-xs text-amber-900">
        <div className="font-mono">display_type: {variable.display_type ?? "(none)"}</div>
        <div className="mt-1">
          Unsupported in v1. Raw value:{" "}
          <code className="font-mono">{JSON.stringify(value) ?? "null"}</code>
        </div>
      </div>
    </VariableRow>
  );
}
