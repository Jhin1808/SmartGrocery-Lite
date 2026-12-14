import { useState } from "react";

function sanitizeImageUrl(u) {
  if (!u) return "";
  const s = String(u).trim();
  if (!s || s.startsWith("<")) return "";
  if (s.startsWith("data:")) {
    const head = s.slice(5, 40).toLowerCase();
    const ok = ["image/png", "image/jpeg", "image/gif", "image/webp"].some((t) => head.startsWith(t));
    return ok ? s : "";
  }
  try {
    const url = new URL(s, window.location.origin);
    const proto = url.protocol.replace(":", "");
    if (["http", "https", "blob"].includes(proto)) return url.href;
  } catch {}
  return "";
}

export default function Avatar({ user, size = 32 }) {
  const [failed, setFailed] = useState("");
  const picture = sanitizeImageUrl(user?.picture);
  const label = (user?.name || user?.email || "").trim();
  const initials = label.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase() || "U";
  const sizeClass = size <= 28 ? "lm-avatar--sm" : size >= 64 ? "lm-avatar--lg" : "lm-avatar--md";

  return (
    <span className={"lm-avatar " + sizeClass}
      style={{ width: size, height: size, background: "#d6eab9", color: "#143b30" }}>
      {picture && failed !== picture
        ? <img src={picture} alt="" onError={() => setFailed(picture)} />
        : initials}
    </span>
  );
}
