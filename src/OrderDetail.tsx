import { useState } from "react";
import { db, date, label, money, rpc, type Row } from "./api";
import { useTable } from "./useTable";
export function OrderDetail({
  order,
  manager,
  close,
  refresh,
}: {
  order: Row;
  manager: boolean;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const {
      rows: profiles,
      hasMore: moreRiders,
      loading: loadingRiders,
      loadMore: loadRiders,
    } = useTable("profiles", "role", "rider"),
    { rows: items } = useTable("order_items", "order_id", order.id),
    { rows: payments } = useTable("payments", "order_id", order.id);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [rider, setRider] = useState(String(order.rider_id ?? "")),
    [reason, setReason] = useState(""),
    [reference, setReference] = useState(""),
    [message, setMessage] = useState("");
  const address = order.address as Record<string, unknown>,
    payment = payments.find((p) => p.order_id === order.id);
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await action();
      await refresh();
      setMessage(typeof result === "string" ? result : "Changes saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : JSON.stringify(e));
    } finally {
      setBusy(false);
    }
  }
  async function refund() {
    const result = await db!.functions.invoke("bachs-refund", {
      body: { order_id: order.id },
    });
    if (result.error) throw result.error;
    if (result.data.manual_required)
      return "Record a manual reimbursement after the customer receives their refund.";
    return "Refund requested. Its status updates after payment processing.";
  }
  return (
    <div className="overlay">
      <section
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-title"
      >
        <div className="drawer-heading">
          <div>
            <p className="eyebrow">Order detail</p>
            <h2 id="order-title">#{order.id.slice(0, 8)}</h2>
          </div>
          <button
            className="secondary"
            onClick={close}
            aria-label="Close order"
          >
            Close
          </button>
        </div>
        <span className={`status ${order.status}`}>{label(order.status)}</span>
        <p className="muted">{date(order.created_at)}</p>
        <h3>Delivery</h3>
        <p>
          <strong>{String(address.name)}</strong>
          <br />
          {String(address.phone)}
          <br />
          {String(address.address)}
        </p>
        <a
          target="_blank"
          rel="noreferrer"
          href={`https://www.google.com/maps/search/?api=1&query=${address.lat},${address.lng}`}
        >
          Open delivery location ↗
        </a>
        <h3>Basket</h3>
        {items
          .filter((i) => i.order_id === order.id)
          .map((i) => (
            <div className="receipt-row" key={i.id}>
              <span>
                {Number(i.quantity)} × {String(i.name)}
              </span>
              <strong>{money(Number(i.quantity) * Number(i.unit_kobo))}</strong>
            </div>
          ))}
        <div className="receipt-row">
          <span>Delivery fee</span>
          <strong>{money(order.fee_kobo)}</strong>
        </div>
        <div className="receipt-row total">
          <span>Total</span>
          <strong>{money(order.total_kobo)}</strong>
        </div>
        <h3>Payment</h3>
        <p>
          {label(order.payment_method)} · {label(order.payment_status)}
        </p>
        {payment && (
          <p className="muted">
            Refund {label(payment.refund_status) || "not requested"}
          </p>
        )}
        {Boolean(order.exception_reason) && (
          <p className="error">{String(order.exception_reason)}</p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {message && <p role="status">{message}</p>}
        <fieldset disabled={busy}>
          <legend>Fulfillment actions</legend>
          {["placed", "preparing", "ready"].includes(String(order.status)) && (
            <>
              <label>
                Assigned rider
                <select
                  value={rider}
                  onChange={(e) => setRider(e.target.value)}
                >
                  <option value="">Choose a rider</option>
                  {profiles
                    .filter((p) => p.role === "rider" && p.active)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {String(p.name) || p.id}
                      </option>
                    ))}
                </select>
              </label>
              {moreRiders && (
                <button
                  className="secondary compact"
                  disabled={loadingRiders}
                  onClick={() => void loadRiders()}
                >
                  Load more rider choices
                </button>
              )}
              <button
                disabled={!rider}
                onClick={() =>
                  void run(() =>
                    rpc("assign_rider", {
                      p_order_id: order.id,
                      p_rider_id: rider,
                    }),
                  )
                }
              >
                Assign rider
              </button>
              <button
                className="danger-button"
                onClick={() => {
                  if (confirm("Cancel this order and release its stock?"))
                    void run(() =>
                      rpc("cancel_order", { p_order_id: order.id }),
                    );
                }}
              >
                Cancel order
              </button>
            </>
          )}
          {String(order.status).includes("exception") && (
            <>
              <label>
                Resolution note
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                />
              </label>
              <div className="actions">
                <button
                  disabled={!reason.trim()}
                  onClick={() =>
                    void run(() =>
                      rpc("resolve_exception", {
                        p_order_id: order.id,
                        p_reason: reason,
                        p_status: "cancelled",
                      }),
                    )
                  }
                >
                  Resolve as cancelled
                </button>
                <button
                  disabled={!reason.trim()}
                  onClick={() =>
                    void run(() =>
                      rpc("resolve_exception", {
                        p_order_id: order.id,
                        p_reason: reason,
                        p_status: "delivered",
                      }),
                    )
                  }
                >
                  Resolve as delivered
                </button>
              </div>
            </>
          )}
          {manager &&
            Boolean(order.cash_collected) &&
            !order.cash_reconciled && (
              <button
                onClick={() => {
                  if (
                    confirm(
                      "Confirm the company has received this rider’s full cash collection?",
                    )
                  )
                    void run(() =>
                      rpc("reconcile_cash", { p_order_id: order.id }),
                    );
                }}
              >
                Reconcile cash collection
              </button>
            )}
          {manager && order.payment_method === "bachs" && (
            <>
              <button className="secondary" onClick={() => void run(refund)}>
                Request full refund
              </button>
              <label>
                Manual reimbursement reference
                <input
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </label>
              <button
                disabled={!reference.trim()}
                onClick={() =>
                  void run(() =>
                    rpc("record_reimbursement", {
                      p_order_id: order.id,
                      p_reference: reference,
                    }),
                  )
                }
              >
                Record reimbursement
              </button>
            </>
          )}
        </fieldset>
      </section>
    </div>
  );
}
