// One session per open list. A read started before a write must never undo it.
export function createListSession(id, api, publish, signIn) {
  let state = { items: [], meta: null, loading: true, busy: false };
  let version = 0;
  let reading = false;
  let closed = false;

  function update(changes) {
    state = { ...state, ...changes };
    if (!closed) publish(state);
  }

  async function refresh() {
    if (closed || reading || state.busy) return;
    reading = true;
    const ticket = version;
    try {
      const [items, lists] = await Promise.all([api.items(id), api.lists(true)]);
      if (closed || ticket !== version) return;
      if (!Array.isArray(items) || !Array.isArray(lists)) throw new Error("Invalid list");
      const meta = lists.find(list => list.id === id);
      if (!meta) throw new Error("Missing list");
      update({ items, meta, loading: false, readError: null });
    } catch (error) {
      if (closed || ticket !== version) return;
      if (error.status === 401) return signIn();
      if ([403, 404].includes(error.status)) {
        update({ items: [], meta: null, loading: false, readError: "This list is unavailable." });
      } else {
        update({ loading: false, readError: "Couldn’t refresh this list. Check your connection and retry." });
      }
    } finally {
      reading = false;
    }
  }

  async function save(operation) {
    if (closed || state.busy || !["owner", "editor"].includes(state.meta?.role)) return false;
    version++;
    update({ busy: true, saveError: null });
    try {
      const items = await operation(state.items);
      update({ items });
      return !closed;
    } catch (error) {
      if (!closed && error.status === 401) signIn();
      update({ saveError: "Couldn’t confirm your changes. Refresh before trying again." });
      return false;
    } finally {
      update({ busy: false });
    }
  }

  return {
    refresh,
    close() { closed = true; },
    add: payload => save(async items => {
      const created = await api.add(id, payload);
      if (!created?.id) throw new Error("Missing item");
      return [created, ...items];
    }),
    edit: (itemId, patch) => save(async items => {
      const saved = await api.edit(itemId, patch);
      if (saved?.id !== itemId) throw new Error("Missing item");
      return items.map(item => item.id === itemId ? saved : item);
    }),
    remove: itemId => save(async items => {
      await api.remove(itemId);
      return items.filter(item => item.id !== itemId);
    }),
    clear: ids => save(async items => {
      const targets = items.filter(item => ids.includes(item.id));
      const results = await Promise.allSettled(targets.map(async item => api.remove(item.id)));
      const removed = new Set(targets.filter((_, index) => results[index].status === "fulfilled").map(item => item.id));
      if (removed.size !== targets.length) {
        update({ saveError: "Some items couldn’t be removed. Refresh to check the remaining items." });
        if (!closed && results.some(result => result.reason?.status === 401)) signIn();
      }
      return items.filter(item => !removed.has(item.id));
    }),
  };
}
