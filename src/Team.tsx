import { useState } from "react";
import { db, errorMessage, date, label, rpc, type Row } from "./api";
import { useTable } from "./useTable";
import { RiderMap } from "./RiderMap";
import { LoadMore } from "./LoadMore";
export function Team({
  ridersOnly,
  manager,
}: {
  ridersOnly: boolean;
  manager: boolean;
}) {
  const { rows, error, refresh, loading, hasMore, loadMore } = useTable(
    "profiles",
    "role",
    ridersOnly ? "rider" : ["rider", "dispatcher", "manager"],
  );
  const locationData = useTable("rider_locations"),
    riderData = useTable("riders");
  const locations = locationData.rows,
    riders = riderData.rows;
  async function loadTeam() {
    await Promise.all([
      loadMore(),
      locationData.loadMore(),
      riderData.loadMore(),
    ]);
  }
  const [tracked, setTracked] = useState("");
  const [open, setOpen] = useState(false),
    [editing, setEditing] = useState<Row | null>(null),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [phone, setPhone] = useState(""),
    [role, setRole] = useState("rider"),
    [active, setActive] = useState(true),
    [busy, setBusy] = useState(false),
    [actionError, setActionError] = useState("");
  function edit(row: Row | null) {
    setEditing(row);
    setName(String(row?.name ?? ""));
    setEmail("");
    setPhone(String(row?.phone ?? ""));
    setRole(String(row?.role ?? "rider"));
    setActive(row ? Boolean(row.active) : true);
    setActionError("");
    setOpen(true);
  }
  async function save() {
    setBusy(true);
    setActionError("");
    try {
      if (editing)
        await rpc("set_profile", {
          p_user_id: editing.id,
          p_name: name,
          p_phone: phone,
          p_role: role,
          p_active: active,
        });
      else {
        const result = await db!.functions.invoke("staff-invite", {
          body: { email, name, role },
        });
        if (result.error) throw result.error;
      }
      await refresh();
      setOpen(false);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const team = rows.filter((r) =>
    ridersOnly ? r.role === "rider" : r.role !== "customer",
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">People & delivery</p>
          <h1>{ridersOnly ? "Riders" : "Team"}</h1>
          <p className="muted">
            {ridersOnly
              ? "Check availability and each rider’s latest location."
              : "Manage company access and invite your team."}
          </p>
        </div>
        {manager && (
          <button onClick={() => edit(null)}>
            Invite {ridersOnly ? "rider" : "staff member"}
          </button>
        )}
      </div>
      {(error || locationData.error || riderData.error) && (
        <p role="alert" className="error">
          {error || locationData.error || riderData.error}
        </p>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Access</th>
              <th>Availability</th>
              <th>Latest location</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {team.map((person) => {
              const location = locations.find((l) => l.rider_id === person.id),
                rider = riders.find((r) => r.id === person.id);
              const stale =
                location &&
                Date.now() - new Date(String(location.recorded_at)).getTime() >
                  120000;
              return (
                <tr key={person.id}>
                  <td>
                    <strong>{String(person.name) || "Team member"}</strong>
                    <small>{String(person.phone)}</small>
                  </td>
                  <td>
                    {label(person.role)}
                    <small>
                      {person.active ? "Active account" : "Suspended"}
                    </small>
                  </td>
                  <td>
                    {rider ? (
                      <span
                        className={`status ${rider.available ? "delivered" : "cancelled"}`}
                      >
                        {rider.available ? "On duty" : "Off duty"}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {location ? (
                      <>
                        <button
                          className="text-button"
                          onClick={() => setTracked(person.id)}
                        >
                          View on map
                        </button>
                        <small className={stale ? "danger" : ""}>
                          {stale ? "Stale · " : ""}
                          {date(location.recorded_at)}
                        </small>
                      </>
                    ) : (
                      "No position received"
                    )}
                  </td>
                  <td>
                    {manager && (
                      <button
                        className="secondary compact"
                        onClick={() => edit(person)}
                      >
                        Edit access
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!team.length && (
          <div className="empty">
            <h2>No {ridersOnly ? "riders" : "team members"} yet</h2>
            <p>Invite your staff to get started.</p>
          </div>
        )}
      </div>
      {locations
        .filter((l) => l.rider_id === tracked)
        .map((l) => (
          <RiderMap
            key={String(l.rider_id)}
            location={l}
            name={String(rows.find((p) => p.id === tracked)?.name ?? "Rider")}
          />
        ))}
      <LoadMore
        count={team.length}
        hasMore={hasMore || locationData.hasMore || riderData.hasMore}
        loading={loading || locationData.loading || riderData.loading}
        loadMore={loadTeam}
        label={ridersOnly ? "riders" : "team members"}
      />
      {open && (
        <div className="overlay">
          <section
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Team access"
          >
            <div className="drawer-heading">
              <h2>{editing ? "Edit access" : "Invite team member"}</h2>
              <button className="secondary" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <fieldset disabled={busy}>
                <label>
                  Name
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </label>
                {!editing && (
                  <label>
                    Email
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </label>
                )}
                {editing && (
                  <label>
                    Phone
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </label>
                )}
                <label>
                  Role
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    {["rider", "dispatcher", "manager"].map((r) => (
                      <option key={r} value={r}>
                        {label(r)}
                      </option>
                    ))}
                  </select>
                </label>
                {editing && (
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                    />
                    Active account
                  </label>
                )}
                {actionError && (
                  <p className="error" role="alert">
                    {actionError}
                  </p>
                )}
                <button>
                  {busy
                    ? "Saving…"
                    : editing
                      ? "Save access"
                      : "Send invitation"}
                </button>
              </fieldset>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
