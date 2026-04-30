export type CatalogItem = {
  sys_id: string;
  name: string;
  short_description: string | null;
  description: string | null;
  type: "catalog_item" | "record_producer" | "order_guide" | "content_item" | string;
  catalogs: Array<{ sys_id: string; title: string; active?: boolean }>;
  category: { sys_id: string; title: string } | null;
  categories: Array<{ sys_id: string; title: string }>;
  variables: CatalogVariable[];
  ui_policy?: unknown[];
  client_script?: unknown;
};

export type CatalogVariable = {
  id: string;
  name: string;
  label: string;
  type: number | string;
  display_type: string | null;
  friendly_type?: string;
  mandatory: boolean;
  read_only?: boolean;
  active?: boolean;
  order: number;
  help_text: string | null;
  default_value?: unknown;
  value?: unknown;
  displayvalue?: unknown;
  max_length?: number | string | null;
  attributes?: string;
  /** Reference: target table */
  reference?: string;
  /** List Collector: target table (different field than `reference`) */
  table?: string;
  /** Lookup Select Box: target table */
  lookup_table?: string;
  /** Lookup Select Box: value column (defaults to "sys_id") */
  lookup_value?: string;
  /** Lookup Select Box: display column */
  lookup_label?: string;
  ref_qualifier?: string;
  choices?: Array<{ value: string; label: string; disabled?: boolean }>;
  /** Container Start: child variables nested inside this container. */
  children?: CatalogVariable[];
  /** Container Start: layout hints. */
  containerType?: string;
  columnCount?: number;
  layout?: string;
  containerEndId?: string;
  containerSplitId?: string;
  hasSplit?: boolean;
  render_label?: boolean;
  conversational_label?: string | null;
};

export type ReferenceRow = { sys_id: string; display_value: string };

export type SubmitResult = {
  request_number: string;
  request_id: string;
  table: string;
  sys_id?: string;
};
