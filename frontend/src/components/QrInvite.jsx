import { useEffect, useState } from "react";
import { createQrInvite, revokeQrInvite } from "../api";

async function renderCode(token) {
  const { QRCodeWriter, BarcodeFormat } = await import("@zxing/library");
  const url = window.location.origin + "/login#join=" + token;
  const bits = new QRCodeWriter().encode(url, BarcodeFormat.QR_CODE, 320, 320, new Map());
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 320;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 320, 320);
  ctx.fillStyle = "black";
  for (let y = 0; y < 320; y++) {
    for (let x = 0; x < 320; x++) {
      if (bits.get(x, y)) ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas.toDataURL();
}

export default function QrInvite({ listId }) {
  const [image, setImage] = useState("");
  const [expires, setExpires] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!expires) return;
    const timer = setTimeout(() => {
      setImage("");
      setMessage("Code expired. Create a new one to invite someone.");
    }, Math.max(0, expires - Date.now()));
    return () => clearTimeout(timer);
  }, [expires]);

  async function change(cancel) {
    setBusy(true);
    setMessage("");
    setImage("");
    setExpires(0);
    try {
      if (cancel) {
        await revokeQrInvite(listId);
        setMessage("Unused code cancelled. Manage existing viewers below.");
      } else {
        const result = await createQrInvite(listId);
        setImage(await renderCode(result.token));
        setExpires(Date.parse(result.expires_at));
      }
    } catch {
      setMessage("Could not confirm the change. Try cancelling the code again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="QR invitation">
      <strong>Invite by QR code</strong>
      <p className="small">Show only to someone you trust. The first signed-in person to accept gets ongoing view access. A new code replaces the previous one.</p>
      {image && <div style={{ textAlign: "center" }}>
        <img src={image} alt="One-time list invitation" width="256" style={{ maxWidth: "100%", height: "auto" }} />
        <p className="small">Scan with a phone camera before {new Date(expires).toLocaleTimeString()}. Closing this window keeps the code active.</p>
      </div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => change(false)}>
          {image ? "Replace code" : "Create 5-minute QR"}
        </button>
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => change(true)}>Cancel code</button>
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
