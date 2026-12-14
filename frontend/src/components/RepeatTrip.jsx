import { useRef, useState } from "react";
import { apiCreateList, apiAddItem } from "../api";

export default function RepeatTrip({ items, name, onGuestCopy, disabled }) {
  const dialog = useRef(null);
  const [title, setTitle] = useState("");
  const [progress, setProgress] = useState(null);
  const [failure, setFailure] = useState(null);
  const busy = progress !== null;

  async function copy(event) {
    event.preventDefault();
    if (busy || !title.trim() || disabled || !items.length) return;
    if (onGuestCopy) {
      dialog.current.close();
      onGuestCopy(title.trim());
      return;
    }
    setProgress(0);
    let target;
    let count = 0;
    try {
      const list = await apiCreateList(title.trim());
      if (!list?.id) throw new Error("Missing list");
      target = "/lists/" + list.id;
      for (const { name, quantity, category, subcategory, brand, weight_value, weight_unit, barcode, product_image_url } of items) {
        await apiAddItem(list.id, { name, quantity, category, subcategory, brand, weight_value, weight_unit, barcode, product_image_url, purchased: false });
        setProgress(++count);
      }
      window.location.assign(target);
    } catch {
      setFailure({ target, count });
      setProgress(null);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-outline simple-demo-link" disabled={disabled || busy}
        onClick={() => {
          setTitle(name.replace(/ \(next trip\)$/, "").slice(0, 88) + " (next trip)");
          dialog.current.showModal();
        }}>Reuse list</button>
      <dialog ref={dialog} aria-label="New shopping trip" onCancel={event => { if (busy) event.preventDefault(); }}
        style={{ margin: "auto", width: "min(92vw, 400px)", border: 0, borderRadius: 18, padding: 24, background: "#fffdf7", color: "#203c35", boxShadow: "0 12px 60px #0004" }}>
        <form onSubmit={copy}>
          <h2 style={{ fontSize: 24, color: "inherit" }}>New shopping trip</h2>
          {failure ? <p role="alert">{failure.target
            ? failure.count + " items confirmed. Check the new list for missing groceries."
            : "Couldn’t confirm creation. Check your lists before trying again."}</p> : <>
            <p>Copy all {items.length} groceries with quantities. Checks, prices and expiry dates reset. Your original stays unchanged.</p>
            <label style={{ display: "block" }}>New list name
              <input className="form-control" required maxLength={100} value={title} disabled={busy}
                onChange={event => setTitle(event.target.value)} />
            </label>
            <p style={{ marginTop: 12 }} role="status">{busy ? "Copying " + progress + " of " + items.length + ". Keep this page open." : onGuestCopy ? "Saved in this browser only." : "Only you can access the copy."}</p>
          </>}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
            {failure ? <a href={failure.target || "/lists"}>Review lists</a> :
              <button className="btn btn-primary" type="submit" disabled={disabled || busy || !title.trim()}>Create copy</button>}
            <button className="btn btn-outline simple-demo-link" type="button" disabled={busy}
              onClick={() => { dialog.current.close(); setFailure(null); }}>{failure ? "Close" : "Cancel"}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
