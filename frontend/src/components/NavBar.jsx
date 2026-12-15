import Avatar from "./Avatar";
import BrandMark from "../components/BrandMark";
import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../pages/AuthContext";
import { isDemo } from "../demo";
import { FEATURE_KROGER, FEATURE_RECIPES, FEATURE_TEMPLATES } from "../api";
import ThemeToggle from "./ThemeToggle";

function Brand() {
  return (
    <NavLink to="/lists" className="lm-nav__brand">
      <BrandMark size={36} />
      <span>ToBuyLists</span>
    </NavLink>
  );
}

function UserMenu({ user, onLogout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onEsc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <div className="lm-menu-host" ref={ref}>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        style={{ padding: 4, borderRadius: 999 }}
      >
        <Avatar user={user} size={32} />
        <i className="bi bi-chevron-down d-none d-sm-inline" style={{ fontSize: 11, marginLeft: 2 }} />
      </button>

      {open && (
        <div className="lm-menu" role="menu">
          <div className="lm-menu__header">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Avatar user={user} size={32} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text)" }} className="truncate">
                  {user?.name || user?.email || "Account"}
                </div>
                {user?.email && (
                  <div style={{ fontSize: 11.5, color: "var(--text-muted)" }} className="truncate">
                    {user.email}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="lm-menu__divider" />
          <NavLink to="/account" className="lm-menu__item" role="menuitem" onClick={() => setOpen(false)}>
            <i className="bi bi-person" /> Profile
          </NavLink>
          <NavLink to="/help" className="lm-menu__item" role="menuitem" onClick={() => setOpen(false)}>
            <i className="bi bi-question-circle" /> Help
          </NavLink>
          {isDemo() && (
            <>
              <div className="lm-menu__divider" />
              <button type="button" className="lm-menu__item lm-menu__item--accent" role="menuitem" onClick={() => { setOpen(false); onLogout(); }}>
                <i className="bi bi-magic" /> Exit demo
              </button>
            </>
          )}
          <div className="lm-menu__divider" />
          <button type="button" className="lm-menu__item lm-menu__item--danger" role="menuitem" onClick={() => { setOpen(false); onLogout(); }}>
            <i className="bi bi-box-arrow-right" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export default function NavBar() {
  const { user, refresh, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const onLogout = async () => {
    try {
      await logout();
      await refresh();
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const links = [
    { to: "/lists", icon: "list-checks", label: "Lists" },
    { to: "/everyday", icon: "repeat-2", label: "Everyday" },
    ...(FEATURE_KROGER ? [{ to: "/stores", icon: "store", label: "Stores" }] : []),
    ...(FEATURE_RECIPES ? [{ to: "/recipes", icon: "book-open", label: "Recipes" }] : []),
    ...(FEATURE_TEMPLATES ? [{ to: "/templates", icon: "layout-template", label: "Templates" }] : []),
  ];

  return (
    <header className={user ? "lm-nav shop-nav" : "lm-nav"} role="banner">
      {user && <a className="skip-content" href="#main">Skip to content</a>}
      <div className="lm-nav__inner">
        <Brand />
        {user && (
          <nav className="lm-nav__links" aria-label="Primary">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) => "lm-nav__link" + (isActive ? " active" : "")}
              >
                <svg width="20" height="20" aria-hidden="true"><use href={`/navigation.svg#${l.icon}`} /></svg>
                <span>{l.label}</span>
              </NavLink>
            ))}
          </nav>
        )}

        <span className="lm-nav__spacer" />

        <div className="lm-nav__actions">
          {user && <NavLink className="nav-help" to="/help" aria-label="Help" title="Help"><svg width="20" height="20" aria-hidden="true"><use href="/navigation.svg#circle-help" /></svg></NavLink>}
          <ThemeToggle />
          {user ? (
            <UserMenu user={user} onLogout={onLogout} />
          ) : (
            !location.pathname.startsWith("/login") && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate("/login")}>
                Sign in
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
}
