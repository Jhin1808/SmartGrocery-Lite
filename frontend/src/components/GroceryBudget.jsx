import { useState } from "react";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = cents => usd.format(cents / 100);
const month = date => date.getFullYear() * 12 + date.getMonth();

function read(key) {
  const data = JSON.parse(localStorage.getItem(key) || "null");
  return data || { limit: 0, receipts: [] };
}

export default function GroceryBudget({ userId, cart, incomplete }) {
  const key = "grocery-budget:" + userId;
  const [data, setData] = useState(() => {
    try { return read(key); } catch { return { limit: 0, receipts: [] }; }
  });
  const [error, setError] = useState(false);
  const [amount, setAmount] = useState("");
  function save(update) {
    try {
      const next = update(read(key));
      localStorage.setItem(key, JSON.stringify(next));
      setData(next);
      setError(false);
      return true;
    } catch {
      setError(true);
      return false;
    }
  }

  const spent = data.receipts.reduce((sum, row) =>
    month(new Date(row.time)) === month(new Date()) ? sum + row.cents : sum, 0);
  const left = data.limit - spent;
  return (
    <details className="trip-budget">
      <summary>Budget & receipts <span>{data.limit
        ? money(Math.abs(left)) + (left < 0 ? " over budget" : " left this month")
        : money(spent) + " this month"}</span></summary>
      <p>Personal to this browser across all lists. Only saved receipts count toward spending.</p>
      <form onSubmit={event => {
        event.preventDefault();
        const limit = Math.round(Number(event.currentTarget.elements.limit.value) * 100);
        save(old => ({ ...old, limit }));
      }}>
        <label>Monthly budget ($)
          <input name="limit" className="form-control" type="number" inputMode="decimal" min="0" max="9999999" step=".01"
            placeholder="No limit" defaultValue={data.limit ? data.limit / 100 : ""} />
        </label>
        <button className="btn btn-secondary">Save budget</button>
      </form>
      {data.limit > 0 && <p>Spent {money(spent)} of {money(data.limit)} this month.</p>}
      <form onSubmit={event => {
        event.preventDefault();
        const receipt = { time: Date.now(), cents: Math.round(Number(amount) * 100) };
        if (save(old => ({ ...old, receipts: [receipt, ...old.receipts] }))) setAmount("");
      }}>
        <label>Receipt total ($)
          <input className="form-control" type="number" min=".01" max="9999999" step=".01" inputMode="decimal"
            required placeholder="After tax" value={amount} onChange={e => setAmount(e.target.value)} />
        </label>
        <button className="btn btn-primary" disabled={!amount}>Log receipt</button>
      </form>
      {cart > 0 && !incomplete && <button type="button" className="btn btn-ghost" onClick={() => setAmount((cart / 100).toFixed(2))}>
        Use pre-tax cart estimate ({money(cart)})
      </button>}
      {error && <p role="alert">Could not save. Check browser storage and try again.</p>}
      {data.receipts.length > 0 && <h3>Spending history</h3>}
      {data.receipts.map(row => (
        <div key={row.time}>
          <time>{new Date(row.time).toLocaleDateString()}</time>
          <strong>{money(row.cents)}</strong>
          <button className="btn btn-ghost" type="button" aria-label={"Remove receipt " + money(row.cents)}
            onClick={() => {
              if (window.confirm("Remove this receipt from your spending history?")) {
                save(old => ({ ...old, receipts: old.receipts.filter(r => r.time !== row.time) }));
              }
            }}>Remove</button>
        </div>
      ))}
    </details>
  );
}
