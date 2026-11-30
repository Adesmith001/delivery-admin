import { useCallback, useEffect, useId, useState } from "react";
import { db, type Row } from "./api";
export function useTable(
  table: string,
  filterKey?: string,
  filterValue?: string,
) {
  const subscriptionId = useId();
  const [rows, setRows] = useState<Row[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    let query = db!.from(table).select("*");
    if (filterKey && filterValue) query = query.eq(filterKey, filterValue);
    if (["orders", "offers", "audit_events"].includes(table))
      query = query.order("created_at", { ascending: false });
    const { data, error } = await query.limit(500);
    if (error) setError(error.message);
    else {
      setRows(data ?? []);
      setError("");
    }
    setLoading(false);
  }, [table, filterKey, filterValue]);
  useEffect(() => {
    void refresh();
    const channel = db!
      .channel(`ops-${table}-${subscriptionId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => void refresh(),
      )
      .subscribe();
    const timer = setInterval(() => void refresh(), 15000);
    return () => {
      clearInterval(timer);
      void db!.removeChannel(channel);
    };
  }, [table, refresh, subscriptionId]);
  return { rows, error, loading, refresh };
}
