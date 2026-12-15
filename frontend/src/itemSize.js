const aliases = {
  gram: "g", kilogram: "kg", liter: "l", milliliter: "ml",
  pound: "lb", ounce: "oz", gallon: "gal",
};
const pattern = /^(?:(\d{1,4})\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(grams?|kilograms?|milliliters?|liters?|pounds?|ounces?|gallons?|kg|g|ml|l|lbs?|oz|gal)\s+(.+)$/i;
const key = text => text.trim().replace(/\s+/g, " ").toLowerCase();

export function parseSize(text) {
  const match = text.trim().match(pattern);
  if (!match || !(+match[2] > 0 && +match[2] < 1000000) || match[1] === "0") return null;
  const unit = match[3].toLowerCase().replace(/s$/, "");
  return { name: match[4].trim(), quantity: Number(match[1] || 1),
    weight_value: Number(match[2]), weight_unit: aliases[unit] || unit };
}

export function displayItem(item) {
  if (!item.description || !item.name) return item;
  const note = item.description.trim();
  const size = parseSize(note);
  if (size && key(size.name) === key(item.name) && size.quantity === 1 && !item.weight_value &&
      (Number(item.quantity) === Math.round(size.weight_value) || Number(item.quantity) === 1)) {
    return { ...item, ...size, name: item.name, description: "" };
  }
  if (key(note) === key(item.name)) return { ...item, description: "" };
  return item;
}

export function sizeLabel(item) {
  if (!Number(item.weight_value)) return "";
  const unit = item.weight_unit === "l" ? "L" : item.weight_unit || "";
  return [Number(item.weight_value), unit].filter(Boolean).join(" ");
}
