import { department } from "../groceries";

const symbols = {
  produce: ["#336a38", "#e2efce", "M12 8c-8-5-12 4-7 11 2 3 5 1 7 1s5 2 7-1c5-7 1-16-7-11Zm0-1c0-3 2-5 6-5-1 4-3 5-6 5Zm0 1L9 4"],
  meat: ["#974237", "#fae3da", "M4 16C1 10 6 3 13 3c6 0 10 5 7 10-2 3-5 2-7 5-3 4-7 3-9-2Zm3-2c-1-3 1-6 4-7m2 3a2 2 0 1 0 4 0 2 2 0 1 0-4 0"],
  seafood: ["#246275", "#daf0f3", "M7 12c4-6 11-6 15 0-4 6-11 6-15 0L2 8v8l5-4Zm9-4c-2 3-2 5 0 8m2-5v.1"],
  dairy: ["#355e8c", "#e1ecfb", "M6 8l3-4V2h7v2l3 4v13H6Zm0 0h13M9 4h7m-2 4v13m0-13 2-4M9 13h2m-2 3h2"],
  bakery: ["#86532a", "#faebcd", "M5 13C0 10 3 4 8 5c2-3 6-3 8 0 5-1 8 5 3 8v7H5ZM9 9l2 3m2-4 2 3"],
  beverages: ["#654981", "#eee4f6", "M5 8h12l-2 13H7ZM4 8h14m-7 5 2-10 6-1M7 15h8"],
  household: ["#406562", "#deede9", "M8 8h8l2 5v8H6v-8Zm2 0V4h4v4M8 4h9l2 2M9 14h6"],
  frozen: ["#29708b", "#def1fa", "M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l3-2-1-4m12 14-1-4 3-2M4 13l3 2-1 4M18 5l-1 4 3 2"],
  pantry: ["#885622", "#f8ebd1", "M6 3h12v4H6Zm1 4v2l-2 3v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7l-2-3V7M5 13h14M5 18h14"],
  snacks: ["#895925", "#fbebd9", "M21 12a9 9 0 1 1-9-9c0 3 2 5 5 5 0 2 2 4 4 4ZM8 10h.5m4 5h.5m-5 1h.5m6-5h.5"],
  other: ["#49645b", "#e4ece7", "M3 9h18l-3 11H6ZM8 9l3-6m5 6-3-6M10 13v3m4-3v3"],
};

const foods = [
  [/\b(noodles?|spaghetti|ramen|udon|linguine|vermicelli)\b/i, "#924115", "#ffedd0",
    "M2 12h20c-1 5-4 8-10 8S3 17 2 12ZM8 22h8M6 12V7q0-2 2-2t2 2v5m3 0V7q0-2-2-2M5 5l16-3M5 7l16-1"],
  [/\b(carrot|carrots)\b/i, "#a8421a", "#ffe2c4",
    "M3 21C2 20 9 6 12 7q4 0 5 5C17 15 4 22 3 21ZM8 12l2 2m1 2 1 1M15 8l1-6m1 7 5-3m-5 5 5 1"],
  [/\b(eggs?)\b/i, "#946027", "#fff1ce",
    "M20 14a8 8 0 1 1-16 0C4 9 8 2 12 2s8 7 8 12ZM8 14q0 3 3 4"],
  [/\b(fish|salmon|tuna|cod)\b/i, "#285c83", "#d9effa",
    "M2 12Q9 2 17 10l5-4v12l-5-4Q9 22 2 12ZM10 7q-3 5 0 10M6 11h.2"],
];

export default function GroceryIcon({ item }) {
  const [key] = department(item);
  const food = foods.find(([pattern]) => pattern.test(item.name));
  const [ink, paper, path] = food ? food.slice(1) : symbols[key] || symbols.other;
  return (
    <span className="grocery-symbol" aria-hidden="true" style={{ background: paper, color: ink }}>
      <svg viewBox="0 0 24 24" width="23" height="23" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path d={path} />
      </svg>
    </span>
  );
}
