import GroceryBudget from "../components/GroceryBudget";
import { useOfflineChecks } from "../useOfflineChecks";
import QrInvite from "../components/QrInvite";
import GroceryImport from "../components/GroceryImport";
import { department, groupGroceries } from "../groceries";
import RepeatTrip from "../components/RepeatTrip";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../pages/AuthContext";
import { isDemo, subscribeDemo } from "../demo";
import {
  safeGetLists, safeGetItems, safeGetShares,
  safeAddItem, safeUpdateItem, safeDeleteItem,
  safeCreateList, safeRenameList, safeDeleteList,
  safeHideList, safeUnhideList,
  safeAddShare, safeUpdateShare, safeRevokeShare,
  safeGetShareLink,
} from "../apiSafe";
import { FEATURE_CATALOG } from "../api";
import CategoryBadge from "../components/CategoryBadge";
import GroceryIcon, { IconPicker, loadChoices } from "../components/GroceryIcon";
import { displayItem, parseSize, sizeLabel } from "../itemSize";
import PriceDisplay from "../components/PriceDisplay";
import ItemTypeahead from "../components/ItemTypeahead";
import BarcodeScanner from "../components/BarcodeScanner";

const EMPTY_DRAFT = {
  name: "", quantity: 1, expiry: "", description: "",
  category: null, subcategory: null,
  weight_value: null, weight_unit: null,
  brand: null, barcode: null, product_image_url: null,
  price: null, price_source: "user", store_id: null,
  nutrition_json: null,
};

function productToDraft(p) {
  if (!p) return null;
  // CatalogProductRead exposes price_regular / price_promo from the source.
  // Prefer the promo price when available (better deal), otherwise regular.
  const bestPrice = (p.price_promo != null && p.price_promo > 0)
    ? p.price_promo
    : (p.price_regular ?? p.price ?? null);
  return {
    name: p.name || "",
    category: p.canonical || null,
    subcategory: p.display || null,
    weight_value: p.weight_value ?? null,
    weight_unit: p.weight_unit || null,
    brand: p.brand || null,
    barcode: p.code || p.barcode || null,
    product_image_url: p.image_url || null,
    price: bestPrice,
    price_source: p.source === "kroger" ? "kroger" : (p.source === "off" ? "off" : "user"),
    store_id: p.store_id ?? null,
  };
}

const parseDate = (s) => (s ? new Date(`${s}T00:00:00`) : null);
const daysUntil = (s) => {
  const d = parseDate(s);
  if (!d) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((d - today) / (1000 * 60 * 60 * 24));
};

const ExpiryPill = ({ expiry }) => {
  const n = daysUntil(expiry);
  if (n === null) return null;
  if (n < 0) return <span className="lm-badge lm-badge--danger">Expired</span>;
  if (n === 0) return <span className="lm-badge lm-badge--warning">Today</span>;
  if (n <= 3) return <span className="lm-badge lm-badge--warning">In {n}d</span>;
  return <span className="lm-badge lm-badge--success">In {n}d</span>;
};

const ExpiryDot = ({ expiry }) => {
  const n = daysUntil(expiry);
  if (n === null) return null;
  if (n < 0) return <span className="lm-dot lm-dot--expired" title="Expired" />;
  if (n <= 3) return <span className="lm-dot lm-dot--soon" title="Expiring soon" />;
  return <span className="lm-dot lm-dot--ok" title="Fresh" />;
};

function IconBtn({ icon, label, onClick, disabled, danger, size = "sm" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`btn ${danger ? "btn-ghost-danger" : "btn-ghost"} btn-${size} btn-icon`}
    >
      <i className={`bi ${icon}`} />
    </button>
  );
}

function Modal({ open, onClose, title, children, footer, wide }) {
  useEffect(() => {
    if (!open) return;
    const onEsc = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onEsc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onEsc);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="lm-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={"lm-modal" + (wide ? " lm-modal--wide" : "")} role="dialog" aria-modal="true" aria-label={title}>
        <div className="lm-modal__header">
          <h2 className="lm-modal__title">{title}</h2>
          <button type="button" className="lm-modal__close" onClick={onClose} aria-label="Close">
            <i className="bi bi-x-lg" />
          </button>
        </div>
        <div className="lm-modal__body">{children}</div>
        {footer && <div className="lm-modal__footer">{footer}</div>}
      </div>
    </div>
  );
}

function ConfirmModal({ open, onClose, onConfirm, title, message, confirmLabel = "Delete", danger = true }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className={`btn ${danger ? "btn-danger" : "btn-primary"}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: 14.5, lineHeight: 1.6 }}>{message}</p>
    </Modal>
  );
}

function ShareSheet({
  open, onClose, listName, listId,
  shares, shareEmail, setShareEmail, shareRole, setShareRole,
  shareLink, copied, onCopyLink, onNativeShare,
  onSubmit, busy, canShare,
  showInvites, onToggleInvites,
  onChangeRole, onRevoke,
}) {
  useEffect(() => {
    if (!open) return;
    const onEsc = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onEsc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onEsc);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  const isNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const viewerCount = (shares || []).filter((s) => s.role !== "editor").length;
  const editorCount = (shares || []).filter((s) => s.role === "editor").length;

  return (
    <div
      className="lm-modal-backdrop lm-sheet-backdrop"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="lm-modal lm-sheet" role="dialog" aria-modal="true" aria-label={`Share ${listName}`}>
        <div className="lm-sheet__grab" aria-hidden="true" />
        <div className="lm-modal__header">
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
            <span style={{ width: 36, height: 36, display: "grid", placeItems: "center", borderRadius: 10, background: "var(--color-accent-soft)", color: "var(--color-accent-hover)", flexShrink: 0 }}>
              <i className="bi bi-share-fill" />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 className="lm-modal__title truncate">Share list</h2>
              <p className="truncate" style={{ fontSize: 12.5, color: "var(--text-muted)", margin: "2px 0 0", fontWeight: 500 }}>{listName}</p>
            </div>
          </div>
          <button type="button" className="lm-modal__close" onClick={onClose} aria-label="Close">
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <div className="lm-modal__body" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {canShare && <QrInvite key={listId} listId={listId} />}
          {!canShare && (
            <div className="lm-alert" role="alert" style={{
              padding: "10px 14px", borderRadius: "var(--radius-md)",
              background: "var(--color-accent-soft)",
              border: "1px solid color-mix(in srgb, var(--color-accent) 30%, transparent)",
              fontSize: 13, color: "var(--text)", display: "flex", gap: 10, alignItems: "flex-start",
            }}>
              <i className="bi bi-info-circle" style={{ color: "var(--color-accent-hover)", fontSize: 16, marginTop: 1 }} />
              <span>Only the owner can view or change access. This link works for people who already have access.</span>
            </div>
          )}

          <section>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span className="eyebrow" style={{ fontSize: 11 }}>
                <i className="bi bi-link-45deg" style={{ marginRight: 6 }} /> List link for invited people
              </span>
            </div>
            <div className="lm-share-link">
              <input
                type="text"
                readOnly
                className="form-control lm-share-link__input"
                value={shareLink || "Generating link…"}
                onFocus={(e) => e.target.select()}
                aria-label="Shareable link"
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onCopyLink}
                disabled={!shareLink}
                aria-label="Copy link"
                title="Copy link"
                style={{ height: 44, padding: "0 14px", flexShrink: 0 }}
              >
                <i className={`bi ${copied ? "bi-check2" : "bi-clipboard"}`} />
                <span className="lm-md-show-inline" style={{ marginLeft: 6 }}>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={onNativeShare}
                disabled={!shareLink}
                style={{ width: "100%" }}
              >
                <i className={`bi ${isNativeShare ? "bi-share" : "bi-clipboard"}`} />
                <span style={{ marginLeft: 6 }}>{isNativeShare ? "Share to…" : "Copy link"}</span>
              </button>
              <a
                href={shareLink ? `mailto:?subject=${encodeURIComponent(`Join my "${listName}" list`)}&body=${encodeURIComponent(`Hey! I'm sharing my ToBuyLists list with you: ${shareLink}`)}` : "#"}
                onClick={(e) => { if (!shareLink) e.preventDefault(); }}
                className="btn btn-outline btn-lg"
                style={{ width: "100%", textDecoration: "none" }}
              >
                <i className="bi bi-envelope" />
                <span style={{ marginLeft: 6 }}>Email</span>
              </a>
            </div>
          </section>

          {canShare && <section>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
              <span className="eyebrow" style={{ fontSize: 11 }}>
                <i className="bi bi-people" style={{ marginRight: 6 }} /> People with access
                {shares.length > 0 && (
                  <span style={{ marginLeft: 8, color: "var(--text-muted)", fontWeight: 600 }}>
                    {shares.length} · {editorCount} editor{editorCount === 1 ? "" : "s"} · {viewerCount} viewer{viewerCount === 1 ? "" : "s"}
                  </span>
                )}
              </span>
              <button type="button" className="btn btn-outline btn-sm" onClick={onToggleInvites}>
                <i className={`bi ${showInvites ? "bi-x-lg" : "bi-person-plus"}`} />
                <span style={{ marginLeft: 6 }}>{showInvites ? "Cancel" : "Add by email"}</span>
              </button>
            </div>

            {showInvites && (
              <form onSubmit={onSubmit} className="lm-share-invite" style={{ marginBottom: 12 }}>
                <div className="form-field" style={{ flex: 1, minWidth: 0 }}>
                  <label className="form-label" htmlFor="invite-email">Email</label>
                  <input
                    type="email"
                    className="form-control"
                    placeholder="friend@example.com"
                    id="invite-email"
                    value={shareEmail}
                    onChange={(e) => setShareEmail(e.target.value)}
                    required
                    autoComplete="email"
                    style={{ height: 44 }}
                  />
                </div>
                <div className="form-field" style={{ width: 140 }}>
                  <span className="form-label" id="invite-role">Role</span>
                  <div className="lm-role-toggle" role="group" aria-labelledby="invite-role">
                    <button
                      type="button"
                      className={"lm-role-toggle__btn" + (shareRole === "viewer" ? " is-active" : "")}
                      onClick={() => setShareRole("viewer")}
                      aria-pressed={shareRole === "viewer"}
                    >Viewer</button>
                    <button
                      type="button"
                      className={"lm-role-toggle__btn" + (shareRole === "editor" ? " is-active" : "")}
                      onClick={() => setShareRole("editor")}
                      aria-pressed={shareRole === "editor"}
                    >Editor</button>
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" disabled={busy || !shareEmail.trim()} style={{ height: 44 }}>
                  {busy ? <span className="lm-spinner" /> : <><i className="bi bi-send" /> Save access</>}
                </button>
              </form>
            )}

            {busy && !shares.length ? (
              <span role="status">Loading access…</span>
            ) : shares.length === 0 ? (
              <div className="lm-empty" style={{ padding: "24px 12px" }}>
                <div className="lm-empty__art" style={{ width: 56, height: 56, fontSize: 24 }}><i className="bi bi-people" /></div>
                <p className="lm-empty__title">Just you so far</p>
                <p className="lm-empty__desc">Enter an existing account email to grant access. Send the link separately.</p>
              </div>
            ) : (
              <div className="lm-share-people">
                {shares.map((share) => (
                  <div key={share.id} className="lm-share-person">
                    <div className="lm-avatar lm-avatar--md lm-share-person__avatar">
                      {(share.email || "?")[0].toUpperCase()}
                    </div>
                    <div className="lm-share-person__main">
                      <div className="truncate" style={{ fontSize: 14, fontWeight: 600 }}>{share.email}</div>
                      <div className="lm-share-person__sub">
                        {share.role === "editor" ? "Can edit items" : "View only"}
                      </div>
                    </div>
                    <div className="lm-role-toggle lm-role-toggle--sm" aria-label="Role">
                      <button
                        type="button"
                        className={"lm-role-toggle__btn" + (share.role === "viewer" ? " is-active" : "")}
                        onClick={() => onChangeRole(share, "viewer")}
                        aria-label={`Set ${share.email} as viewer`}
                        aria-pressed={share.role === "viewer"}
                      >Viewer</button>
                      <button
                        type="button"
                        className={"lm-role-toggle__btn" + (share.role === "editor" ? " is-active" : "")}
                        onClick={() => onChangeRole(share, "editor")}
                        aria-label={`Set ${share.email} as editor`}
                        aria-pressed={share.role === "editor"}
                      >Editor</button>
                    </div>
                    <button
                      type="button"
                      className="lm-share-person__remove"
                      onClick={() => onRevoke(share)}
                      aria-label={`Remove ${share.email}`}
                      title="Remove"
                    >
                      <i className="bi bi-x-lg" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>}
        </div>
      </div>
    </div>
  );
}

function Toasts({ items, onDismiss }) {
  return (
    <div className="lm-toast-host" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`lm-toast lm-toast--${t.variant}`}>
          <span className="lm-toast__icon">
            <i
              className={`bi ${
                t.variant === "success" ? "bi-check-lg" :
                t.variant === "danger"  ? "bi-x-lg" :
                t.variant === "warning" ? "bi-exclamation-lg" :
                                          "bi-info-lg"
              }`}
            />
          </span>
          <div className="lm-toast__body">{t.message}</div>
          {t.action && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { onDismiss(t.id); t.action.onClick(); }}>
              {t.action.label}
            </button>
          )}
          <button type="button" className="lm-toast__close" onClick={() => onDismiss(t.id)} aria-label="Dismiss">
            <i className="bi bi-x" />
          </button>
        </div>
      ))}
    </div>
  );
}

function DemoBanner() {
  const { logout } = useAuth();
  if (!isDemo()) return null;
  const exit = async () => { await logout(); window.location.assign("/login"); };
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 16px",
        background: "linear-gradient(90deg, rgba(245, 158, 11, 0.18), rgba(20, 184, 166, 0.18))",
        border: "1px solid color-mix(in srgb, var(--color-accent) 35%, transparent)",
        borderRadius: "var(--radius-md)",
        marginBottom: 20,
        fontSize: 13.5,
        color: "var(--text)",
        fontWeight: 500,
      }}
    >
      <span style={{ width: 28, height: 28, display: "grid", placeItems: "center", borderRadius: 8, background: "var(--color-accent-soft)", color: "var(--color-accent-hover)", flexShrink: 0 }}>
        <i className="bi bi-magic" />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong>Demo mode</strong>
        <span style={{ color: "var(--text-secondary)", marginLeft: 6 }}>
          You're exploring with sample data. Edits are kept in memory only.
        </span>
      </div>
      <button type="button" className="btn btn-secondary btn-sm" onClick={exit}>
        <i className="bi bi-box-arrow-right" /> Exit demo
      </button>
    </div>
  );
}

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function TripEstimate({ items, userId }) {
  let cart = 0;
  let remaining = 0;
  let missing = 0;
  let incomplete = false;
  for (const item of items) {
    const price = String(item.price ?? "").trim();
    if (!price || !Number.isFinite(Number(price)) || Number(price) < 0) {
      missing++;
      if (item.purchased) incomplete = true;
      continue;
    }
    const cents = Math.round(Number(price) * 100) * (item.quantity ?? 1);
    if (item.purchased) cart += cents;
    else remaining += cents;
  }
  return (<>
    {missing < items.length && <section className="trip-estimate" aria-label="Estimated cost before tax" aria-live="polite">
      <div>In cart<strong>{dollars.format(cart / 100)}</strong></div>
      <div>To buy<strong>{dollars.format(remaining / 100)}</strong></div>
      <div>List total<strong>{dollars.format((cart + remaining) / 100)}</strong></div>
      <small>Before tax{missing > 0 && ` · Excludes ${missing} unpriced ${missing === 1 ? "item" : "items"}`}</small>
    </section>}
    {userId && <GroceryBudget key={userId} userId={userId} cart={cart} incomplete={incomplete} />}
  </>);
}

export default function EnhancedLists({ requestedId, onNavigate }) {
  const { user: me } = useAuth();

  const [lists, setLists] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const lastListKey = "shopping-list:" + me?.id;
  const [listPickerOpen, setListPickerOpen] = useState(false);
  const [listQuery, setListQuery] = useState("");
  const [listSort, setListSort] = useState({ key: "name", dir: "asc" });
  const setSortKey = (key) => setListSort((s) => ({ ...s, key }));
  const toggleSortDir = () => setListSort((s) => ({ ...s, dir: s.dir === "asc" ? "desc" : "asc" }));

  const [savedLists, setItemsByList] = useState({});
  const offline = useOfflineChecks(me?.id, setItemsByList);
  const itemsByList = useMemo(() => {
    const result = Object.fromEntries(Object.entries(savedLists).map(([id, rows]) => [id, rows.map(displayItem)]));
    for (const row of offline.queue) {
      if (result[row.list]) result[row.list] = result[row.list].map(item =>
        item.id === row.id ? { ...item, purchased: row.purchased } : item);
    }
    return result;
  }, [savedLists, offline.queue]);
  const [loadError, setLoadError] = useState(false);
  const [itemError, setItemError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [fetching, setFetching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [status, setStatus] = useState("all");
  const [toolsOpen, setToolsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const pendingChecks = useRef(new Set());
  const listRequest = useRef(0);
  const [newListName, setNewListName] = useState("");
  const [creating, setCreating] = useState(false);
  const [drafts, setDrafts] = useState({});
  const [filters, setFilters] = useState({});
  const [sortBy, setSortBy] = useState({});
  const [iconChoices, setIconChoices] = useState(() => loadChoices(me?.id));
  useEffect(() => { setIconChoices(loadChoices(me?.id)); }, [me?.id]);
  const [editing, setEditing] = useState(new Set());
  const [editDrafts, setEditDrafts] = useState({});
  const [showHidden, setShowHidden] = useState(false);
  const [shoppingMode, setShoppingMode] = useState(false);
  const [hidePurchased, setHidePurchased] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [tiles, setTiles] = useState(() => {
    try {
      const view = localStorage.getItem("grocery-view");
      if (view) return view === "cards";
    } catch {}
    return window.innerWidth >= 768;
  });
  const [categoryFilter, setCategoryFilter] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [confirmDel, setConfirmDel] = useState(null);
  const [confirmDelList, setConfirmDelList] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const shareRequest = useRef(0);
  const [shareListId, setShareListId] = useState(null);
  const [shares, setShares] = useState([]);
  const [shareEmail, setShareEmail] = useState("");
  const [shareRole, setShareRole] = useState("viewer");
  const [shareBusy, setShareBusy] = useState(false);
  const [shareLink, setShareLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [shareInvites, setShareInvites] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [removedIds, setRemovedIds] = useState(() => {
    try {
      const raw = localStorage.getItem("sg-removed-lists");
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  });
  const restoreLists = () => {
    setRemovedIds(new Set());
    try { localStorage.removeItem("sg-removed-lists"); } catch {}
  };

  const selectedList = (Array.isArray(lists) ? lists : []).find((l) => l.id === selectedId) || null;
  const isOwner = !!(selectedList && me && selectedList.owner_id === me.id);
  const myRole = selectedList?.role || (isOwner ? "owner" : selectedList?.shared ? "viewer" : "owner");
  const canEdit = isOwner || myRole === "editor";

  const listFilter = listQuery.trim().toLowerCase();
  const visibleLists = useMemo(() => {
    const safeLists = Array.isArray(lists) ? lists : [];
    const base = (showHidden ? safeLists : safeLists.filter((l) => !l.hidden)).filter((l) => !removedIds.has(l.id));
    const filtered = base.filter((l) => l.name.toLowerCase().includes(listFilter));
    const dir = listSort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (listSort.key === "name") return a.name.localeCompare(b.name) * dir;
      if (listSort.key === "created") return (a.id - b.id) * dir;
      return 0;
    });
  }, [lists, listFilter, listSort, showHidden, removedIds]);

  const viewItems = useMemo(() => {
    if (!selectedId) return [];
    const items = Array.isArray(itemsByList[selectedId]) ? itemsByList[selectedId] : [];
    const filterText = (filters[selectedId] || "").trim().toLowerCase();
    const s = sortBy[selectedId] || { key: "name", dir: "asc" };
    let filtered = items.filter((it) => it.name.toLowerCase().includes(filterText));
    if (categoryFilter) filtered = filtered.filter(it => department(it)[0] === categoryFilter);
    if (status === "needed") filtered = filtered.filter(it => !it.purchased);
    if (status === "bought") filtered = filtered.filter(it => it.purchased);
    if (status === "fresh") filtered = filtered.filter(it => (daysUntil(it.expiry) ?? 0) >= 0);
    if (status === "expired") filtered = filtered.filter(it => daysUntil(it.expiry) < 0);
    if (status === "soon") filtered = filtered.filter(it => {
      const days = daysUntil(it.expiry);
      return days !== null && days >= 0 && days <= 3;
    });
    if (shoppingMode && hidePurchased) filtered = filtered.filter((i) => !i.purchased);
    const dir = s.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (s.key === "name") return a.name.localeCompare(b.name) * dir;
      if (s.key === "quantity") return (a.quantity - b.quantity) * dir;
      if (s.key === "expiry") {
        if (!a.expiry || !b.expiry) return Number(!a.expiry) - Number(!b.expiry);
        const da = parseDate(a.expiry)?.getTime() ?? Number.POSITIVE_INFINITY;
        const db = parseDate(b.expiry)?.getTime() ?? Number.POSITIVE_INFINITY;
        return (da - db) * dir;
      }
      return 0;
    });
  }, [selectedId, itemsByList, filters, sortBy, shoppingMode, hidePurchased, categoryFilter, status]);

  const loading = fetching || (selectedId && !itemsByList[selectedId] && !itemError);
  const totalItems = (id) => itemsByList[id]?.length ?? 0;
  const pendingItems = (id) => (itemsByList[id]?.filter((i) => !i.purchased).length ?? 0);
  const selectedItems = itemsByList[selectedId] || [];
  const normalizeName = value => (value || "").normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  const currentDraft = drafts[selectedId];
  const measured = !currentDraft?.weight_value && parseSize(currentDraft?.name || "");
  const draftName = normalizeName(measured?.name || currentDraft?.name);
  const duplicate = draftName && selectedItems.find(item => normalizeName(item.name) === draftName);
  const [confirmedDraft, setConfirmedDraft] = useState(null);
  const purchasedCount = selectedItems.filter((item) => item.purchased).length;
  const expiringSoonCount = selectedItems.filter((item) => {
    const days = daysUntil(item.expiry);
    return days !== null && days >= 0 && days <= 3;
  }).length;
  const shoppingProgress = selectedItems.length ? purchasedCount / selectedItems.length * 100 : 0;
  const setFilter = (listId, v) => setFilters((f) => ({ ...f, [listId]: v }));
  const resetFilters = () => {
    setFilter(selectedId, "");
    setStatus("all");
    setCategoryFilter(null);
  };
  const filtered = !!(filters[selectedId] || categoryFilter || status !== "all");
  const selectList = (id) => {
    setListPickerOpen(false);
    if (id === selectedId) return;
    setSelectedId(id);
    setCategoryFilter(null);
    setStatus("all");
    setFilter(id, "");
    setItemError(false);
    setToolsOpen(false);
    setFiltersOpen(false);
    setShowDetails(false);
    setShoppingMode(false);
    onNavigate?.(id);
  };
  const changeMode = () => {
    resetFilters();
    setFiltersOpen(false);
    setToolsOpen(false);
    setShoppingMode(v => !v);
  };
  const currentSort = sortBy[selectedId] || { key: "name", dir: "asc" };
  const updateDraft = (listId, patch) =>
    setDrafts((d) => ({ ...d, [listId]: { ...EMPTY_DRAFT, ...(d[listId] || {}), ...patch } }));

  const applyProductToDraft = (product) => {
    if (!selectedId || !product) return;
    const fields = productToDraft(product);
    if (!fields) return;
    const next = { ...(drafts[selectedId] || EMPTY_DRAFT), ...fields };
    if (!next.name) next.name = product.name || "";
    setDrafts((d) => ({ ...d, [selectedId]: next }));
    if (fields.category) setShowDetails(true);
    pushToast({ message: `Added details for "${next.name}"`, variant: "success" });
  };

  const pushToast = (toast) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, variant: "success", ...toast }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  };
  const dismissToast = (id) => setToasts((t) => t.filter((x) => x.id !== id));

  const refreshAll = async () => {
    const request = ++listRequest.current;
    setLoadError(false);
    setIsLoading(true);
    try {
      const data = await safeGetLists(showHidden, { strict: true });
      if (request !== listRequest.current) return;
      const available = data.filter(list => !removedIds.has(list.id));
      setLists(data);
      setSelectedId(prev => {
        if (available.some(list => list.id === prev)) return prev;
        if (requestedId !== undefined) return available.find(list => list.id === requestedId)?.id ?? null;
        let recent;
        try { recent = Number(sessionStorage.getItem(lastListKey)); } catch {}
        return available.find(list => list.id === recent)?.id ?? available[0]?.id ?? null;
      });
    } catch {
      if (request === listRequest.current) setLoadError(true);
    } finally {
      if (request === listRequest.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showHidden]);

  useEffect(() => {
    if (!isDemo()) return;
    const unsub = subscribeDemo(() => { refreshAll(); });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showHidden]);

  useEffect(() => {
    if (!selectedId) return;
    let current = true;
    try { sessionStorage.setItem(lastListKey, String(selectedId)); } catch {}
    setFetching(true);
    setItemError(false);
    safeGetItems(selectedId, { strict: true }).then(items => {
      if (current) setItemsByList(m => ({ ...m, [selectedId]: items }));
    }).catch(() => {
      if (current) setItemError(true);
    }).finally(() => {
      if (current) setFetching(false);
    });
    return () => { current = false; };
  }, [selectedId, revision, lastListKey]);

  const onCreateList = async (e) => {
    e.preventDefault();
    const nm = newListName.trim();
    if (!nm || creating) return;
    try {
      setCreating(true);
      const created = await safeCreateList(nm);
      const createdList = created?.id
        ? { hidden: false, owner_id: me?.id, name: nm, ...created }
        : null;
      if (!createdList) throw new Error("Couldn't create list");
      setNewListName("");
      setLists(prev => [createdList, ...prev.filter(list => list.id !== createdList.id)]);
      setListQuery("");
      if (createdList?.id) {
        selectList(createdList.id);
        setItemsByList((m) => ({ ...m, [createdList.id]: m[createdList.id] || [] }));
      }
      pushToast({ message: `Created "${created?.name || nm}"`, variant: "success" });
    } catch (e) {
      pushToast({ message: e.message || "Couldn't create list", variant: "danger" });
    } finally {
      setCreating(false);
    }
  };

  const submitItem = async (e) => {
    e.preventDefault();
    if (!selectedId || !canEdit || adding) return;
    const field = e.currentTarget.querySelector("input");
    const draft = drafts[selectedId] || {};
    const nm = (draft.name || "").trim();
    if (!nm) return;
    if (duplicate && confirmedDraft !== draft) {
      setConfirmedDraft(draft);
      return;
    }
    if (!Number.isInteger(Number(draft.quantity ?? 1)) || Number(draft.quantity ?? 1) < 1) {
      setShowDetails(true);
      pushToast({ message: "Enter a whole quantity of at least 1.", variant: "danger" });
      return;
    }
    try {
      setAdding(true);
      const payload = {
        name: measured?.name || nm,
        quantity: Number(draft.quantity || 1) > 1 ? Number(draft.quantity) : measured?.quantity || 1,
        expiry: draft.expiry ? draft.expiry : null,
        description: draft.description ? draft.description : undefined,
        category: draft.category || undefined,
        subcategory: draft.subcategory || undefined,
        weight_value: measured?.weight_value || (draft.weight_value != null && draft.weight_value !== "" ? Number(draft.weight_value) : undefined),
        weight_unit: measured?.weight_unit || draft.weight_unit || undefined,
        brand: draft.brand || undefined,
        barcode: draft.barcode || undefined,
        product_image_url: draft.product_image_url || undefined,
        price: draft.price != null && draft.price !== "" ? Number(draft.price) : undefined,
        price_source: draft.price != null && draft.price !== "" ? (draft.price_source || "user") : undefined,
        store_id: draft.store_id || undefined,
      };
      const item = await safeAddItem(selectedId, payload);
      setItemsByList((m) => ({ ...m, [selectedId]: [item, ...(m[selectedId] || [])] }));
      setDrafts(d => d[selectedId] === draft ? { ...d, [selectedId]: { ...EMPTY_DRAFT } } : d);
      resetFilters();
      if (field?.isConnected && field.value.trim() === nm) {
        setShowDetails(false);
        field.focus();
      }
    } catch (e) {
      pushToast({ message: e.message || "Couldn't add item", variant: "danger" });
    } finally {
      setAdding(false);
    }
  };

  const askDelete = (item) => setConfirmDel(item);
  const doDelete = async () => {
    const item = confirmDel;
    if (!item) return;
    try {
      await safeDeleteItem(item.id);
      setItemsByList((m) => ({ ...m, [selectedId]: (m[selectedId] || []).filter((i) => i.id !== item.id) }));
      setEditing((s) => { const n = new Set(s); n.delete(item.id); return n; });
      setEditDrafts(({ [item.id]: _, ...rest }) => rest);
      pushToast({ message: `Removed "${item.name}"`, variant: "success" });
    } catch (e) {
      pushToast({ message: e.message || "Couldn't delete item", variant: "danger" });
    } finally { setConfirmDel(null); }
  };

  const startEdit = (it) => {
    setEditing((s) => new Set(s).add(it.id));
    setEditDrafts((d) => ({ ...d, [it.id]: { name: it.name, quantity: it.quantity, expiry: it.expiry || "", description: it.description || "", size: sizeLabel(it), originalSize: sizeLabel(it), icon: iconChoices[it.id] || "" } }));
  };
  const cancelEdit = (id) => {
    setEditing((s) => { const n = new Set(s); n.delete(id); return n; });
    setEditDrafts((d) => { const { [id]: _, ...rest } = d; return rest; });
  };
  const updateEditDraft = (id, patch) => setEditDrafts((d) => ({ ...d, [id]: { ...(d[id] || {}), ...patch } }));
  const saveEdit = async (id) => {
    const draft = editDrafts[id];
    if (!draft.name.trim() || !Number.isInteger(Number(draft.quantity)) || Number(draft.quantity) < 1) {
      pushToast({ message: "Enter a name and a whole quantity of at least 1.", variant: "danger" });
      return;
    }
    const size = parseSize(draft.size.trim() + " item");
    if (draft.size.trim() && !size && draft.size !== draft.originalSize) {
      pushToast({ message: "Enter a size such as 200 g or 1.5 L.", variant: "danger" });
      return;
    }
    const patch = { name: draft.name.trim(), quantity: Number(draft.quantity), expiry: draft.expiry ? draft.expiry : null, description: typeof draft.description === "string" ? draft.description : undefined };
    try {
      if (size || draft.size !== draft.originalSize) {
        patch.weight_value = size?.weight_value ?? null;
        patch.weight_unit = size?.weight_unit ?? null;
      }
      const original = selectedItems.find(item => item.id === id);
      const changed = !original || draft.name.trim() !== original.name || Number(draft.quantity) !== original.quantity ||
        draft.size !== draft.originalSize || draft.description !== (original.description || "") ||
        draft.expiry !== (original.expiry || "");
      const updated = changed ? await safeUpdateItem(id, patch) : original;
      if (draft.icon !== (iconChoices[id] || "")) {
        const next = loadChoices(me?.id);
        if (draft.icon) next[id] = draft.icon;
        else delete next[id];
        setIconChoices(next);
        try { localStorage.setItem("grocery-icons:" + me?.id, JSON.stringify(next)); }
        catch { pushToast({ message: "Icon changed for this session only." }); }
      }
      setItemsByList((m) => ({ ...m, [selectedId]: (m[selectedId] || []).map((x) => (x.id === id ? updated : x)) }));
      cancelEdit(id);
    } catch (e) {
      pushToast({ message: e.message || "Couldn't update item", variant: "danger" });
    }
  };

  const openRename = () => {
    setRenameValue(selectedList?.name || "");
    setRenameOpen(true);
  };
  const submitRename = async (e) => {
    e.preventDefault();
    if (!selectedId) return;
    const newName = renameValue.trim();
    if (!newName || newName === selectedList?.name) {
      setRenameOpen(false);
      return;
    }
    try {
      await safeRenameList(selectedId, newName);
      setLists(prev => prev.map(list => list.id === selectedId ? { ...list, name: newName } : list));
      pushToast({ message: "List renamed", variant: "success" });
      setRenameOpen(false);
    } catch (e) {
      pushToast({ message: e.message || "Couldn't rename list", variant: "danger" });
    }
  };

  const onDeleteList = async () => {
    if (!selectedId) return;
    setConfirmDelList(false);
    try {
      await safeDeleteList(selectedId);
      pushToast({ message: "List deleted", variant: "success" });
      setLists(prev => prev.filter(list => list.id !== selectedId));
      selectList(visibleLists.find(list => list.id !== selectedId)?.id ?? null);
    } catch (e) { pushToast({ message: e.message || "Couldn't delete list", variant: "danger" }); }
  };

  const toggleHiddenSelected = async () => {
    if (!selectedId || isOwner) return;
    try {
      const sel = (Array.isArray(lists) ? lists : []).find((l) => l.id === selectedId);
      if (!sel) return;
      if (sel.hidden) { await safeUnhideList(selectedId); pushToast({ message: "List unhidden", variant: "success" }); }
      else { await safeHideList(selectedId); pushToast({ message: "List hidden", variant: "success" }); }
      setLists(prev => prev.map(list => list.id === selectedId ? { ...list, hidden: !sel.hidden } : list));
      if (!sel.hidden && !showHidden) selectList(null);
    } catch (e) { pushToast({ message: e.message || "Action failed", variant: "danger" }); }
  };

  const togglePurchased = async (item, undo = false) => {
    if (!canEdit || clearing || pendingChecks.current.has(item.id)) return;
    const prev = !!item.purchased;
    const merge = patch => setItemsByList(m => ({
      ...m,
      [selectedId]: (m[selectedId] || []).map(x => x.id === item.id ? { ...x, ...patch } : x),
    }));
    if (offline.syncing) return;
    if (!navigator.onLine || offline.queue.some(row => row.list === selectedId && row.id === item.id)) {
      try {
        offline.enqueue(selectedId, item.id, !prev);
      } catch {
        pushToast({ message: "Unable to save offline. Check browser storage.", variant: "danger" });
      }
      return;
    }
    pendingChecks.current.add(item.id);
    merge({ purchased: !prev });
    try {
      const saved = await safeUpdateItem(item.id, { purchased: !prev });
      merge({ purchased: saved.purchased });
      if (!undo) pushToast({
        message: prev ? "Marked as still needed" : "Checked off " + item.name,
        action: { label: "Undo", onClick: () => togglePurchased({ ...item, purchased: !prev }, true) },
      });
    } catch (err) {
      if (!navigator.onLine) {
        merge({ purchased: prev });
        try { offline.enqueue(selectedId, item.id, !prev); return; } catch {}
      }
      merge({ purchased: prev });
      pushToast({ message: err.message || "Couldn't update", variant: "danger" });
    } finally {
      pendingChecks.current.delete(item.id);
    }
  };

  const clearItems = async () => {
    setConfirmClear(false);
    if (!canEdit || clearing || pendingChecks.current.size) return;
    if (!offline.online || offline.queue.length) return pushToast({ message: "Sync your checkmarks before clearing items." });
    setClearing(true);
    const removed = new Set();
    try {
      for (const item of selectedItems) {
        await safeDeleteItem(item.id);
        removed.add(item.id);
      }
      resetFilters();
      pushToast({ message: "List cleared" });
    } catch {
      pushToast({ message: "Stopped clearing. The remaining items are still listed.", variant: "danger" });
    } finally {
      setItemsByList(m => ({ ...m, [selectedId]: m[selectedId].filter(item => !removed.has(item.id)) }));
      setClearing(false);
    }
  };

  const openShare = async (listId) => {
    if (listId) return pushToast({ message: "Sharing is disabled for sample lists." });
    const id = listId || selectedId;
    if (!id) return;
    const requestId = ++shareRequest.current;
    const owner = !!me && lists.find((list) => list.id === id)?.owner_id === me?.id;
    setShares([]);
    setShareBusy(true);
    setShareLink("");
    setShareListId(id);
    setShareOpen(true);
    setCopied(false);
    setShareInvites(false);
    try {
      const [data, link] = await Promise.all([
        owner ? safeGetShares(id) : [],
        safeGetShareLink(id).catch(() => ""),
      ]);
      if (requestId !== shareRequest.current) return;
      setShares(Array.isArray(data) ? data : []);
      setShareLink(link || "");
    } catch (e) {
      if (requestId !== shareRequest.current) return;
      setShareOpen(false);
      pushToast({ message: e.message || "Failed to load shares", variant: "danger" });
    } finally {
      if (requestId === shareRequest.current) setShareBusy(false);
    }
  };

  const closeShare = () => {
    shareRequest.current++;
    setShareBusy(false);
    setShareOpen(false);
    setShareListId(null);
    setShareEmail("");
    setShareRole("viewer");
    setShareInvites(false);
    setCopied(false);
  };

  const copyLink = async () => {
    if (!shareLink) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareLink);
      } else {
        const ta = document.createElement("textarea");
        ta.value = shareLink;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      pushToast({ message: "Couldn't copy link", variant: "danger" });
    }
  };

  const nativeShare = async () => {
    if (!shareLink) return;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: shareListName,
          text: `Join my "${shareListName}" list on ToBuyLists`,
          url: shareLink,
        });
      } catch (err) {
        if (err && err.name !== "AbortError") {
          pushToast({ message: err.message || "Share cancelled", variant: "warning" });
        }
      }
    } else {
      copyLink();
    }
  };

  const addShare = async (e) => {
    e.preventDefault();
    if (shareBusy || !shareEmail.trim() || !shareListId) return;
    const requestId = shareRequest.current;
    setShareBusy(true);
    try {
      const added = await safeAddShare(shareListId, { email: shareEmail.trim(), role: shareRole });
      if (requestId !== shareRequest.current) return;
      setShares((current) => current.some((share) => share.id === added.id)
        ? current.map((share) => share.id === added.id ? added : share)
        : [...current, added]);
      setShareEmail(""); setShareRole("viewer");
      pushToast({ message: `Access saved for ${added.email}`, variant: "success" });
    } catch (e) { pushToast({ message: e.message || "Couldn't share", variant: "danger" }); }
    finally { if (requestId === shareRequest.current) setShareBusy(false); }
  };

  const changeRole = async (share, role) => {
    if (!shareListId) return;
    try {
      const updated = await safeUpdateShare(shareListId, share.id, { role });
      setShares((s) => s.map((x) => (x.id === share.id ? updated : x)));
    } catch (e) { pushToast({ message: e.message || "Couldn't update role", variant: "danger" }); }
  };

  const revoke = async (share) => {
    if (!shareListId) return;
    try {
      await safeRevokeShare(shareListId, share.id);
      setShares((s) => s.filter((x) => x.id !== share.id));
      pushToast({ message: `Removed ${share.email}`, variant: "success" });
    } catch (e) { pushToast({ message: e.message || "Couldn't revoke", variant: "danger" }); }
  };

  if (loadError) return (
    <div className="lm-container lm-empty" role="alert">
      <h1>Couldn’t load your lists</h1>
      <button className="btn btn-primary" onClick={refreshAll}>Try again</button>
    </div>
  );
  if (isLoading) {
    return (
      <div className="lm-container" style={{ paddingTop: 40, paddingBottom: 40, display: "grid", placeItems: "center" }}>
        <div className="lm-empty">
          <div className="lm-empty__art"><span className="lm-spinner lm-spinner--lg" /></div>
          <p className="lm-empty__title">Loading your lists…</p>
        </div>
      </div>
    );
  }

  const selectedName = selectedList?.name || "Select a list";
  const shareList = (Array.isArray(lists) ? lists : []).find((l) => l.id === shareListId) || null;
  const shareListName = shareList?.name || selectedName;
  const shareListIsOwner = !!(shareList && me && shareList.owner_id === me.id) || (!shareList && isOwner);

  return (
    <div className="lm-container grocery-workspace">
      <DemoBanner />
      <h1 className="visually-hidden">Shopping lists</h1>
      {selectedId && (
        <button type="button" className="workspace-list-toggle" aria-expanded={listPickerOpen}
          aria-controls="workspace-lists" onClick={() => setListPickerOpen(open => !open)}>
          <i className="bi bi-list-ul" aria-hidden="true" />
          <span>Switch or create a list</span>
          <i className={listPickerOpen ? "bi bi-chevron-up" : "bi bi-chevron-down"} aria-hidden="true" />
        </button>
      )}
      <div className="workspace-grid">
        <aside id="workspace-lists" aria-label="Your lists"
          className={"lm-card workspace-sidebar" + (listPickerOpen || !selectedId ? " is-open" : "")}>
          <div className="lm-card__header">
            <h2>My lists</h2>
            <span className="lm-badge">{visibleLists.length}</span>
          </div>
          <div className="lm-card__body list-library">
            <form onSubmit={onCreateList} style={{ display: "flex", gap: 8 }}>
              <input
                type="text"
                className="form-control"
                placeholder="New list…"
                aria-label="New list name"
                disabled={creating}
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                style={{ height: 40 }}
                maxLength={80}
              />
              <button
                type="submit"
                className="btn btn-primary btn-icon"
                disabled={!newListName.trim() || creating}
                aria-label="Create list"
                title="Create list"
                style={{ width: 40, height: 40 }}
              >
                {creating ? <span className="lm-spinner" /> : <i className="bi bi-plus-lg" />}
              </button>
            </form>
            {lists.length > 1 && (
              <input type="search" className="form-control" placeholder="Find a list" aria-label="Search lists"
                value={listQuery} onChange={e => setListQuery(e.target.value)} />
            )}
            <div className="workspace-list-scroll">
              {visibleLists.length === 0 ? (
                <div className="rail-empty">
                  <h3>{listQuery ? "No matching lists" : "No lists yet"}</h3>
                  {listQuery ? <button className="btn btn-ghost" onClick={() => setListQuery("")}>Clear search</button>
                    : <p>Give your first list a name above, like “Weekly groceries”.</p>}
                </div>
              ) : (
                <div className="lm-list">
                  {visibleLists.map((list) => {
                    const pending = pendingItems(list.id);
                    const total = totalItems(list.id);
                    const loaded = Array.isArray(itemsByList[list.id]);
                    const isListOwner = !!(me && list.owner_id === me.id);
                    return (
                      <div
                        key={list.id}
                        className={"lm-list__item" + (selectedId === list.id ? " is-active" : "")}
                      >
                        <button type="button" className="lm-list__item-main workspace-list-select"
                          onClick={() => selectList(list.id)} aria-pressed={selectedId === list.id}>
                          <span className="workspace-list-icon" aria-hidden="true"><i className={`bi ${list.shared ? "bi-people" : "bi-basket2"}`} /></span>
                          <span className="workspace-list-copy">
                          <span className="lm-list__item-title">
                            <span className="truncate">{list.name}</span>
                          </span>
                          <span className="lm-list__item-sub">
                            {!loaded ? (list.shared ? "Shared list" : "Personal list") : total === 0 ? "Empty list" : `${total} ${total === 1 ? "item" : "items"}`}
                          </span>
                          </span>
                        </button>
                        {(pending > 0 || isListOwner) && (
                          <div className="lm-list__item-actions">
                            {pending > 0 && <span className="lm-badge lm-badge--brand" title="Still to buy">{pending}</span>}
                            {isListOwner && (
                              <button
                                type="button"
                                className="lm-list__item-share"
                                aria-label={`Share ${list.name}`}
                                title="Share list"
                                onClick={(e) => { e.stopPropagation(); openShare(list.id); }}
                              >
                                <i className="bi bi-share" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <details className="rail-settings">
              <summary>List preferences</summary>
              <div>
                <select aria-label="Sort lists by" className="form-select" value={listSort.key} onChange={e => setSortKey(e.target.value)}>
                  <option value="name">Name</option><option value="created">Date created</option>
                </select>
                <button className="btn btn-secondary" onClick={toggleSortDir} aria-label="Reverse list order">
                  <i className={listSort.dir === "asc" ? "bi bi-sort-up" : "bi bi-sort-down"} />
                </button>
              </div>
              <label><input type="checkbox" checked={showHidden} onChange={e => setShowHidden(e.target.checked)} /> Show hidden lists</label>
              {removedIds.size > 0 && <button className="btn btn-outline" onClick={restoreLists}>Restore removed lists</button>}
            </details>
            <Link to="/everyday" className="rail-restock"><i className="bi bi-arrow-repeat" /> Restock regulars</Link>
          </div>
        </aside>

        <section className={"lm-card workspace-content anim-fade" + (!selectedId && requestedId === undefined ? " trip-blank" : "")} key={selectedId || "none"}>
          {selectedList && (
            <header className="trip-heading">
              <div>
                <h2 className="workspace-list-title">{selectedName}</h2>
                <p className={isOwner && !selectedList.shared ? "personal-label" : ""}>{isOwner ? selectedList.shared ? "Shared list" : "Personal list" : canEdit ? "Shared with you · Can edit" : "Shared with you · View only"}</p>
              </div>
              <div className="trip-actions">
                <button type="button" className="btn btn-primary" onClick={changeMode}
                  aria-pressed={shoppingMode} disabled={loading || itemError || clearing}>
                  <i className="bi bi-basket2" /> {shoppingMode ? "Exit shop mode" : "Shop mode"}
                </button>
                {isOwner && <button className="btn btn-outline" onClick={() => openShare(selectedId)}>
                  <i className="bi bi-people" /> Share
                </button>}
                <button className="btn btn-secondary" aria-label="List options" title="List options"
                  aria-expanded={toolsOpen} onClick={() => setToolsOpen(v => !v)}><i className="bi bi-three-dots" /></button>
              </div>
            </header>
          )}
          {selectedList && toolsOpen && (
            <div className="trip-tools">
              <button className="btn btn-secondary" disabled={loading || clearing || adding}
                onClick={() => setRevision(v => v + 1)}><i className="bi bi-arrow-clockwise" /> Refresh items</button>
              {isOwner ? <button className="btn btn-secondary" onClick={openRename}><i className="bi bi-pencil" /> Rename</button>
                : <button className="btn btn-secondary" onClick={toggleHiddenSelected}>{selectedList.hidden ? "Unhide list" : "Hide list"}</button>}
              {isOwner && !!selectedItems.length && !itemError && !loading && (
                <RepeatTrip key={selectedId} name={selectedName} items={selectedItems} disabled={clearing || adding} />
              )}
              {canEdit && !!selectedItems.length && !itemError && !loading && (
                <button className="btn btn-ghost-danger" onClick={() => setConfirmClear(true)} disabled={clearing || adding}>Clear all items</button>
              )}
              {isOwner && <button className="btn btn-ghost-danger" disabled={clearing} onClick={() => setConfirmDelList(true)}>Delete list</button>}
            </div>
          )}
          {!shoppingMode && !!selectedItems.length && !loading && !itemError && (
            <div className="trip-counts" aria-live="polite">
              <span><strong>{pendingItems(selectedId)}</strong> to buy</span>
              <progress aria-label="Groceries purchased" value={purchasedCount} max={selectedItems.length} />
              <span>{purchasedCount} bought</span>
            </div>
          )}
          <div className="lm-card__body workspace-content-body">
            {!selectedId ? (
              <div className="lm-empty trip-start">
                <img width="180" src="/market.svg" alt="" />
                <h2>{requestedId !== undefined ? "List unavailable" : "Ready for a grocery run?"}</h2>
                <p>{requestedId !== undefined ? "Check your access or choose another list." : "Choose a list or create one to start shopping."}</p>
              </div>
            ) : itemError ? (
              <div role="alert" className="lm-empty">
                <h3>Couldn’t load these items</h3>
                <button className="btn btn-primary" onClick={() => setRevision(v => v + 1)}>Try again</button>
              </div>
            ) : loading || clearing ? (
              <p role="status">{clearing ? "Clearing items…" : "Loading items…"}</p>
            ) : (
              <>
                {shoppingMode && (
                  <div style={{ padding: 16, background: "var(--color-primary-soft)", borderRadius: "var(--radius-md)", border: "1px solid color-mix(in srgb, var(--color-primary) 20%, transparent)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>Shopping progress</div>
                        <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                          {purchasedCount} of {selectedItems.length} checked off
                        </div>
                      </div>
                      <span className="lm-badge lm-badge--brand">{Math.round(shoppingProgress)}%</span>
                    </div>
                    <div className="lm-progress" role="progressbar" aria-label="Shopping progress" aria-valuenow={Math.round(shoppingProgress)} aria-valuemin={0} aria-valuemax={100} style={{ marginBottom: 10 }}>
                      <div className="lm-progress__bar" style={{ width: `${shoppingProgress}%` }} />
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <label className="form-check" style={{ fontSize: 13 }}>
                        <input type="checkbox" className="form-check-input" checked={hidePurchased} onChange={e => { setHidePurchased(e.target.checked); if (status === "bought") setStatus("all"); }} />
                        <span>Hide purchased</span>
                      </label>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={changeMode}>Back to full list</button>
                    </div>
                  </div>
                )}

                {(!offline.online || offline.queue.length > 0) && (
                  <div className="trip-notice" role="status">
                    {!offline.online ? "Offline. Keep this list open to check items." : offline.failed ? "Some changes could not sync." : "Syncing checkmarks…"}
                    {" "}{offline.queue.length} pending
                    {offline.online && offline.failed && <>
                      <button type="button" className="btn btn-secondary" onClick={offline.retry}>Retry</button>
                      <button type="button" className="btn btn-ghost" onClick={() => {
                        if (window.confirm("Discard all unsynced checkmarks for this account on this browser?")) {
                          offline.discard();
                          setRevision(v => v + 1);
                        }
                      }}>Discard pending changes</button>
                    </>}
                  </div>
                )}
                <TripEstimate items={selectedItems} userId={me?.id} />
                {canEdit && (
                  <form onSubmit={submitItem} className="trip-add">
                    <div className="trip-entry">
                      <ItemTypeahead
                        value={drafts[selectedId]?.name ?? ""}
                        onChange={v => {
                          const draft = drafts[selectedId];
                          const resetProduct = draft?.category || draft?.barcode || draft?.product_image_url;
                          updateDraft(selectedId, resetProduct
                            ? { ...EMPTY_DRAFT, name: v, quantity: draft.quantity, expiry: draft.expiry, description: draft.description }
                            : { name: v });
                        }}
                        onPick={applyProductToDraft}
                        placeholder="Add a grocery item"
                      />
                      <button type="submit" className="btn btn-primary" disabled={!offline.online || adding || !drafts[selectedId]?.name?.trim()}>
                        <i className="bi bi-plus-lg" /> {adding ? "Adding" : duplicate && confirmedDraft === drafts[selectedId] ? "Add anyway" : "Add"}
                      </button>
                    </div>
                    {duplicate && (
                      <div className="trip-notice" role="status">
                        {duplicate.name} is already {duplicate.purchased ? "in your cart" : "on this list"} (Qty {duplicate.quantity}).
                        {confirmedDraft === drafts[selectedId] && " Add anyway to keep a separate entry."}
                        <button type="button" className="btn btn-ghost" onClick={() => {
                          updateDraft(selectedId, { ...EMPTY_DRAFT });
                          resetFilters();
                          if (duplicate.purchased) setHidePurchased(false);
                          setFilter(selectedId, duplicate.name);
                        }}>Show existing</button>
                      </div>
                    )}
                    {shoppingMode && (
                      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={showDetails}
                        onClick={() => setShowDetails(v => !v)}>
                        <i className="bi bi-sliders" aria-hidden="true" /> Quantity & details
                      </button>
                    )}
                    {showDetails && (
                      <div className="lm-add-details">
                        <div className="trip-fields">
                          <label>Quantity<input type="number" min="1" required className="form-control" aria-label="Item quantity"
                            value={drafts[selectedId]?.quantity ?? 1} onChange={e => updateDraft(selectedId, { quantity: e.target.value })} /></label>
                          <label>Expiry date<input type="date" className="form-control" aria-label="Item expiry date"
                            value={drafts[selectedId]?.expiry ?? ""} onChange={e => updateDraft(selectedId, { expiry: e.target.value })} /></label>
                          <label>Note<input className="form-control" placeholder="Size or substitution" maxLength={240}
                            value={drafts[selectedId]?.description ?? ""} onChange={e => updateDraft(selectedId, { description: e.target.value })} /></label>
                        </div>
                        {FEATURE_CATALOG && <button type="button" className="btn btn-secondary" onClick={() => setScannerOpen(true)}>
                          <i className="bi bi-upc-scan" /> Scan barcode
                        </button>}
                        <div className="lm-add-details__row">
                          {drafts[selectedId]?.product_image_url && (
                            <img
                              className="lm-add-details__thumb"
                              src={drafts[selectedId].product_image_url}
                              alt=""
                              onError={(e) => { e.currentTarget.style.display = "none"; }}
                            />
                          )}
                          <div className="lm-add-details__main">
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <CategoryBadge
                                category={drafts[selectedId]?.category}
                                subcategory={drafts[selectedId]?.subcategory}
                                size="sm"
                              />
                              {drafts[selectedId]?.barcode && (
                                <span className="lm-meta-pill" title="Barcode">
                                  <i className="bi bi-upc" /> {drafts[selectedId].barcode}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="lm-add-details__grid">
                          <div className="form-field">
                            <label className="form-label" htmlFor="add-brand">Brand</label>
                            <input
                              type="text"
                              className="form-control"
                              id="add-brand"
                              placeholder="e.g. Horizon"
                              value={drafts[selectedId]?.brand ?? ""}
                              onChange={(e) => updateDraft(selectedId, { brand: e.target.value || null })}
                              style={{ height: 36 }}
                            />
                          </div>
                          <div className="form-field">
                            <label className="form-label" htmlFor="add-weight">Weight</label>
                            <div style={{ display: "flex", gap: 6 }}>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="form-control"
                                id="add-weight"
                                placeholder="0"
                                value={drafts[selectedId]?.weight_value ?? ""}
                                onChange={(e) => updateDraft(selectedId, { weight_value: e.target.value })}
                                style={{ height: 36, width: 90 }}
                              />
                              <select
                                className="form-select"
                                aria-label="Weight unit"
                                value={drafts[selectedId]?.weight_unit ?? ""}
                                onChange={(e) => updateDraft(selectedId, { weight_unit: e.target.value || null })}
                                style={{ height: 36 }}
                              >
                                <option value="">Unit</option>
                                <option value="gal">gal</option>
                                <option value="lb">lb</option>
                                <option value="oz">oz</option>
                                <option value="kg">kg</option>
                                <option value="g">g</option>
                                <option value="ml">ml</option>
                                <option value="l">L</option>
                              </select>
                            </div>
                          </div>
                          <div className="form-field">
                            <label className="form-label" htmlFor="add-price">Price each ($)</label>
                            <div style={{ display: "flex", gap: 6 }}>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="form-control"
                                id="add-price"
                                placeholder="0.00"
                                value={drafts[selectedId]?.price ?? ""}
                                onChange={(e) => updateDraft(selectedId, { price: e.target.value })}
                                style={{ height: 36, width: 100 }}
                              />
                              <select
                                className="form-select"
                                aria-label="Price source"
                                value={drafts[selectedId]?.price_source ?? "user"}
                                onChange={(e) => updateDraft(selectedId, { price_source: e.target.value })}
                                style={{ height: 36 }}
                              >
                                <option value="user">Manual</option>
                                <option value="kroger">Kroger</option>
                                <option value="off">OFF</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </form>
                )}
                {!shoppingMode && canEdit && (
                  <GroceryImport key={selectedId} actions={<>
                      <button type="button" aria-expanded={showDetails} onClick={() => setShowDetails(v => !v)}>
                        <i className="bi bi-sliders" /> Quantity & details
                      </button>
                  </>} existing={selectedItems} onAdd={async row => {
                    const item = await safeAddItem(selectedId, row);
                    resetFilters();
                    setItemsByList(m => ({ ...m, [selectedId]: [...(m[selectedId] || []), item] }));
                  }} />
                )}
                {!!selectedItems.length && (
                  <div className="aisle-tools">
                      <div className="aisle-strip" role="group" aria-label="Filter by department">
                        <button type="button" aria-pressed={!categoryFilter} onClick={() => setCategoryFilter(null)}>All items</button>
                        {groupGroceries(selectedItems).map(({ id, label, items }) => (
                          <button type="button" key={id} aria-pressed={categoryFilter === id}
                            onClick={() => setCategoryFilter(categoryFilter === id ? null : id)}>
                            {label} <small>{items.length}</small>
                          </button>
                        ))}
                      </div>
                      {!shoppingMode && (
                        <div className="view-switch" role="group" aria-label="List layout">
                          {["rows", "cards"].map(view => (
                            <button key={view} type="button" aria-label={"Show " + view} aria-pressed={tiles === (view === "cards")}
                              onClick={() => {
                                setTiles(view === "cards");
                                try { localStorage.setItem("grocery-view", view); } catch {}
                              }}>
                              <i aria-hidden="true" className={view === "rows" ? "bi bi-list-ul" : "bi bi-grid"} />
                              {view === "rows" ? "List" : "Cards"}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                )}
                {!!selectedItems.length && (
                  <div className="trip-find">
                    <input type="search" className="form-control" placeholder="Search items" aria-label="Search items"
                      value={filters[selectedId] || ""} onChange={e => setFilter(selectedId, e.target.value)} />
                    <button className="btn btn-secondary" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(v => !v)}>
                      <i className="bi bi-filter" /> Sort & filter
                    </button>
                    {filtersOpen && (
                      <div className="trip-fields">
                        <label>Status
                          <select className="form-select" value={status} onChange={e => setStatus(e.target.value)}>
                            <option value="all">All items</option>
                            <option value="needed">To buy</option>
                            {(!shoppingMode || !hidePurchased) && <option value="bought">Bought</option>}
                            <option value="soon">Due in 3 days ({expiringSoonCount})</option>
                            <option value="fresh">Not expired</option>
                            <option value="expired">Expired</option>
                          </select>
                        </label>
                        <label>Department
                          <select className="form-select" value={categoryFilter || ""} onChange={e => setCategoryFilter(e.target.value || null)}>
                            <option value="">All departments</option>
                            {groupGroceries(selectedItems).map(group => (
                              <option key={group.id} value={group.id}>{group.label} ({group.items.length})</option>
                            ))}
                          </select>
                        </label>
                        <label>Sort by
                          <select className="form-select" value={currentSort.key + "-" + currentSort.dir} onChange={e => {
                            const [key, dir] = e.target.value.split("-");
                            setSortBy(prev => ({ ...prev, [selectedId]: { key, dir } }));
                          }}>
                            <option value="name-asc">Name A to Z</option><option value="name-desc">Name Z to A</option>
                            <option value="expiry-asc">Earliest expiry</option><option value="expiry-desc">Latest expiry</option>
                            <option value="quantity-asc">Fewest first</option><option value="quantity-desc">Most first</option>
                          </select>
                        </label>
                      </div>
                    )}
                    {filtered && <div className="trip-result"><span role="status">{viewItems.length} of {selectedItems.length} shown</span>
                      <button className="btn btn-ghost btn-sm" onClick={resetFilters}>Clear filters</button>
                    </div>}
                  </div>
                )}
                {viewItems.length === 0 ? (
                  <div className="lm-empty trip-start">
                    <i className={filtered ? "bi bi-search" : shoppingMode ? "bi bi-bag-check" : "bi bi-basket2"} />
                    <h3>{filtered ? "No matching items" : shoppingMode && selectedItems.length ? "All done!" : "This list is empty"}</h3>
                    <p>{filtered ? "Try another search or clear your filters." : !canEdit ? "Items from the list owner will appear here."
                      : shoppingMode ? "Forgot something? Add it above." : "Type an item above or paste a list from your notes."}</p>
                  </div>
                ) : !shoppingMode ? (
                  <div className={tiles ? "workspace-items tiles" : "workspace-items"}>
                    {viewItems.map((item) => {
                      const isEd = editing.has(item.id);
                      const draft = editDrafts[item.id] || {};
                      return (
                        <div key={item.id} className={"lm-item" + (item.purchased ? " is-purchased" : "") + (isEd ? " is-editing" : "")}>
                          <button
                            type="button"
                            onClick={() => togglePurchased(item)}
                            className={"lm-item__check" + (item.purchased ? " is-checked" : "")}
                            disabled={!canEdit}
                            aria-label={`${item.purchased ? "Mark unpurchased" : "Mark purchased"}: ${item.name}`}
                            aria-pressed={item.purchased}
                          >
                            <i className="bi bi-check-lg" />
                          </button>

                          <div className="lm-item__main">
                            {isEd ? (
                              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                <input
                                  type="text"
                                  className="form-control"
                                  aria-label="Edit item name"
                                  value={draft.name}
                                  onChange={(e) => updateEditDraft(item.id, { name: e.target.value })}
                                  style={{ height: 34, fontSize: 13.5 }}
                                />
                                <input
                                  type="text"
                                  className="form-control"
                                  placeholder="Size, e.g. 200 g" aria-label="Edit package size"
                                  value={draft.size || ""} onChange={e => updateEditDraft(item.id, { size: e.target.value })} />
                                <input type="text" className="form-control" placeholder="Note"
                                  aria-label="Edit item note"
                                  value={draft.description || ""}
                                  onChange={(e) => updateEditDraft(item.id, { description: e.target.value })}
                                  style={{ height: 32, fontSize: 12.5 }}
                                />
                                <IconPicker item={item} value={draft.icon}
                                  onChange={icon => updateEditDraft(item.id, { icon })} />
                              </div>
                            ) : (
                              <>
                                <GroceryIcon item={item} choice={iconChoices[item.id]} />
                                <div className="lm-item__body">
                                  <div className="lm-item__row-top">
                                    <ExpiryDot expiry={item.expiry} />
                                    <span className="lm-item__name" title={item.name}>{item.name}</span>
                                    {item.brand && <span className="lm-item__brand">{item.brand}</span>}
                                  </div>
                                  <div className="lm-item__row-pills">
                                    <span className="item-aisle">{department(item)[1]}{item.subcategory ? " · " + item.subcategory : ""}</span>
                                    {sizeLabel(item) && <span className="pack-size">{sizeLabel(item)}</span>}
                                    <PriceDisplay
                                      price={item.price}
                                      priceSource={item.price_source}
                                      fallback={null}
                                      showSource={false}
                                    />
                                  </div>
                                  {(item.description || item.expiry) && (
                                    <div className="lm-item__meta">
                                      {item.description && (
                                        <span title={item.description} className="shopping-note">
                                          {item.description}
                                        </span>
                                      )}
                                      {item.expiry && (
                                        <span>
                                          <i className="bi bi-calendar3" /> {item.expiry}
                                          <span className="d-md-none ms-1"><ExpiryPill expiry={item.expiry} /></span>
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </>
                            )}
                          </div>

                          <div className="workspace-item-info">
                            {isEd ? (
                              <>
                                <input
                                  type="number"
                                  min="1"
                                  className="form-control"
                                  aria-label="Edit item quantity"
                                  value={draft.quantity}
                                  onChange={(e) => updateEditDraft(item.id, { quantity: e.target.value })}
                                  style={{ width: 72, height: 34, textAlign: "center", fontSize: 13.5 }}
                                />
                                <input
                                  type="date"
                                  className="form-control"
                                  aria-label="Edit item expiry date"
                                  value={draft.expiry || ""}
                                  onChange={(e) => updateEditDraft(item.id, { expiry: e.target.value })}
                                  style={{ width: 160, height: 34, fontSize: 13 }}
                                />
                              </>
                            ) : (
                              <>
                                {(!sizeLabel(item) || item.quantity > 1) && <span className="lm-item__qty">Qty {item.quantity}</span>}
                                <ExpiryPill expiry={item.expiry} />
                              </>
                            )}
                          </div>

                          <div className="lm-item__actions" hidden={!canEdit}>
                            {isEd ? (
                              <>
                                <IconBtn icon="bi-check-lg" label={"Save " + item.name} onClick={() => saveEdit(item.id)} />
                                <IconBtn icon="bi-x-lg" label="Cancel" onClick={() => cancelEdit(item.id)} />
                              </>
                            ) : (
                              <>
                                <IconBtn icon="bi-pencil" label={"Edit " + item.name} onClick={() => startEdit(item)} disabled={!canEdit} />
                                <IconBtn icon="bi-trash3" label={"Delete " + item.name} onClick={() => askDelete(item)} disabled={!canEdit} danger />
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="workspace-shop-grid">
                    {groupGroceries(viewItems).map(group => (
                      <Fragment key={group.id}>
                      <h3 className="grocery-group">{group.label}</h3>
                      {group.items.map((item) => (
                      <div
                        key={item.id}
                        className={"lm-shop-card" + (item.purchased ? " is-purchased" : "")}
                        onClick={() => togglePurchased(item)}
                        role="button"
                        aria-pressed={!!item.purchased}
                        aria-disabled={!canEdit}
                        tabIndex={canEdit ? 0 : -1}
                        onKeyDown={(e) => {
                          if (e.key === " " || e.key === "Enter") {
                            e.preventDefault();
                            togglePurchased(item);
                          }
                        }}
                      >
                        <div className="lm-shop-card__check">
                          <i className="bi bi-check-lg" />
                        </div>
                        <div className="lm-shop-card__main">
                          <GroceryIcon item={item} choice={iconChoices[item.id]} shop />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <span className="lm-shop-card__name">{item.name}</span>
                            {item.brand && <span className="lm-shop-card__brand">{item.brand}</span>}
                            <div className="lm-shop-card__pills">
                              {item.subcategory && item.subcategory !== group.label && <span>{item.subcategory}</span>}
                              {sizeLabel(item) && <span className="pack-size">{sizeLabel(item)}</span>}
                              <PriceDisplay
                                price={item.price}
                                priceSource={item.price_source}
                                fallback={null}
                                showSource={false}
                              />
                            </div>
                            <div className="lm-shop-card__sub" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              {(!sizeLabel(item) || item.quantity > 1) && <span className="shop-count">Qty {item.quantity}</span>}
                              {item.description && <span className="shopping-note">{item.description}</span>}
                              {item.expiry && <span>Expires <time dateTime={item.expiry}>{item.expiry}</time></span>}
                            </div>
                          </div>
                        </div>
                        <ExpiryPill expiry={item.expiry} />
                      </div>
                      ))}
                      </Fragment>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      <ShareSheet
        open={shareOpen}
        onClose={closeShare}
        listName={shareListName}
        listId={shareListId}
        shares={shares}
        shareEmail={shareEmail}
        setShareEmail={setShareEmail}
        shareRole={shareRole}
        setShareRole={setShareRole}
        shareLink={shareLink}
        copied={copied}
        onCopyLink={copyLink}
        onNativeShare={nativeShare}
        onSubmit={addShare}
        busy={shareBusy}
        canShare={shareListIsOwner}
        showInvites={shareInvites}
        onToggleInvites={() => setShareInvites((v) => !v)}
        onChangeRole={changeRole}
        onRevoke={revoke}
      />

      <Modal
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title="Rename list"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setRenameOpen(false)}>Cancel</button>
            <button type="submit" form="rename-form" className="btn btn-primary">Save</button>
          </>
        }
      >
        <form id="rename-form" onSubmit={submitRename}>
          <div className="form-field">
            <label className="form-label" htmlFor="rename-list">List name</label>
            <input
              type="text"
              className="form-control"
              id="rename-list"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              autoFocus
              maxLength={80}
              required
            />
          </div>
        </form>
      </Modal>

      <ConfirmModal open={confirmClear} onClose={() => setConfirmClear(false)} onConfirm={clearItems}
        title="Clear all items?" confirmLabel="Clear all items"
        message={<>Delete all {selectedItems.length} items from <strong>{selectedName}</strong> for everyone, including any hidden by filters? This cannot be undone.</>} />
      <ConfirmModal
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={doDelete}
        title="Delete item?"
        message={confirmDel ? <>Are you sure you want to delete <strong>{confirmDel.name}</strong>? This can't be undone.</> : ""}
      />

      <ConfirmModal
        open={confirmDelList}
        onClose={() => setConfirmDelList(false)}
        onConfirm={onDeleteList}
        title="Delete list?"
        message={<>This will permanently delete <strong>{selectedList?.name || "this list"}</strong> and all its items for everyone.</>}
      />

      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onPick={applyProductToDraft}
      />

      <Toasts items={toasts} onDismiss={dismissToast} />


    </div>
  );
}
