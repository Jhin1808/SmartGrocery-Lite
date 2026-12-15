import { fireEvent, render } from "@testing-library/react";
import GroceryIcon, { matchIcon } from "./GroceryIcon";

test.each([
  ["Rice Noodles", "steaming-bowl"], ["Sirloin steak", "cut-of-meat"],
  ["Fish sauce", "jar"], ["Steak sauce", "jar"], ["Oat milk", "glass-of-milk"],
  ["Eggplant noodles", "steaming-bowl"], ["Apples", "red-apple"],
  ["Toilet paper", "roll-of-paper"], ["Laundry detergent", "lotion-bottle"],
  ["Chicken broth", "pot-of-food"], ["Unknown", "basket"],
])("%s matches %s", (name, id) => expect(matchIcon({ name })).toBe(id));

test("uses product photos with a local fallback and manual override", () => {
  const item = { name: "Rice Noodles", product_image_url: "/missing.jpg" };
  const { container, rerender } = render(<GroceryIcon item={item} />);
  fireEvent.error(container.querySelector("img"));
  expect(container.querySelector("use")).toHaveAttribute("href", "/groceries.svg#steaming-bowl");
  rerender(<GroceryIcon item={item} choice="spaghetti" />);
  expect(container.querySelector("use")).toHaveAttribute("href", "/groceries.svg#spaghetti");
});
