const departments = [
  ["produce", "Produce", /\b(apples?|avocados?|bananas?|berries|strawberries|blueberries|oranges?|lemons?|limes?|tomato(es)?|onions?|garlic|peppers?|carrots?|broccoli|cilantro|potato(es)?|lettuce|spinach|kale|cucumbers?|grapes?|mushrooms?|pears?|mango(es)?|celery|zucchini|ginger)\b/i],
  ["bakery", "Bakery", /\b(bread|bagels?|buns?|rolls?|croissants?|tortillas?|sourdough|baguettes?)\b/i],
  ["meat", "Meat", /\b(chicken|beef|pork|lamb|turkey|bacon|ham|sausages?|steaks?|sirloin|ribeye|hamburgers?|meat)\b/i],
  ["seafood", "Seafood", /\b(shrimp|salmon|fish|tilapia|cod|crab|prawns?)\b/i],
  ["pantry", "Pantry", /\b(rice|pasta|noodles|spaghetti|flour|salt|sugar|oats|oil|beans|lentils|cereal|sauce|soup|broth|stock|peanut butter|vinegar|honey|canned|tuna)\b/i],
  ["snacks", "Snacks", /\b(chips|cookies|crackers|nuts|popcorn|chocolate)\b/i],
  ["beverages", "Drinks", /\b(juice|water|soda|coffee|tea|seltzer)\b/i],
  ["household", "Household", /\b(paper towels?|toilet paper|detergent|soap|tissues?|trash bags?|shampoo|toothpaste|diapers?|cleaner)\b/i],
  ["dairy", "Dairy & eggs", /\b(milk|eggs?|cheese|yog[h]?urt|butter|cream|cheddar|mozzarella)\b/i],
  ["other", "Other", null],
  ["frozen", "Frozen", /\b(frozen|ice cream|popsicles?|ice cubes?)\b/i],
];

const byKey = new Map(departments.map(entry => [entry[0], entry]));
const matchOrder = ["frozen", "pantry", "household", "produce", "bakery", "meat", "seafood", "snacks", "beverages", "dairy"];

// Older API versions matched "tea" inside "steak".
export function correctSteak(item) {
  if (item?.category !== "beverages.tea" || !/\bsteaks?\b/i.test(item.name) || /\btea\b/i.test(item.name)) return item;
  const category = /\bsteak sauce\b/i.test(item.name) ? "condiments.sauce"
    : /\b(tuna|salmon|fish)\b/i.test(item.name) ? "seafood.fish" : "meat.beef";
  return { ...item, category, subcategory: null };
}

export function department(item) {
  item = correctSteak(item);
  const key = item.category?.split(".")[0];
  const known = departments.find(([id]) => id === ({ eggs: "dairy", condiments: "pantry" }[key] || key));
  if (known) return known;
  const name = item.name;
  for (const id of matchOrder) {
    const entry = byKey.get(id);
    if (entry[2].test(name)) return entry;
  }
  return byKey.get("other");
}

export function groupGroceries(items) {
  const groups = new Map();
  for (const item of items) {
    const [id] = department(item);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  return departments.filter(([id]) => groups.has(id)).map(([id, label]) => ({
    id, label, items: groups.get(id),
  }));
}

export function parseGroceries(text) {
  const rows = [];
  for (const raw of text.split(/[\n;,]+/)) {
    let name = raw.trim().replace(/^(?:[-*•☐□]\s*|\d+[.)]\s+|\[\s*\]\s*)+/u, "").trim();
    if (!name || name === "[ ]" || /^(?:☑|✓|✔|\[x\])/i.test(name)) continue;
    let quantity = 1;
    const end = name.match(/^(.+?)\s+[x×]\s*(\d{1,4})$/i);
    const start = name.match(/^(\d{1,4})(?:\s*[x×]\s*|\s+)(.+)$/i);
    if (end && Number(end[2])) {
      name = end[1];
      quantity = Number(end[2]);
    } else if (start && Number(start[1]) && !/^(?:lbs?|pounds?|oz|kg|g|ml|l|liters?|gal(?:lons?)?|dozen|cups?|packs?|ct)\b|^\d/i.test(start[2])) {
      name = start[2];
      quantity = Number(start[1]);
    }
    rows.push({ name: name.trim(), quantity });
  }
  return rows;
}
