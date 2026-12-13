import { useState } from "react";
import { acceptQrInvite } from "../api";

const key = "tobuylists.pendingInvite";

export function captureInvite() {
  if (window.location.pathname !== "/login" || !window.location.hash.startsWith("#join=")) return;
  const token = window.location.hash.slice(6);
  window.history.replaceState(null, "", "/login");
  try {
    sessionStorage.removeItem(key);
    if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
      sessionStorage.setItem(key, JSON.stringify({ token, until: Date.now() + 300000 }));
      sessionStorage.removeItem("sg-demo");
    }
  } catch { /* No persistent fallback for invitations. */ }
}

function pending() {
  try {
    const invite = JSON.parse(sessionStorage.getItem(key));
    if (invite?.until > Date.now()) return invite.token;
    sessionStorage.removeItem(key);
  } catch { return null; }
  return null;
}

export default function JoinList({ user, loading, children }) {
  const [token, setToken] = useState(pending);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!token || loading) return children;

  function dismiss() {
    sessionStorage.removeItem(key);
    setToken(null);
  }

  async function join() {
    setBusy(true);
    try {
      const result = await acceptQrInvite(token);
      sessionStorage.removeItem(key);
      window.location.replace("/lists/" + result.list_id);
    } catch (e) {
      setError(e.status === 409 || e.status === 410 ? e.message : "Unable to join. Please try again.");
      setBusy(false);
    }
  }

  return <>
    <section style={{ maxWidth: 460, margin: "32px auto", padding: 24 }} aria-label="List invitation">
      <h2>Grocery list invitation</h2>
      <p>{user ? "Join as a viewer? The owner will see your email address." : "Sign in or create an account below to accept this invitation."}</p>
      {user && <button type="button" className="btn btn-primary" disabled={busy} onClick={join}>Join as viewer</button>}
      <button type="button" className="btn btn-ghost" disabled={busy} onClick={dismiss}>Dismiss</button>
      {error && <p role="alert">{error}</p>}
    </section>
    {!user && children}
  </>;
}
