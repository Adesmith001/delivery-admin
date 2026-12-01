import { useState } from "react";
import { db, errorMessage, type Row } from "./api";
import { useTable } from "./useTable";

function SettingsForm({
  row,
  refresh,
}: {
  row: Row;
  refresh: () => Promise<void>;
}) {
  const [name, setName] = useState(String(row.name));
  const [address, setAddress] = useState(String(row.pickup_address));
  const [lat, setLat] = useState(String(row.pickup_lat));
  const [lng, setLng] = useState(String(row.pickup_lng));
  const [automatic, setAutomatic] = useState(Boolean(row.auto_dispatch));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const result = await db!
        .from("settings")
        .update({
          name: name.trim(),
          pickup_address: address.trim(),
          pickup_lat: Number(lat),
          pickup_lng: Number(lng),
          auto_dispatch: automatic,
        })
        .eq("id", "store")
        .select("id");
      if (result.error) throw result.error;
      if (!result.data?.length)
        throw new Error(
          "Store settings could not be saved. Refresh your access and retry.",
        );
      await refresh();
      setMessage("Store settings saved.");
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={busy}>
        <label>
          Store name
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Pickup address
          <input
            required
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        </label>
        <label>
          Pickup latitude
          <input
            required
            type="number"
            min={-90}
            max={90}
            step="any"
            value={lat}
            onChange={(event) => setLat(event.target.value)}
          />
        </label>
        <label>
          Pickup longitude
          <input
            required
            type="number"
            min={-180}
            max={180}
            step="any"
            value={lng}
            onChange={(event) => setLng(event.target.value)}
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={automatic}
            onChange={(event) => setAutomatic(event.target.checked)}
          />
          Automatic dispatch
        </label>
        <p className="muted">
          When automatic dispatch is disabled, assign ready orders from the
          order queue. Existing accepted deliveries continue.
        </p>
        {!!message && <p role="status">{message}</p>}
        <button>{busy ? "Saving…" : "Save settings"}</button>
      </fieldset>
    </form>
  );
}
export function Settings() {
  const { rows, error, refresh, loading } = useTable("settings");
  const store = rows.find((row) => row.id === "store");
  return (
    <section>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Company configuration</p>
          <h1>Store settings</h1>
        </div>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {store ? (
        <SettingsForm row={store} refresh={refresh} />
      ) : (
        <p>
          {loading
            ? "Loading settings…"
            : "Store settings are unavailable. Apply the backend migrations first."}
        </p>
      )}
    </section>
  );
}
