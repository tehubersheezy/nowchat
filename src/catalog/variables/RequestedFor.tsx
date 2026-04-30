import Reference from "./Reference";
import type { VariableComponentProps } from "./VariableRow";

/**
 * Requested For is a specialized user-picker variable. The Catalog API doesn't
 * surface a `reference` table for it (it's implicit in the type), so we render
 * it as a Reference combobox with `sys_user` injected as the target table.
 */
export default function RequestedFor(props: VariableComponentProps) {
  return (
    <Reference
      {...props}
      variable={{ ...props.variable, reference: "sys_user" }}
    />
  );
}
