const KEY = "sg-demo";
const DATA = "tobuylists-guest-v1";
let saved = true;

export function guestView() {
  const data = ensure();
  return {
    selectedId: data.lists.some(list => list.id === data.selectedId) ? data.selectedId : data.lists[0]?.id,
    grouped: Boolean(data.grouped),
  };
}

export function rememberGuestView(selectedId, grouped) {
  Object.assign(ensure(), { selectedId, grouped });
  emit();
}

export function guestSaved() { return saved; }

export function clearGuestLists() {
  localStorage.removeItem(DATA);
  state = buildInitialState();
  emit();
}

const SAMPLE_USER = {
  id: 1,
  name: "Alex Morgan",
  email: "alex@example.com",
  picture: "",
};

const SAMPLE_LISTS = [
  {
    id: 1,
    name: "Weekly groceries",
    hidden: false,
    shared: false,
    role: "owner",
    owner_id: 1,
  },

];


let state = null;
const subscribers = new Set();

function buildInitialState() {
  return { lists: SAMPLE_LISTS.map(list => ({ ...list })), itemsByList: { 1: ["Sirloin steak","Avocados","Sourdough bread","Whole milk","Carrots","Brown rice","Greek yogurt","Rice Noodles"].map((name,i)=>({id:i+1,list_id:1,name,quantity:i===1?3:1,purchased:i===5||i===6,...(i===7?{weight_value:200,weight_unit:"g"}:{})})) }, shares: [] };
}

function restore() {
  try {
    const data = JSON.parse(localStorage.getItem(DATA));
    if (data?.lists?.length && data.lists.every(list => Array.isArray(data.itemsByList[list.id]))) {
      return data;
    }
  } catch { saved = false; }
  return buildInitialState();
}

export function isDemo() {
  try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; }
}

export function enterDemo() {
  sessionStorage.setItem(KEY, "1");
  state = restore();
  emit();
}

export function exitDemo() {
  sessionStorage.removeItem(KEY);
  state = null;
  emit();
}

function emit() {
  if (state) {
    try {
      localStorage.setItem(DATA, JSON.stringify(state));
      saved = true;
    } catch { saved = false; }
  }
  subscribers.forEach((cb) => { try { cb(); } catch {} });
}

export function subscribeDemo(cb) {
  subscribers.add(cb);
  return () => subscribers.delete(cb);
}

function ensure() {
  if (!state) state = restore();
  return state;
}

function uid() {
  return Math.max(0, ...Object.values(ensure().itemsByList).flat().map(item => item.id), ...ensure().shares.map(share => share.id)) + 1;
}

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

// Public read API — returns fresh clones so React re-renders.
export function demoGetLists(includeHidden = false) {
  const s = ensure();
  const arr = includeHidden ? s.lists : s.lists.filter((l) => !l.hidden);
  return clone(arr);
}

export function demoGetItems(listId) {
  const s = ensure();
  return clone(s.itemsByList[listId] || []);
}

export function demoGetShares() {
  const s = ensure();
  return clone(s.shares);
}

export function demoGetUser() {
  return { ...SAMPLE_USER };
}

// Public write API — mutates in-memory state and emits.
export function demoAddItem(listId, patch) {
  const s = ensure();
  const item = {
    id: uid(),
    list_id: listId,
    name: patch.name,
    category: patch.category,
    quantity: Number(patch.quantity || 1),
    weight_value: patch.weight_value,
    weight_unit: patch.weight_unit,
    price: patch.price,
    expiry: patch.expiry || null,
    description: patch.description || "",
    purchased: false,
  };
  s.itemsByList[listId] = [...(s.itemsByList[listId] || []), item];
  emit();
  return clone(item);
}

export function demoUpdateItem(itemId, patch) {
  const s = ensure();
  for (const listId of Object.keys(s.itemsByList)) {
    const arr = s.itemsByList[listId];
    const idx = arr.findIndex((x) => x.id === itemId);
    if (idx >= 0) {
      arr[idx] = { ...arr[idx], ...patch };
      emit();
      return clone(arr[idx]);
    }
  }
  return null;
}

export function demoDeleteItem(itemId) {
  const s = ensure();
  for (const listId of Object.keys(s.itemsByList)) {
    const before = s.itemsByList[listId].length;
    s.itemsByList[listId] = s.itemsByList[listId].filter((x) => x.id !== itemId);
    if (s.itemsByList[listId].length !== before) {
      emit();
      return true;
    }
  }
  return false;
}

export function demoCreateList(name, groceries = []) {
  const s = ensure();
  const id = Math.max(0, ...s.lists.map((l) => l.id)) + 1;
  const list = { id, name, hidden: false, shared: false, role: "owner", owner_id: 1 };
  s.lists = [list, ...s.lists];
  const firstId = uid();
  s.itemsByList[id] = groceries.map(({ name, quantity, category }, index) => ({
    id: firstId + index, list_id: id, name, quantity, category, expiry: null, purchased: false,
  }));
  emit();
  return clone(list);
}

export function demoRenameList(listId, name) {
  const s = ensure();
  const l = s.lists.find((x) => x.id === listId);
  if (l) { l.name = name; emit(); }
  return clone(l);
}

export function demoDeleteList(listId) {
  const s = ensure();
  s.lists = s.lists.filter((l) => l.id !== listId);
  delete s.itemsByList[listId];
  emit();
}

export function demoHideList(listId) {
  const s = ensure();
  const l = s.lists.find((x) => x.id === listId);
  if (l) { l.hidden = true; emit(); }
}

export function demoUnhideList(listId) {
  const s = ensure();
  const l = s.lists.find((x) => x.id === listId);
  if (l) { l.hidden = false; emit(); }
}

export function demoAddShare(email, role) {
  const s = ensure();
  const share = { id: uid(), email, role };
  s.shares = [...s.shares, share];
  emit();
  return clone(share);
}

export function demoUpdateShare(shareId, patch) {
  const s = ensure();
  const sh = s.shares.find((x) => x.id === shareId);
  if (sh) { Object.assign(sh, patch); emit(); return clone(sh); }
  return null;
}

export function demoRevokeShare(shareId) {
  const s = ensure();
  s.shares = s.shares.filter((x) => x.id !== shareId);
  emit();
}

// Build a synthetic shareable link for demo mode. The real backend can swap
// this for a signed token URL.
export function demoGetShareLink(listId) {
  const origin = (typeof window !== "undefined" && window.location && window.location.origin) || "";
  return `${origin}/share/${listId}`;
}
