import type { VariableComponentProps } from "./VariableRow";

/**
 * Container End is a structural marker that closes the section opened by a
 * preceding Container Start. We render a thin spacer so adjacent containers
 * are visually distinguishable.
 */
export default function ContainerEnd(_: VariableComponentProps) {
  return <div className="my-4" />;
}
