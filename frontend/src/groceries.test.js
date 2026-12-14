import { correctSteak, groupGroceries, parseGroceries } from "./groceries";

test("reads phone checklists, counts and weights without duplicating units", () => {
  expect(parseGroceries("- [ ] 2 milk\n[x] oranges\navocados x3, chicken 2 lb; 2 lb rice\n1. Eggs")).toEqual([
    { name: "milk", quantity: 2 }, { name: "avocados", quantity: 3 },
    { name: "chicken 2 lb", quantity: 1 }, { name: "2 lb rice", quantity: 1 },
    { name: "Eggs", quantity: 1 },
  ]);
});

test("explicit categories win, frozen items come last and unknown items remain visible", () => {
  const items = parseGroceries("Frozen berries, eggs, mystery, apples, chicken broth");
  items.push({ name: "bread", category: "frozen.bread" });
  const groups = groupGroceries(items);
  expect(groups.map(g => g.id)).toEqual(["produce", "pantry", "dairy", "other", "frozen"]);
  expect(groups.flatMap(g => g.items)).toHaveLength(items.length);
});

test("checked and blank rows are skipped", () => {
  expect(parseGroceries(" \n[x] eggs\n- [ ] \n")).toEqual([]);
});

test("corrects legacy steak labels without changing saved data or iced tea", () => {
  const steak = { name: "Sirloin steak", category: "beverages.tea" };
  const tea = { name: "Iced tea", category: "beverages.tea" };
  expect(correctSteak(steak).category).toBe("meat.beef");
  expect(steak.category).toBe("beverages.tea");
  expect(correctSteak(tea)).toBe(tea);
  expect(groupGroceries([steak])[0].id).toBe("meat");
});
