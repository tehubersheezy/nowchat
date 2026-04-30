import type { ReactNode } from "react";
import type { CatalogVariable } from "../types";

export type VariableComponentProps = {
  variable: CatalogVariable;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
};

export function VariableRow({
  variable,
  children,
  error,
}: {
  variable: CatalogVariable;
  children: ReactNode;
  error?: string;
}) {
  if (variable.display_type === "Container Start" || variable.display_type === "Rich Text Label") {
    return <div className="my-3">{children}</div>;
  }
  const showLabel = variable.render_label !== false;
  return (
    <div className="my-3">
      {showLabel && (
        <label htmlFor={variable.name} className="block text-sm font-medium text-gray-800 mb-1">
          {variable.label}
          {variable.mandatory && <span className="text-red-600 ml-0.5">*</span>}
        </label>
      )}
      {children}
      {variable.help_text && <p className="text-xs text-gray-500 mt-1">{variable.help_text}</p>}
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}
