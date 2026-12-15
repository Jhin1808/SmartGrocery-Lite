import { memo, useState } from "react";
import { department } from "../groceries";

const catalog = [
  ["steaming-bowl", "Noodles", "noodle noodles ramen udon pho vermicelli soba linguine"],
  ["spaghetti", "Pasta", "pasta spaghetti macaroni penne fettuccine rigatoni"],
  ["cooked-rice", "Rice", "rice quinoa"],
  ["cut-of-meat", "Steak", "steak steaks sirloin ribeye beef brisket pork lamb veal chops"],
  ["poultry-leg", "Chicken", "chicken turkey drumsticks wings poultry"],
  ["bacon", "Bacon", "bacon ham"],
  ["fish", "Fish", "salmon cod tuna tilapia fish haddock trout seafood"],
  ["shrimp", "Shrimp", "shrimp prawns prawn"],
  ["crab", "Crab", "crab lobster"],
  ["egg", "Eggs", "egg eggs"],
  ["glass-of-milk", "Milk", "milk oatmilk soymilk cream"],
  ["cheese-wedge", "Cheese", "cheese cheddar mozzarella parmesan gouda feta brie"],
  ["butter", "Butter", "butter margarine"],
  ["bread", "Bread", "bread sourdough loaf toast"],
  ["baguette-bread", "Baguette", "baguette"],
  ["bagel", "Bagel", "bagel bagels"],
  ["croissant", "Croissant", "croissant croissants"],
  ["flatbread", "Flatbread", "tortilla tortillas pita naan flatbread"],
  ["bowl-with-spoon", "Yogurt or cereal", "yogurt yoghurt oats oatmeal cereal granola"],
  ["carrot", "Carrot", "carrot carrots"],
  ["potato", "Potato", "potato potatoes russet"],
  ["tomato", "Tomato", "tomato tomatoes"],
  ["avocado", "Avocado", "avocado avocados guacamole"],
  ["broccoli", "Broccoli", "broccoli"],
  ["cucumber", "Cucumber", "cucumber cucumbers zucchini"],
  ["leafy-green", "Leafy greens", "lettuce spinach kale greens cabbage romaine cilantro parsley basil"],
  ["bell-pepper", "Bell pepper", "peppers pepper capsicum"],
  ["hot-pepper", "Chili", "jalapeno chili chillies"],
  ["garlic", "Garlic", "garlic"],
  ["ginger-root", "Ginger", "ginger"],
  ["onion", "Onion", "onions onion shallot shallots"],
  ["brown-mushroom", "Mushrooms", "mushroom mushrooms"],
  ["ear-of-corn", "Corn", "corn"],
  ["red-apple", "Apple", "apple apples"],
  ["banana", "Banana", "banana bananas"],
  ["lemon", "Lemon", "lemon lemons"],
  ["lime", "Lime", "lime limes"],
  ["tangerine", "Orange", "orange oranges clementine mandarin"],
  ["strawberry", "Strawberry", "strawberries strawberry"],
  ["blueberries", "Blueberries", "blueberry blueberries berries"],
  ["grapes", "Grapes", "grape grapes"],
  ["watermelon", "Watermelon", "watermelon melon"],
  ["pineapple", "Pineapple", "pineapple"],
  ["mango", "Mango", "mango mangoes"],
  ["pear", "Pear", "pear pears"],
  ["peach", "Peach", "peaches peach"],
  ["cherries", "Cherries", "cherry cherries"],
  ["beans", "Beans", "bean beans lentils chickpeas"],
  ["peanuts", "Nuts", "nuts peanut peanuts almonds cashews walnuts"],
  ["jar", "Pantry jar", "sauce salsa jam jelly mayo mayonnaise dressing mustard ketchup pickles oil vinegar syrup"],
  ["salt", "Salt or seasoning", "salt seasoning spices paprika cumin"],
  ["sheaf-of-rice", "Grain", "flour wheat barley"],
  ["honey-pot", "Honey", "honey"],
  ["canned-food", "Canned goods", "canned cans"],
  ["pot-of-food", "Soup", "soup broth stock"],
  ["hot-beverage", "Coffee", "coffee espresso latte"],
  ["teacup-without-handle", "Tea", "tea matcha"],
  ["beverage-box", "Juice", "juice"],
  ["cup-with-straw", "Drink", "soda water cola lemonade drinks"],
  ["ice", "Ice", "ice frozen"],
  ["ice-cream", "Ice cream", "gelato"],
  ["pizza", "Pizza", "pizza"],
  ["cookie", "Cookies", "cookies cookie biscuits crackers"],
  ["chocolate-bar", "Chocolate", "chocolate cocoa"],
  ["popcorn", "Snacks", "popcorn chips crisps snacks"],
  ["roll-of-paper", "Paper roll", "tissue tissues"],
  ["lotion-bottle", "Bottle", "detergent shampoo conditioner lotion"],
  ["soap", "Soap", "soap cleanser"],
  ["toothbrush", "Toothbrush", "toothbrush toothpaste"],
  ["sponge", "Sponge", "sponge sponges"],
  ["basket", "Basket", ""],
];

const aliases = new Map();
const choices = new Map();
for (const [id, label, words] of catalog) {
  choices.set(id, label);
  if (words) for (const word of words.split(" ")) aliases.set(word, id);
}
const sorted = [...choices].sort((a,b) => a[1].localeCompare(b[1]));
const departments = {
  meat: "cut-of-meat", produce: "leafy-green", dairy: "glass-of-milk",
  seafood: "fish", bakery: "bread", frozen: "ice", household: "basket",
  snacks: "popcorn", pantry: "jar", beverages: "cup-with-straw",
};
const phrases = [
  [/\b(?:ice cream|frozen yogurt)\b/, "ice-cream"],
  [/\b(?:toilet paper|paper towels?|bath tissue)\b/, "roll-of-paper"],
  [/\b(?:laundry detergent|dish soap|dishwashing liquid)\b/, "lotion-bottle"],
  [/\b(?:peanut butter|almond butter|steak sauce|fish sauce|soy sauce|olive oil|coconut oil|tomato paste)\b/, "jar"],
  [/\b(?:ground pepper|black pepper|white pepper)\b/, "salt"],
  [/\b(?:noodles?|ramen|udon|vermicelli)\b/, "steaming-bowl"],
  [/\b(?:chicken|beef|vegetable|bone) (?:soup|broth|stock)\b/, "pot-of-food"],
];

export function matchIcon(item) {
  const text = (item.name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[-_]/g, " ");
  for (const [pattern, id] of phrases) if (pattern.test(text)) return id;
  const words = text.match(/[a-z]+/g) || [];
  for (let i = words.length - 1; i >= 0; i--) {
    const id = aliases.get(words[i]);
    if (id) return id;
  }
  return departments[department(item)[0]] || "basket";
}

export function loadChoices(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem("grocery-icons:" + userId) || "{}");
    return Object.fromEntries(Object.entries(saved).filter(([, id]) => choices.has(id)));
  } catch { return {}; }
}

export function IconPicker({ item, value, onChange }) {
  return (
    <label className="icon-picker">
      <GroceryIcon item={item} choice={value} />
      <select className="form-select" aria-label="Grocery icon" value={value || ""}
        onChange={e => onChange(e.target.value)}>
        <option value="">Automatic</option>
        {sorted.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <small>Icon preference on this device</small>
    </label>
  );
}

function GroceryIcon({ item, choice, shop = false }) {
  const [broken, setBroken] = useState(null);
  const url = item.product_image_url;
  if (!choice && url && broken !== url) {
    return <img className={shop ? "lm-shop-card__thumb" : "lm-item__thumb"}
      alt="" src={url} loading="lazy" decoding="async" onError={() => setBroken(url)} />;
  }
  const icon = choices.has(choice) ? choice : matchIcon(item);
  return (
    <span className="grocery-symbol" aria-hidden="true">
      <svg width="36" height="36"><use href={"/groceries.svg#" + icon} /></svg>
    </span>
  );
}

export default memo(GroceryIcon);
