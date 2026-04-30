import type { VariableComponentProps } from "./VariableRow";

export default function RichTextLabel({ variable }: VariableComponentProps) {
  // Rich Text Label content lives in default_value (HTML). Render as static markup.
  const html = String(variable.default_value ?? variable.label ?? "");
  return (
    <div
      className="prose prose-sm max-w-none text-gray-700 my-2"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
