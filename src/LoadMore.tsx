export function LoadMore({
  count,
  hasMore,
  loading,
  loadMore,
  label = "records",
}: {
  count: number;
  hasMore: boolean;
  loading: boolean;
  loadMore: () => Promise<void>;
  label?: string;
}) {
  return (
    <div className="pagination">
      <p className="muted data-note">
        {count} {label} loaded. Updates refresh automatically.
      </p>
      {hasMore && (
        <button
          className="secondary compact"
          disabled={loading}
          onClick={() => void loadMore()}
        >
          {loading ? "Loading…" : `Load more ${label}`}
        </button>
      )}
    </div>
  );
}
