import type { VariableComponentProps } from "./VariableRow";

export default function ContainerStart({ variable }: VariableComponentProps) {
  return (
    <div className="mt-6 border-b border-gray-200 pb-1">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
        {variable.label}
      </h3>
      {variable.help_text && <p className="text-xs text-gray-500 mt-0.5">{variable.help_text}</p>}
    </div>
  );
}
