import { fireEvent, render, screen } from "@testing-library/react";
import DemoLists from "./DemoLists";
import { demoCreateList, demoGetItems, demoUpdateItem, demoAddItem, enterDemo, exitDemo } from "../demo";

const mockNavigate = jest.fn();
const mockLogout = jest.fn(async () => exitDemo());
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate }), { virtual: true });
jest.mock("./AuthContext", () => ({ useAuth: () => ({ logout: mockLogout }) }));

beforeEach(() => { jest.clearAllMocks(); localStorage.clear(); enterDemo();
  for (const name of ["Milk", "Bread", "Eggs"]) demoAddItem(1, { name }); });
afterEach(exitDemo);

test("creates a list and adds/removes groceries, preserving keyboard focus", () => {
  render(<DemoLists />);
  fireEvent.change(screen.getByLabelText("Create a grocery list"), { target: { value: " Saturday " } });
  fireEvent.click(screen.getByRole("button", { name: "Create list" }));
  expect(screen.getByRole("heading", { name: "Saturday" })).toBeInTheDocument();
  expect(screen.getByLabelText("Add a grocery")).toHaveFocus();
  expect(screen.getByText(/Add the first thing/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Add a grocery"), { target: { value: " Apples " } });
  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
  expect(screen.getByText("Apples")).toBeInTheDocument();
  expect(screen.getByLabelText("Add a grocery")).toHaveValue("");
  fireEvent.click(screen.getByRole("button", { name: "Remove Apples" }));
  expect(screen.queryByText("Apples")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Add a grocery")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("Switch list"), { target: { value: "1" } });
  expect(screen.getByText("Milk")).toBeInTheDocument();
  expect(screen.queryByText(/Recipes|Sharing|Shop mode/)).not.toBeInTheDocument();
});

test("does not create blank lists or items, and exits without a backend call", async () => {
  render(<DemoLists />);
  fireEvent.change(screen.getByLabelText("Create a grocery list"), { target: { value: "  " } });
  expect(screen.getByRole("button", { name: "Create list" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Add item" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Exit guest list" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Weekly groceries" })).toBeInTheDocument();
  expect(mockLogout).toHaveBeenCalledTimes(1);
  expect(mockNavigate).toHaveBeenCalledWith("/login", { replace: true });
});

test("crosses groceries off and restores them with a second click, retaining state between lists", () => {
  render(<DemoLists />);
  const milk = screen.getByRole("checkbox", { name: "Milk" });
  expect(milk).not.toBeChecked();
  fireEvent.click(milk);
  expect(milk).toBeChecked();
  expect(screen.getByText("Milk").closest("li")).toHaveClass("is-bought");
  expect(screen.getByRole("status")).toHaveTextContent("Milk crossed off as bought");
  expect(screen.getByText("2 to buy · 1 bought")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Create a grocery list"), { target: { value: "Dinner" } });
  fireEvent.click(screen.getByRole("button", { name: "Create list" }));
  fireEvent.change(screen.getByLabelText("Switch list"), { target: { value: "1" } });
  const savedMilk = screen.getByRole("checkbox", { name: /Milk/ });
  expect(savedMilk).toBeChecked();
  fireEvent.click(savedMilk);
  expect(savedMilk).not.toBeChecked();
  expect(screen.getByText("3 to buy · 0 bought")).toBeInTheDocument();
});

test("new groceries appear after the existing entries and start unchecked", () => {
  render(<DemoLists />);
  fireEvent.change(screen.getByLabelText("Add a grocery"), { target: { value: "Apples" } });
  fireEvent.submit(screen.getByLabelText("Add a grocery").closest("form"));
  expect(screen.getAllByRole("checkbox").map((input) => input.closest("label").querySelector('.simple-demo-item-name').textContent))
    .toEqual(["Milk", "Bread", "Eggs", "Apples"]);
  expect(screen.getByRole("checkbox", { name: "Apples" })).not.toBeChecked();
  expect(screen.getByRole("status")).toHaveTextContent("Added Apples");
});

test("keeping a demo list stages its checked state before leaving for account creation", async () => {
  const originalCrypto = global.crypto;
  Object.defineProperty(global, "crypto", { configurable: true, value: { randomUUID: () => "12345678-1234-4234-8234-123456789000" } });
  try {
    render(<DemoLists />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Milk' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep this list' }));
    await screen.findByRole('heading', { name: 'Make this list yours' });
    expect(mockNavigate).toHaveBeenCalledWith('/login?tab=register&keep_demo=1', { replace: true });
    const saved = JSON.parse(sessionStorage.getItem('sg-demo-transfer'));
    expect(saved.items.find((item) => item.name === 'Milk').purchased).toBe(true);
    expect(saved.name).toBe('Weekly groceries');
  } finally { Object.defineProperty(global, "crypto", { configurable: true, value: originalCrypto }); sessionStorage.clear(); }
});

test("a guest can import, review and reopen a list", async () => {
  const view = render(<DemoLists />);
  fireEvent.click(screen.getByText("Paste list"));
  fireEvent.change(screen.getByLabelText("Grocery text"), { target: { value: "3 Apples\nFrozen pizza" } });
  fireEvent.click(screen.getByText("Review items"));
  fireEvent.click(screen.getByText("Add 2 items"));
  expect(await screen.findByRole("heading", { name: "Produce" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: /Apples/ }));
  view.unmount();
  exitDemo();
  enterDemo();
  render(<DemoLists />);
  expect(screen.getByRole("checkbox", { name: /Apples x3/ })).toBeChecked();
});

test("hiding bought items preserves them for review and undo", () => {
  render(<DemoLists />);
  fireEvent.click(screen.getByText("Milk"));
  fireEvent.click(screen.getByText("Hide bought"));
  expect(screen.queryByText("Milk")).not.toBeInTheDocument();
  expect(screen.getByText(/2 to buy/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Show all items"));
  fireEvent.click(screen.getByText("Milk"));
  expect(screen.getByText(/3 to buy/)).toBeInTheDocument();
});

test("a new trip keeps quantities and independent purchase state", () => {
  const rice = demoAddItem(1, { name: "Rice", quantity: 3, expiry: "2026-01-01" });
  demoUpdateItem(rice.id, { purchased: true });
  const source = demoGetItems(1);
  const trip = demoCreateList("Saturday", source);
  const items = demoGetItems(trip.id);
  expect(items).toHaveLength(source.length);
  expect(items[3]).toMatchObject({ name: "Rice", quantity: 3, purchased: false, expiry: null });
  demoUpdateItem(items[0].id, { purchased: true });
  expect(demoGetItems(1)).toEqual(source);
});
