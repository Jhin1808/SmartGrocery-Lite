import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import fs from "fs";
import path from "path";
import EnhancedLists from "./EnhancedLists";
import * as apiSafe from "../apiSafe";

jest.mock("react-router-dom", () => ({ Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a> }), { virtual: true });

jest.mock("./AuthContext", () => ({
  useAuth: () => ({
    user: { id: 1, email: "owner@example.com" },
    logout: jest.fn(),
  }),
}));

jest.mock("../demo", () => ({
  isDemo: () => false,
  subscribeDemo: () => () => {},
}));

jest.mock("../api", () => ({
  FEATURE_CATALOG: false,
}));

jest.mock("../apiSafe", () => ({
  safeGetLists: jest.fn(),
  safeGetItems: jest.fn(),
  safeGetShares: jest.fn(),
  safeAddItem: jest.fn(),
  safeUpdateItem: jest.fn(),
  safeDeleteItem: jest.fn(),
  safeCreateList: jest.fn(),
  safeRenameList: jest.fn(),
  safeDeleteList: jest.fn(),
  safeHideList: jest.fn(),
  safeUnhideList: jest.fn(),
  safeAddShare: jest.fn(),
  safeUpdateShare: jest.fn(),
  safeRevokeShare: jest.fn(),
  safeGetShareLink: jest.fn(),
}));

jest.mock("../components/CategoryBadge", () => ({
  __esModule: true,
  default: () => null,
  categoryColor: () => "#94a3b8",
  categoryIcon: () => "bi-tag",
}));

jest.mock("../components/WeightDisplay", () => () => null);
jest.mock("../components/PriceDisplay", () => () => null);
jest.mock("../components/ItemTypeahead", () => ({ value, onChange }) => (
  <input aria-label="Item name" value={value} onChange={e => onChange(e.target.value)} />
));
jest.mock("../components/BarcodeScanner", () => () => null);

beforeEach(() => {
  jest.clearAllMocks();
  apiSafe.safeGetLists.mockResolvedValue([]);
  apiSafe.safeGetItems.mockResolvedValue([]);
  apiSafe.safeGetShares.mockResolvedValue([]);
  apiSafe.safeGetShareLink.mockResolvedValue("https://example.test/share/1");
});

test("keeps a manually created list visible when the refresh does not include it yet", async () => {
  apiSafe.safeGetLists.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
  apiSafe.safeCreateList.mockResolvedValue({
    id: 42,
    name: "Weekend run",
    owner_id: 1,
    hidden: false,
  });

  render(<EnhancedLists />);

  await screen.findByText("No lists yet");
  fireEvent.change(screen.getByPlaceholderText(/new list/i), {
    target: { value: "Weekend run" },
  });

  const createButton = screen.getByRole("button", { name: /create list/i });
  expect(createButton).toBeEnabled();
  fireEvent.click(createButton);

  await waitFor(() => expect(apiSafe.safeCreateList).toHaveBeenCalledWith("Weekend run"));
  const createdNames = await screen.findAllByText("Weekend run");
  const createdRow = createdNames.map((node) => node.closest(".lm-list__item")).find(Boolean);
  expect(createdRow).toBeInTheDocument();
});

test("keeps sidebar share action and item count in a non-overlapping trailing group", async () => {
  apiSafe.safeGetLists.mockResolvedValueOnce([
    { id: 7, name: "Groceries", owner_id: 1, hidden: false },
  ]);
  apiSafe.safeGetItems.mockResolvedValueOnce([
    { id: 1, name: "Milk", quantity: 1, purchased: false },
    { id: 2, name: "Bread", quantity: 1, purchased: true },
  ]);

  render(<EnhancedLists />);

  const listNames = await screen.findAllByText("Groceries");
  const listRow = listNames.map((node) => node.closest(".lm-list__item")).find(Boolean);
  expect(listRow).not.toBeNull();

  const actions = listRow.querySelector(".lm-list__item-actions");
  expect(actions).not.toBeNull();
  expect(await within(actions).findByText("1")).toBeInTheDocument();
  expect(within(actions).getByLabelText("Share Groceries")).toBeInTheDocument();
});

test("saving access again updates the existing collaborator", async () => {
  const friend = { id: 9, email: "friend@example.com", role: "editor" };
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Groceries", owner_id: 1, hidden: false }]);
  apiSafe.safeGetShares.mockResolvedValue([friend]);
  apiSafe.safeAddShare.mockResolvedValue({ ...friend, role: "viewer" });
  render(<EnhancedLists />);
  fireEvent.click(await screen.findByLabelText("Share Groceries"));
  const modal = within(await screen.findByRole("dialog", { name: "Share Groceries" }));
  await modal.findByText("Can edit items");
  fireEvent.click(modal.getByText("Add by email"));
  fireEvent.change(modal.getByPlaceholderText("friend@example.com"), { target: { value: friend.email } });
  fireEvent.click(modal.getByRole("button", { name: "Save access" }));
  await modal.findByText("View only");
  expect(modal.getAllByText(friend.email)).toHaveLength(1);
  expect(modal.queryByText("Can edit items")).toBeNull();
});

test("keeps sidebar share buttons visible in normal flow instead of overlay positioning", () => {
  const css = fs.readFileSync(path.join(process.cwd(), "src", "theme.css"), "utf8");
  const shareRule = css.match(/\.lm-list__item-share\s*\{([^}]*)\}/)?.[1] || "";

  expect(shareRule).not.toMatch(/position:\s*absolute/);
  expect(shareRule).not.toMatch(/opacity:\s*0\s*;/);
  expect(shareRule).not.toMatch(/pointer-events:\s*none/);
});

test("shopping progress counts purchased items even when they are hidden", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Groceries", owner_id: 1 }]);
  apiSafe.safeGetItems.mockResolvedValue([
    { id: 1, name: "Milk", quantity: 1, purchased: false },
    { id: 2, name: "Bread", quantity: 1, purchased: true },
  ]);
  render(<EnhancedLists />);
  await screen.findByText("Milk");
  fireEvent.click(screen.getByRole("button", { name: /shop mode/i }));
  const milk = screen.getByText("Milk").closest(".lm-shop-card");
  expect(within(milk).getByText("Qty 1")).toBeInTheDocument();
  expect(milk.querySelector(".bi-123")).toBeNull();
  expect(screen.getByText("1 of 2 checked off")).toBeInTheDocument();
  expect(screen.getByRole("progressbar", { name: /shopping progress/i })).toHaveAttribute("aria-valuenow", "50");
  expect(screen.queryByText("Bread")).not.toBeInTheDocument();
});

test("purchase failure restores the item instead of losing it from the list", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Groceries", owner_id: 1 }]);
  apiSafe.safeGetItems.mockResolvedValue([{ id: 1, name: "Milk", quantity: 1, purchased: false }]);
  apiSafe.safeUpdateItem.mockRejectedValue(new Error("Could not save"));
  render(<EnhancedLists />);
  fireEvent.click(await screen.findByRole("button", { name: "Mark purchased: Milk" }));
  await screen.findByText("Could not save");
  expect(screen.getByRole("button", { name: "Mark purchased: Milk" })).toHaveAttribute("aria-pressed", "false");
});

test("an editor can retry only the remaining groceries after a partial import", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Shared", owner_id: 2, shared: true, role: "editor" }]);
  apiSafe.safeAddItem.mockResolvedValueOnce({ id: 8, name: "Milk", quantity: 2 })
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({ id: 9, name: "Bread", quantity: 1 });
  render(<EnhancedLists />);
  fireEvent.click(await screen.findByText("Paste list"));
  fireEvent.change(screen.getByLabelText("Grocery text"), { target: { value: "2 Milk, Bread" } });
  fireEvent.click(screen.getByText("Review items"));
  fireEvent.click(screen.getByText("Add 2 items"));
  await screen.findByText(/Added 1. Check your list/);
  expect(apiSafe.safeAddItem).toHaveBeenNthCalledWith(1, 7, { name: "Milk", quantity: 2, category: "dairy" });
  fireEvent.click(screen.getByRole("button", { name: "Add 1 item" }));
  await screen.findByText("Added 1 item.");
  expect(apiSafe.safeAddItem.mock.calls.map(([, item]) => item.name)).toEqual(["Milk", "Bread", "Bread"]);
});

test("read-only viewers cannot import groceries", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Shared", owner_id: 2, shared: true, role: "viewer" }]);
  apiSafe.safeGetItems.mockResolvedValue([{ id: 1, name: "Bread", quantity: 1 }]);
  render(<EnhancedLists />);
  await screen.findByText("Bread");
  expect(screen.queryByText("Paste list")).not.toBeInTheDocument();
  expect(screen.queryByText("Scan photo")).not.toBeInTheDocument();
});

test("opens the requested list without loading the first list", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 4, name: "First", owner_id: 1 }, { id: 7, name: "Dinner", owner_id: 1 }]);
  apiSafe.safeGetItems.mockResolvedValue([{ id: 10, name: "Sirloin steak", quantity: 1 }]);
  render(<EnhancedLists requestedId={7} />);
  await screen.findByText("Sirloin steak");
  expect(apiSafe.safeGetItems).toHaveBeenCalledTimes(1);
  expect(apiSafe.safeGetItems).toHaveBeenCalledWith(7, { strict: true });
  fireEvent.click(screen.getByText("Sort & filter"));
  expect(screen.getByRole("option", { name: "Meat (1)" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search items"), { target: { value: "coffee" } });
  fireEvent.click(screen.getByText("Clear filters"));
  expect(screen.getByText("Sirloin steak")).toBeInTheDocument();
});

test("does not open a different list for an unavailable link", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 4, name: "First", owner_id: 1 }]);
  render(<EnhancedLists requestedId={7} />);
  await screen.findByText("List unavailable");
  expect(apiSafe.safeGetItems).not.toHaveBeenCalled();
});

test("retries item loads without showing an empty list", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 4, name: "Dinner", owner_id: 1 }]);
  apiSafe.safeGetItems.mockRejectedValueOnce(new Error("Offline")).mockResolvedValue([{ id: 1, name: "Bread", quantity: 1 }]);
  render(<EnhancedLists />);
  fireEvent.click(await screen.findByText("Try again"));
  await screen.findByText("Bread");
});

test("restores the last list in this tab and keeps manual selections separate by user", async () => {
  sessionStorage.setItem("shopping-list:1", "8");
  apiSafe.safeGetLists.mockResolvedValue([{ id: 4, name: "First", owner_id: 1 }, { id: 8, name: "Second", owner_id: 1 }]);
  render(<EnhancedLists />);
  await screen.findByRole("heading", { name: "Second" });
  fireEvent.click(screen.getByRole("button", { name: /^First/ }));
  await waitFor(() => expect(sessionStorage.getItem("shopping-list:1")).toBe("4"));
  expect(sessionStorage.getItem("shopping-list:2")).toBeNull();
});

test("keeps undeleted items visible if clearing a list stops early", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 4, name: "Dinner", owner_id: 1 }]);
  apiSafe.safeGetItems.mockResolvedValue([{ id: 1, name: "Bread", quantity: 1 }, { id: 2, name: "Pears", quantity: 2 }]);
  apiSafe.safeDeleteItem.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("Offline"));
  render(<EnhancedLists />);
  await screen.findByText("Bread");
  fireEvent.click(screen.getByLabelText("List options"));
  fireEvent.click(screen.getByText("Clear all items"));
  expect(apiSafe.safeDeleteItem).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole("dialog")).getByText("Clear all items"));
  await screen.findByText(/Stopped clearing/);
  expect(screen.getByText("Pears")).toBeInTheDocument();
  expect(screen.queryByText("Bread")).toBeNull();
});

test("shop mode can add groceries and estimates the entire list including hidden purchases", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Groceries", owner_id: 1 }]);
  apiSafe.safeGetItems.mockResolvedValue([
    { id: 1, name: "Milk", quantity: 2, price: "2.35", purchased: false },
    { id: 2, name: "Bread", quantity: 3, price: 1.1, purchased: true },
  ]);
  apiSafe.safeAddItem.mockResolvedValueOnce({ id: 3, name: "Tea", quantity: 1, purchased: false });
  render(<EnhancedLists />);
  await screen.findByText("Milk");
  fireEvent.click(screen.getByRole("button", { name: /shop mode/i }));
  expect(screen.getByText("$3.30")).toBeInTheDocument();
  expect(screen.getByText("$4.70")).toBeInTheDocument();
  expect(screen.getByText("$8.00")).toBeInTheDocument();
  const input = screen.getByLabelText("Item name");
  fireEvent.change(input, { target: { value: "Tea" } });
  fireEvent.submit(input.closest("form"));
  await screen.findByText("Tea");
  expect(screen.getByText(/Excludes 1 unpriced item/)).toBeInTheDocument();
  expect(screen.getByText("$8.00")).toBeInTheDocument();
  expect(screen.getByRole("progressbar", { name: /shopping progress/i })).toHaveAttribute("aria-valuenow", "33");
});

test("a duplicate needs confirmation before a second entry is created", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Food", owner_id: 1 }]);
  apiSafe.safeGetItems.mockResolvedValue([{ id: 9, name: "Whole milk", quantity: 2 }]);
  apiSafe.safeAddItem.mockResolvedValueOnce({ id: 10, name: "whole milk", quantity: 1 });
  render(<EnhancedLists />);
  await screen.findByText("Whole milk");
  const input = screen.getByLabelText("Item name");
  fireEvent.change(input, { target: { value: "  whole   MILK " } });
  fireEvent.submit(input.closest("form"));
  expect(apiSafe.safeAddItem).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /add anyway/i }));
  await screen.findByText("whole milk");
  expect(apiSafe.safeAddItem).toHaveBeenCalledTimes(1);
});

test("a receipt updates the personal monthly budget across reloads", async () => {
  localStorage.removeItem("grocery-budget:1");
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Food", owner_id: 1 }]);
  const view = render(<EnhancedLists />);
  fireEvent.click(await screen.findByText(/Budget & receipts/));
  fireEvent.change(screen.getByLabelText(/Monthly budget/), { target: { value: "100" } });
  fireEvent.click(screen.getByText("Save budget"));
  fireEvent.change(screen.getByLabelText(/Receipt total/), { target: { value: "13.21" } });
  fireEvent.click(screen.getByText("Log receipt"));
  expect(screen.getByText("$86.79 left this month")).toBeInTheDocument();
  view.unmount();
  render(<EnhancedLists />);
  await screen.findByText("$86.79 left this month");
  localStorage.removeItem("grocery-budget:1");
});

test("offline checkmarks coalesce and sync after reconnecting", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Food", owner_id: 1 }]);
  apiSafe.safeGetItems.mockResolvedValue([{ id: 9, name: "Milk", quantity: 2, purchased: false }]);
  apiSafe.safeUpdateItem.mockResolvedValue({ id: 9, purchased: true });
  render(<EnhancedLists />);
  const check = await screen.findByRole("button", { name: "Mark purchased: Milk" });
  try {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    fireEvent(window, new Event("offline"));
    fireEvent.click(check);
    fireEvent.click(check);
    fireEvent.click(check);
    expect(check).toHaveAttribute("aria-pressed", "true");
    expect(apiSafe.safeUpdateItem).not.toHaveBeenCalled();
    expect(localStorage.getItem("trip-check:1:7:9")).toBeTruthy();
  } finally {
    delete navigator.onLine;
    fireEvent(window, new Event("online"));
  }
  await waitFor(() => expect(localStorage.getItem("trip-check:1:7:9")).toBeNull());
  expect(apiSafe.safeUpdateItem).toHaveBeenCalledTimes(1);
  expect(apiSafe.safeUpdateItem).toHaveBeenCalledWith(9, { purchased: true });
});

test("recipe weights are not counted as packages or repeated notes", async () => {
  apiSafe.safeGetLists.mockResolvedValue([{ id: 7, name: "Food", owner_id: 1 }]);
  apiSafe.safeGetItems.mockResolvedValue([
    { id: 9, name: "Rice Noodles", quantity: 200, description: "200g Rice Noodles", price: 3.25 },
  ]);
  render(<EnhancedLists />);
  await screen.findByText("Rice Noodles");
  expect(screen.getByText("200 g")).toBeInTheDocument();
  expect(screen.queryByText("200g Rice Noodles")).toBeNull();
  expect(screen.queryByText("Qty 200")).toBeNull();
  expect(screen.queryByText("$650.00")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show rows" }));
  expect(screen.getByText("200 g")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /shop mode/i }));
  expect(screen.getByText("200 g")).toBeInTheDocument();
});
