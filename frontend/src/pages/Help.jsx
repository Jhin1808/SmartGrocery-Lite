import { useState } from "react";
import { Link } from "react-router-dom";

const topics = [
  ["How do I start a list?", "In My lists, type a name and press the plus button. On a phone, tap Switch or create a list to see all your lists.", "/lists", "Open lists"],
  ["Can I paste groceries from Notes?", "Choose Paste list under the item field. Paste the text, review the items and quantities, then add them to your list.", "/lists", "Open lists"],
  ["How do I enter a quantity or date?", "Open Quantity & details while adding an item. To change an existing item, use its pencil button.", "/lists", "Open lists"],
  ["How do I share a list?", "Open a list you own and choose Share. Use the QR code in person, or choose Add by email and select whether the person can edit items or only view them.", "/lists", "Open lists"],
  ["Where did my checked items go?", "Shop mode groups groceries by department. Turn off Hide purchased to see checked items, or exit shop mode to see the full list.", "/lists", "Open lists"],
  ["Can I reuse a list?", "Open List options using the three dots next to the list name, then choose Reuse list. Give the copy a name to start a new trip with unchecked items.", "/lists", "Open lists"],
  ["How do I restock my usual groceries?", "Open Everyday. Save staples in My regulars or use Buy again to pick groceries you’ve checked off. Check the destination list before adding items.", "/everyday", "Open Everyday"],
  ["Where can I check expiry dates?", "Open Use soon in Everyday to review purchased groceries with dates in the next three days or earlier. In any list, use Sort & filter to see expired items.", "/everyday", "Open Everyday"],
  ["How do I change my password?", "Open Account and choose Security. If you forgot your password, use the reset option on the sign-in page.", "/account", "Open account"],
];

export default function Help() {
  const [search, setSearch] = useState("");
  const matches = topics.filter(([q, a]) => (q + " " + a).toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className="lm-container help-page">
      <header className="lm-hero">
        <h1 className="lm-hero__title">Help</h1>
        <p className="lm-hero__subtitle">Find an answer or jump to the page you need.</p>
      </header>
      <input className="form-control" type="search" placeholder="Search help" aria-label="Search help"
        value={search} onChange={event => setSearch(event.target.value)} />
      <section className="lm-card help-topics" aria-label="Common questions">
        {matches.map(([question, answer, path, action]) => (
          <details key={question} name="topic">
            <summary>{question}</summary>
            <p>{answer}</p>
            <Link to={path}>{action} <i className="bi bi-arrow-right" /></Link>
          </details>
        ))}
        {!matches.length && <div role="status">No matching questions. <button className="btn btn-ghost" onClick={() => setSearch("")}>Show all</button></div>}
      </section>
    </div>
  );
}
