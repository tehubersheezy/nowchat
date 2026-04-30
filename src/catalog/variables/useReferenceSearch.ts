import { useEffect, useState } from "react";
import { searchReference } from "../api";
import type { ReferenceRow } from "../types";

export function useReferenceSearch(opts: {
  table: string | undefined;
  query: string;
  refQualifier?: string;
  limit?: number;
  delayMs?: number;
}) {
  const [rows, setRows] = useState<ReferenceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { table, query, refQualifier, limit = 10, delayMs = 250 } = opts;

  useEffect(() => {
    if (!table) {
      setRows([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    const t = setTimeout(() => {
      searchReference({ table, query, limit, refQualifier })
        .then((r) => !cancelled && setRows(r))
        .catch((e) => !cancelled && setError(String(e)))
        .finally(() => !cancelled && setLoading(false));
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [table, query, refQualifier, limit, delayMs]);

  return { rows, loading, error };
}
