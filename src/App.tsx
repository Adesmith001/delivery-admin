import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { db, type Row } from "./api";
import { SignIn } from "./SignIn";
import { SetPassword } from "./SetPassword";
import { Workspace } from "./Workspace";
export function App() {
  const [session, setSession] = useState<Session | null>(null),
    [profile, setProfile] = useState<Row | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    if (!db) return;
    db.auth.getSession().then(({ data, error }) => {
      if (error) setError(error.message);
      setSession(data.session);
      setLoading(false);
    });
    const { data } = db.auth.onAuthStateChange((_event, value) => {
      setSession(value);
      setProfile(null);
      setError("");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!session || !db) return;
    let active = true;
    db.from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .single()
      .then(({ data, error }) => {
        if (active) {
          if (error) setError(error.message);
          else setProfile(data);
        }
      });
    return () => {
      active = false;
    };
  }, [session]);
  if (!db)
    return (
      <main className="setup">
        <div className="brand">
          Store<span>operations</span>
        </div>
        <h1>Connect your workspace</h1>
        <p>Configure the company environment to open store operations.</p>
        <ol>
          <li>Deploy the Supabase migrations in this repository.</li>
          <li>
            Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the hosting
            environment.
          </li>
          <li>Invite a manager account and reload the dashboard.</li>
        </ol>
        <p className="muted">Local setup instructions are in README.md.</p>
      </main>
    );
  if (loading)
    return (
      <main className="setup" role="status">
        Opening workspace…
      </main>
    );
  if (!session) return <SignIn />;
  if (error || !profile)
    return (
      <main className="setup">
        <h1>{error ? "Workspace unavailable" : "Checking access…"}</h1>
        {error && <p role="alert">{error}</p>}
        <button onClick={() => db!.auth.signOut()}>Sign out</button>
      </main>
    );
  if (session.user.invited_at && !session.user.user_metadata.password_set)
    return <SetPassword />;
  if (profile.active && profile.role === "rider")
    return (
      <main className="setup">
        <h1>Your rider account is ready</h1>
        <p>
          Open the rider app on your phone and sign in with your email and
          password.
        </p>
        <button onClick={() => db!.auth.signOut()}>Sign out</button>
      </main>
    );
  if (
    !profile.active ||
    !["manager", "dispatcher"].includes(String(profile.role))
  )
    return (
      <main className="setup">
        <h1>Company access required</h1>
        <p>Ask your manager for an active staff account.</p>
        <button onClick={() => db!.auth.signOut()}>Sign out</button>
      </main>
    );
  return <Workspace profile={profile} />;
}
