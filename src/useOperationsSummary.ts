import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, rpc } from "./api";
export type OperationsSummary = {
  open_count: number;
  exception_count: number;
  open_over_40min_count: number;
  unreconciled_cash_kobo: number;
  pending_refund_count: number;
};
export function useOperationsSummary() {
  const [summary, setSummary] = useState<OperationsSummary | null>(null),
    [error, setError] = useState("");
  const mounted = useRef(true);
  const refresh = useCallback(async () => {
    try {
      const result = await rpc("operations_summary", {});
      if (mounted.current) {
        setSummary(result as OperationsSummary);
        setError("");
      }
    } catch (error) {
      if (mounted.current) setError(errorMessage(error));
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => {
      mounted.current = false;
      clearInterval(timer);
    };
  }, [refresh]);
  return { summary, error, refresh };
}
