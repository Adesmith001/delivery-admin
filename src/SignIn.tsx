import { useState } from "react";
import { db } from "./api";
export function SignIn() {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="login">
      <div className="brand">
        Store<span>operations</span>
      </div>
      <section>
        <p className="eyebrow">Company workspace</p>
        <h1>
          Every order.
          <br />
          In good hands.
        </h1>
        <p className="muted">Sign in to manage your store and delivery team.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              const result = await db!.auth.signInWithPassword({
                email,
                password,
              });
              if (result.error) throw result.error;
            } catch (e) {
              setError(e instanceof Error ? e.message : "Sign-in failed.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Email
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
      </section>
      <p className="login-footer">Restaurant · Supermarket · Delivery</p>
    </main>
  );
}
