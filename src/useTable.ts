import { useCallback, useEffect, useId, useRef, useState } from "react";
import { db, errorMessage, type Row } from "./api";
const pageSize = 100;
export function useTable(
  table: string,
  filterKey?: string,
  filterValue?: string | string[],
) {
  const subscriptionId = useId(),
    pages = useRef(1),
    version = useRef(0);
  const filterSignature = JSON.stringify(filterValue);
  const [rows, setRows] = useState<Row[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [hasMore, setHasMore] = useState(false);
  const refresh = useCallback(async () => {
    const request = ++version.current;
    setLoading(true);
    try {
      const loaded: Row[] = [];
      let more = false;
      const primaryKey =
        table === "rider_locations"
          ? "rider_id"
          : table === "payments"
            ? "order_id"
            : "id";
      for (let page = 0; page < pages.current; page++) {
        let query = db!.from(table).select("*");
        if (filterKey && filterSignature) {
          const value = JSON.parse(filterSignature);
          query = Array.isArray(value)
            ? query.in(filterKey, value)
            : query.eq(filterKey, value);
        }
        if (["orders", "offers", "audit_events"].includes(table))
          query = query.order("created_at", { ascending: false });
        query = query.order(primaryKey, {
          ascending: !["orders", "offers", "audit_events"].includes(table),
        });
        const result = await query.range(
          page * pageSize,
          (page + 1) * pageSize - 1,
        );
        if (result.error) throw result.error;
        loaded.push(...(result.data ?? []));
        more = result.data?.length === pageSize;
        if (!more) break;
      }
      if (version.current !== request) return;
      setRows([
        ...new Map(loaded.map((row) => [row[primaryKey], row])).values(),
      ]);
      setHasMore(more);
      setError("");
    } catch (error) {
      if (version.current === request) setError(errorMessage(error));
    } finally {
      if (version.current === request) setLoading(false);
    }
  }, [table, filterKey, filterSignature]);
  useEffect(() => {
    pages.current = 1;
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
      version.current++;
      clearInterval(timer);
      void db!.removeChannel(channel);
    };
  }, [table, refresh, subscriptionId]);
  async function loadMore() {
    if (loading || !hasMore) return;
    pages.current++;
    await refresh();
  }
  return { rows, error, loading, refresh, hasMore, loadMore };
}
