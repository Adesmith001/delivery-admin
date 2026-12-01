import { useState } from "react";
import { db, label, type Row } from "./api";
import { Orders } from "./Orders";
import { Catalog } from "./Catalog";
import { Team } from "./Team";
import { Activity } from "./Activity";
import { Settings } from "./Settings";
const tabs = [
  "Orders",
  "Products",
  "Categories",
  "Modifiers",
  "Delivery zones",
  "Riders",
  "Team",
  "Audit history",
  "Store settings",
];
export function Workspace({ profile }: { profile: Row }) {
  const [tab, setTab] = useState("Orders");
  const manager = profile.role === "manager";
  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="brand">
          Store<span>operations</span>
        </div>
        <nav aria-label="Operations">
          {tabs
            .filter(
              (t) =>
                manager || ["Orders", "Riders", "Audit history"].includes(t),
            )
            .map((t) => (
              <button
                key={t}
                className={tab === t ? "selected" : ""}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
        </nav>
        <div className="account">
          <strong>{String(profile.name) || "Staff member"}</strong>
          <small>{label(profile.role)}</small>
          <button onClick={() => db!.auth.signOut()}>Sign out</button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <span>Company workspace</span>
          <span className="workspace-status">{label(profile.role)}</span>
        </header>
        {tab === "Orders" ? (
          <Orders manager={manager} />
        ) : tab === "Riders" || tab === "Team" ? (
          <Team ridersOnly={tab === "Riders"} manager={manager} />
        ) : tab === "Store settings" ? (
          <Settings />
        ) : tab === "Audit history" ? (
          <Activity />
        ) : (
          <Catalog key={tab} section={tab} />
        )}
      </main>
    </div>
  );
}
