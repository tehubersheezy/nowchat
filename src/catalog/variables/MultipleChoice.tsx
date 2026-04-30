import { VariableRow, type VariableComponentProps } from "./VariableRow";

export default function MultipleChoice({ variable, value, onChange, error }: VariableComponentProps) {
  const choices = variable.choices ?? [];
  return (
    <VariableRow variable={variable} error={error}>
      <div className="space-y-1">
        {choices.map((c) => (
          <label
            key={c.value}
            className={
              "flex items-center gap-2 text-sm " +
              (c.disabled ? "text-gray-400" : "")
            }
          >
            <input
              type="radio"
              name={variable.name}
              value={c.value}
              checked={value === c.value}
              onChange={() => onChange(c.value)}
              disabled={variable.read_only || c.disabled}
            />
            <span>{c.label}</span>
          </label>
        ))}
      </div>
    </VariableRow>
  );
}
