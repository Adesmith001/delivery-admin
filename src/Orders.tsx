import { useState } from "react";
import { errorMessage, date, label, money, rpc, type Row } from "./api";
import { useTable } from "./useTable";
import { OrderDetail } from "./OrderDetail";
import { LoadMore } from "./LoadMore";
import { useOperationsSummary } from "./useOperationsSummary";
const pendingRefundStatuses = [
  "refund_required",
  "refund_processing",
  "refund_failed",
  "underpaid",
  "manual_reimbursement",
];
export function Orders({ manager }: { manager: boolean }) {
  const [filter, setFilter] = useState("active"),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<Row | null>(null),
    [actionError, setActionError] = useState("");
  const { rows, error, loading, refresh, hasMore, loadMore } = useTable(
    "orders",
    filter === "refunds" ? "payment_status" : undefined,
    filter === "refunds" ? pendingRefundStatuses : undefined,
  );
  const {
    summary,
    error: summaryError,
    refresh: refreshSummary,
  } = useOperationsSummary();
  async function refreshAll() {
    await Promise.all([refresh(), refreshSummary()]);
  }
  const sorted = [...rows].sort((a, b) =>
    String(b.created_at).localeCompare(String(a.created_at)),
  );
  const active = rows.filter(
    (o) => !["delivered", "cancelled"].includes(String(o.status)),
  );
  const late = active.filter(
    (o) => Date.now() - new Date(String(o.created_at)).getTime() > 40 * 60000,
  );
  const visible = sorted.filter(
    (o) =>
      (filter === "all" ||
        (filter === "active" &&
          !["delivered", "cancelled"].includes(String(o.status))) ||
        (filter === "exceptions" && String(o.status).includes("exception")) ||
        (filter === "over 40 min" && late.includes(o)) ||
        (filter === "refunds" &&
          pendingRefundStatuses.includes(String(o.payment_status))) ||
        (filter === "cash" && o.cash_collected && !o.cash_reconciled)) &&
      JSON.stringify(o).toLowerCase().includes(query.toLowerCase()),
  );
  async function command(name: string, args: Record<string, unknown>) {
    setActionError("");
    try {
      await rpc(name, args);
      await refreshAll();
    } catch (e) {
      setActionError(errorMessage(e));
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Fulfillment desk</p>
          <h1>Orders</h1>
          <p className="muted">
            Follow each order from the kitchen to the doorstep.
          </p>
        </div>
        <button className="secondary" onClick={() => void refreshAll()}>
          Refresh orders
        </button>
      </div>
      <div className="metrics">
        <button onClick={() => setFilter("active")}>
          <span>In progress</span>
          <strong>{summary?.open_count ?? "—"}</strong>
        </button>
        <button onClick={() => setFilter("exceptions")}>
          <span>Need attention</span>
          <strong>{summary?.exception_count ?? "—"}</strong>
        </button>
        <button onClick={() => setFilter("over 40 min")}>
          <span>Open over 40 min</span>
          <strong>{summary?.open_over_40min_count ?? "—"}</strong>
        </button>
        <button onClick={() => setFilter("cash")}>
          <span>Cash to reconcile</span>
          <strong>
            {summary ? money(summary.unreconciled_cash_kobo) : "—"}
          </strong>
        </button>
        <button onClick={() => setFilter("refunds")}>
          <span>Pending refunds</span>
          <strong>{summary?.pending_refund_count ?? "—"}</strong>
        </button>
      </div>
      <div className="toolbar">
        <div className="filters">
          {[
            "active",
            "all",
            "exceptions",
            "over 40 min",
            "cash",
            "refunds",
          ].map((f) => (
            <button
              className={filter === f ? "active" : ""}
              key={f}
              onClick={() => setFilter(f)}
            >
              {label(f)}
            </button>
          ))}
        </div>
        <input
          aria-label="Search orders"
          placeholder="Find an order or customer"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {(error || actionError || summaryError) && (
        <p role="alert" className="error">
          {error || actionError || summaryError}
        </p>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Total</th>
              <th>Placed</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.map((o) => {
              const address = o.address as Record<string, unknown>;
              return (
                <tr key={o.id}>
                  <td>
                    <button
                      className="text-button"
                      onClick={() => setSelected(o)}
                    >
                      #{o.id.slice(0, 8)}
                    </button>
                  </td>
                  <td>
                    <strong>{String(address?.name ?? "Customer")}</strong>
                    <small>{String(address?.phone ?? "")}</small>
                  </td>
                  <td>
                    <span className={`status ${o.status}`}>
                      {label(o.status)}
                    </span>
                    {Boolean(o.exception_reason) && (
                      <small className="danger">
                        {String(o.exception_reason)}
                      </small>
                    )}
                  </td>
                  <td>
                    {label(o.payment_method)}
                    <small>{label(o.payment_status)}</small>
                  </td>
                  <td>{money(o.total_kobo)}</td>
                  <td>{date(o.created_at)}</td>
                  <td>
                    {o.status === "placed" && (
                      <button
                        className="compact"
                        onClick={() =>
                          void command("transition_order", {
                            p_order_id: o.id,
                            p_status: "preparing",
                          })
                        }
                      >
                        Prepare
                      </button>
                    )}
                    {o.status === "preparing" && (
                      <button
                        className="compact"
                        onClick={() =>
                          void command("transition_order", {
                            p_order_id: o.id,
                            p_status: "ready",
                          })
                        }
                      >
                        Ready
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!visible.length && (
          <div className="empty">
            <h2>{loading ? "Loading orders…" : "No orders here yet"}</h2>
            <p>
              {filter === "all"
                ? "Customer orders will appear here when they are placed."
                : "Choose another view or check back when new orders arrive."}
            </p>
          </div>
        )}
      </div>
      <LoadMore
        count={rows.length}
        hasMore={hasMore}
        loading={loading}
        loadMore={loadMore}
        label="orders"
      />
      {selected && (
        <OrderDetail
          order={rows.find((o) => o.id === selected.id) ?? selected}
          manager={manager}
          close={() => setSelected(null)}
          refresh={refreshAll}
        />
      )}
    </>
  );
}
