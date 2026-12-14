import { useRef, useState } from "react";
import { department, parseGroceries } from "../groceries";
import "./GroceryImport.css";

async function readPhoto(file) {
  if (!file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) {
    throw new Error("Choose a photo under 12 MB.");
  }
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr/tesseract-core-lstm.wasm.js",
    langPath: "/ocr",
    workerBlobURL: false,
    legacyCore: false,
  });
  try {
    const { data } = await worker.recognize(file);
    return data.text.trim();
  } finally {
    await worker.terminate();
  }
}

export default function GroceryImport({ onAdd, existing, onDone, actions }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const photo = useRef(null);
  const working = useRef(false);

  async function scan(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || working.current) return;
    working.current = true;
    setOpen(true);
    setError("");
    setNotice("");
    setBusy("Reading photo on this device...");
    try {
      const text = await readPhoto(file);
      if (!text) throw new Error();
      setDraft(old => [old, text].filter(Boolean).join("\n"));
      setNotice("Check the text below. Handwriting and numbers can be misread.");
    } catch {
      setError("Could not read that photo. Try a clear, well-lit image under 12 MB or paste the text.");
    } finally {
      setBusy("");
      working.current = false;
    }
  }

  function review() {
    const parsed = parseGroceries(draft);
    if (!parsed.length || parsed.length > 100) {
      setError("Enter 1 to 100 unchecked items at a time.");
      return;
    }
    setError("");
    setNotice("");
    setRows(parsed);
  }

  async function save() {
    if (working.current) return;
    working.current = true;
    setError("");
    let added = 0;
    try {
      for (const row of rows) {
        setBusy("Adding " + (added + 1) + " of " + rows.length);
        const [category] = department(row);
        await onAdd({ ...row, category: category === "other" ? undefined : category });
        added++;
      }
      setDraft("");
      setRows([]);
      setOpen(false);
      setNotice("Added " + added + (added === 1 ? " item." : " items."));
      onDone?.();
    } catch {
      const remaining = rows.slice(added);
      setRows(remaining);
      setDraft(remaining.map(row => row.name + " x" + row.quantity).join("\n"));
      setError("Added " + added + ". Check your list before retrying the remaining items.");
    } finally {
      working.current = false;
      setBusy("");
    }
  }

  function remove(index) {
    const remaining = rows.filter((_, i) => i !== index);
    setRows(remaining);
    setDraft(remaining.map(row => row.quantity === 1 ? row.name : row.name + " x" + row.quantity).join("\n"));
  }

  const seen = new Set(existing.map(item => item.name.trim().toLowerCase()));
  return (
    <section className="grocery-import" aria-label="Import groceries">
      <div className="gi-actions">
        {actions}
        <button type="button" aria-expanded={open} disabled={!!busy} onClick={() => { setOpen(!open); setNotice(""); }}>
          <i className="bi bi-clipboard" /> {open ? "Close import" : "Paste list"}
        </button>
        <input hidden ref={photo} type="file" accept="image/*" aria-label="Choose grocery photo" onChange={scan} />
      </div>
      {open && (!rows.length ? (
        <>
          <p>Paste one item per line or separate with commas. For handwriting, select and copy the text from your phone’s photo app first.</p>
          <details style={{ marginBottom: 12 }}>
            <summary>Printed photo import (experimental)</summary>
            <p>Use clear printed English. Handwriting is unreliable. Check every line before adding. Your photo stays on your device.</p>
            <button type="button" disabled={!!busy} onClick={() => photo.current.click()}>Choose printed photo</button>
          </details>
          <textarea aria-label="Grocery text" rows={5} value={draft} disabled={!!busy}
            placeholder={"2 milk\nChicken breast 2 lb\nAvocados x3"} onChange={e => setDraft(e.target.value)} />
          <button type="button" disabled={!!busy || !draft.trim()} onClick={review}>Review items</button>
        </>
      ) : (
        <>
          <p>Review quantities and departments. Repeated items are flagged for you to check.</p>
          {rows.map(({ name, quantity }, index) => {
            const key = name.toLowerCase();
            const duplicate = seen.has(key);
            seen.add(key);
            return <div className="gi-row" key={index}>
              <span>{name} {quantity > 1 && <strong>× {quantity}</strong>}
                <small>{department({ name })[1]}{duplicate && " · Possible duplicate"}</small>
              </span>
              <button type="button" disabled={!!busy} aria-label={"Remove " + name + " from import"}
                onClick={() => remove(index)}>Remove</button>
            </div>;
          })}
          <div className="gi-actions">
            <button type="button" disabled={!!busy} onClick={() => setRows([])}>Edit text</button>
            <button type="button" disabled={!!busy || rows.some(row => row.name.length > 100)} onClick={save}>
              Add {rows.length} {rows.length === 1 ? "item" : "items"}
            </button>
          </div>
          {rows.some(row => row.name.length > 100) && <p>Shorten each item to 100 characters or fewer.</p>}
        </>
      ))}
      {(busy || notice) && <p role="status">{busy || notice}</p>}
      {open && error && <p role="alert">{error}</p>}
    </section>
  );
}
