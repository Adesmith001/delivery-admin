import { date, label } from "./api";
import { useTable } from "./useTable";
import { LoadMore } from "./LoadMore";
export function Activity() {
  const { rows, error, loading, hasMore, loadMore } = useTable("audit_events");
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Accountability</p>
          <h1>Audit history</h1>
          <p className="muted">
            Review recorded changes to orders, money, stock, and access.
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Action</th>
              <th>Record</th>
              <th>Actor</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {[...rows]
              .sort((a, b) => Number(b.id) - Number(a.id))
              .map((row) => (
                <tr key={row.id}>
                  <td>{date(row.created_at)}</td>
                  <td>{label(row.action)}</td>
                  <td className="mono">{String(row.entity_id).slice(0, 12)}</td>
                  <td className="mono">
                    {String(row.actor_id ?? "System").slice(0, 12)}
                  </td>
                  <td>
                    <details>
                      <summary>View detail</summary>
                      <pre>{JSON.stringify(row.details, null, 2)}</pre>
                    </details>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {!rows.length && (
          <div className="empty">
            <h2>No changes recorded yet</h2>
            <p>Changes made by the company appear here.</p>
          </div>
        )}
      </div>
      <LoadMore
        count={rows.length}
        hasMore={hasMore}
        loading={loading}
        loadMore={loadMore}
        label="audit entries"
      />
    </>
  );
}
