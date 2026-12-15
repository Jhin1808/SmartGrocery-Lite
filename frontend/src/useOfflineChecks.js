import { useEffect, useState } from "react";
import { safeUpdateItem } from "./apiSafe";

function readQueue(prefix) {
  const rows = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      const row = JSON.parse(localStorage.getItem(key));
      if (row && key === prefix + row.list + ":" + row.id && typeof row.purchased === "boolean") rows.push(row);
    }
  } catch {}
  return rows;
}

export function useOfflineChecks(userId, setItems) {
  const prefix = "trip-check:" + userId + ":";
  const [queue, setQueue] = useState(() => readQueue(prefix));
  const [online, setOnline] = useState(navigator.onLine !== false);
  const [failed, setFailed] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setOnline(navigator.onLine !== false);
      setFailed(false);
      setQueue(readQueue(prefix));
    };
    const storage = e => { if (e.key?.startsWith(prefix)) refresh(); };
    refresh();
    window.addEventListener("storage", storage);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, [prefix]);

  useEffect(() => {
    if (!userId || !online || !queue.length || failed) {
      setSyncing(false);
      return;
    }
    let active = true;
    async function flush() {
      setSyncing(true);
      let error = false;
      for (const row of readQueue(prefix)) {
        if (!active || !navigator.onLine) break;
        const { id, list, purchased } = row;
        const key = prefix + list + ":" + id;
        try {
          const saved = await safeUpdateItem(id, { purchased });
          if (!active) return;
          if (localStorage.getItem(key) === JSON.stringify(row)) {
            localStorage.removeItem(key);
            setItems(old => !old[list] ? old : { ...old, [list]: old[list].map(item =>
              item.id === id ? { ...item, purchased: saved.purchased } : item) });
          }
        } catch { error = true; }
      }
      if (active) {
        setFailed(error);
        setSyncing(false);
        setQueue(readQueue(prefix));
      }
    }
    flush();
    return () => { active = false; };
  }, [prefix, userId, online, queue, failed, setItems]);

  function enqueue(list, id, purchased) {
    if (!userId) throw new Error("Sign in again to save changes.");
    const key = prefix + list + ":" + id;
    localStorage.setItem(key, JSON.stringify({ list, id, purchased }));
    setQueue(readQueue(prefix));
    setOnline(navigator.onLine !== false);
  }

  function discard() {
    for (const row of queue) {
      const key = prefix + row.list + ":" + row.id;
      if (localStorage.getItem(key) === JSON.stringify(row)) localStorage.removeItem(key);
    }
    setQueue(readQueue(prefix));
    setFailed(false);
  }

  return { queue, online, enqueue, syncing: syncing && online && queue.length > 0,
    failed, retry: () => { setFailed(false); setQueue(readQueue(prefix)); }, discard };
}
