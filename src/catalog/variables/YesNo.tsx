import { VariableRow, type VariableComponentProps } from "./VariableRow";

export default function YesNo({ variable, value, onChange, error }: VariableComponentProps) {
  return (
    <VariableRow variable={variable} error={error}>
      <div className="flex gap-4 text-sm">
        {[
          { v: "yes", l: "Yes" },
          { v: "no", l: "No" },
        ].map((opt) => (
          <label key={opt.v} className="flex items-center gap-2">
            <input
              type="radio"
              name={variable.name}
              value={opt.v}
              checked={value === opt.v}
              onChange={() => onChange(opt.v)}
              disabled={variable.read_only}
            />
            <span>{opt.l}</span>
          </label>
        ))}
      </div>
    </VariableRow>
  );
}
