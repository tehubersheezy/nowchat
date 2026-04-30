import type { ComponentType } from "react";
import type { VariableComponentProps } from "./VariableRow";
import Unsupported from "./Unsupported";
import SingleLineText from "./SingleLineText";
import MultiLineText from "./MultiLineText";
import WideSingleLineText from "./WideSingleLineText";
import Email from "./Email";
import IPAddress from "./IPAddress";
import SelectBox from "./SelectBox";
import MultipleChoice from "./MultipleChoice";
import YesNo from "./YesNo";
import Reference from "./Reference";
import LookupSelectBox from "./LookupSelectBox";
import ListCollector from "./ListCollector";
import DateTime from "./DateTime";
import Duration from "./Duration";
import ContainerStart from "./ContainerStart";
import ContainerEnd from "./ContainerEnd";
import RichTextLabel from "./RichTextLabel";
import RequestedFor from "./RequestedFor";

const registry: Record<string, ComponentType<VariableComponentProps>> = {
  "Single Line Text": SingleLineText,
  "Multi Line Text": MultiLineText,
  "Wide Single Line Text": WideSingleLineText,
  Email,
  "IP Address": IPAddress,
  "Select Box": SelectBox,
  "Multiple Choice": MultipleChoice,
  "Yes / No": YesNo,
  Reference,
  "Lookup Select Box": LookupSelectBox,
  "List Collector": ListCollector,
  "Date/Time": DateTime,
  Duration,
  "Container Start": ContainerStart,
  "Container End": ContainerEnd,
  "Rich Text Label": RichTextLabel,
  "Requested For": RequestedFor,
};

export function resolveVariableComponent(
  displayType: string | null | undefined
): ComponentType<VariableComponentProps> {
  if (!displayType) return Unsupported;
  return registry[displayType] ?? Unsupported;
}
