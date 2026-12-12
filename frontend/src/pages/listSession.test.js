import { createListSession } from "./listSession";

function setup(overrides = {}) {
  let state;
  const api = {
    items: () => [{ id: 1, purchased: false }, { id: 2 }],
    lists: () => [{ id: 7, role: "editor" }],
    edit: (id, changes) => ({ id, ...changes }),
    remove: () => undefined,
    ...overrides,
  };
  const session = createListSession(7, api, next => { state = next; }, () => {});
  return { session, view: () => state, api };
}

const fail = () => { throw new Error("offline"); };

test("failed purchase keeps the last saved checkbox", async () => {
  const { session, view } = setup({ edit: fail });
  await session.refresh();
  expect(await session.edit(1, { purchased: true })).toBe(false);
  expect(view().items[0].purchased).toBe(false);
  expect(Boolean(view().saveError)).toBe(true);
  expect(view().busy).toBe(false);
});

test("clear keeps failed deletions and items added after confirmation opened", async () => {
  const { session, view, api } = setup({ remove: id => { if (id === 2) fail(); } });
  await session.refresh();
  api.items = () => [{ id: 1 }, { id: 2 }, { id: 3 }];
  await session.refresh();
  await session.clear([1, 2]);
  expect(view().items.map(item => item.id)).toEqual([2, 3]);
  expect(Boolean(view().saveError)).toBe(true);
});

test("a delayed read cannot reverse a purchase", async () => {
  const { session, view, api } = setup();
  await session.refresh();
  let resolve;
  api.items = () => new Promise(done => { resolve = done; });
  const read = session.refresh();
  await session.edit(1, { purchased: true });
  resolve([{ id: 1, purchased: false }]);
  await read;
  expect(view().items[0].purchased).toBe(true);
});

test("failed refresh preserves the last list and retry recovers", async () => {
  const { session, view, api } = setup();
  await session.refresh();
  api.items = fail;
  await session.refresh();
  expect(view().items.length).toBe(2);
  expect(Boolean(view().readError)).toBe(true);
  api.items = () => [];
  await session.refresh();
  expect(view().readError).toBe(null);
  expect(view().items).toEqual([]);
});

test("viewer cannot write", async () => {
  let calls = 0;
  const { session } = setup({ lists: () => [{ id: 7, role: "viewer" }], remove: () => calls++ });
  await session.refresh();
  await session.remove(1);
  expect(calls).toBe(0);
});

test("double submission creates one item", async () => {
  let calls = 0;
  const { session, view } = setup({ add: () => ({ id: ++calls + 2 }) });
  await session.refresh();
  await Promise.all([session.add({ name: "Milk" }), session.add({ name: "Milk" })]);
  expect(calls).toBe(1);
  expect(view().items.length).toBe(3);
});

test("revoked access removes previously visible data", async () => {
  const { session, api, view } = setup();
  await session.refresh();
  api.items = async () => { throw Object.assign(new Error(), { status: 403 }); };
  await session.refresh();
  expect(view().items).toEqual([]);
  expect(view().meta).toBe(null);
});
