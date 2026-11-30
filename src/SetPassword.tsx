import { useState } from "react";
import { db, errorMessage } from "./api";
export function SetPassword() {
  const [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <main className="login">
      <div className="brand">
        Store<span>operations</span>
      </div>
      <section>
        <h1>Set your password</h1>
        <p className="muted">
          Use this password to sign in to your company account.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            if (password !== confirmation) {
              setError("Both passwords must match.");
              return;
            }
            setBusy(true);
            try {
              const result = await db!.auth.updateUser({
                password,
                data: { password_set: true },
              });
              if (result.error) throw result.error;
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            New password
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={12}
              required
            />
          </label>
          <label>
            Confirm password
            <input
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              minLength={12}
              required
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy}>{busy ? "Saving…" : "Save password"}</button>
        </form>
      </section>
    </main>
  );
}
