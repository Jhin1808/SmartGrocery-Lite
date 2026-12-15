import { parseSize, displayItem } from "./itemSize";

test("counts and package sizes stay distinct", () => {
  expect(parseSize("2 x 200g Rice Noodles")).toEqual({
    name: "Rice Noodles", quantity: 2, weight_value: 200, weight_unit: "g",
  });
  expect(parseSize("1.5 L milk").weight_value).toBe(1.5);
  expect(parseSize("200 napkins")).toBeNull();
  const custom = { name: "Rice Noodles", quantity: 2, description: "200g Rice Noodles, thin" };
  expect(displayItem(custom)).toEqual(custom);
  const counted = { name: "Napkins", quantity: 200 };
  expect(displayItem(counted)).toEqual(counted);
});
