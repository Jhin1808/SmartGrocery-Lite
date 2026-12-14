import React, { Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./pages/AuthContext";
import JoinList from "./components/JoinList";
import DemoImportGate from "./components/DemoImportGate";
import PageMetadata from "./components/PageMetadata";

const AuthTabs = React.lazy(() => import("./pages/EnhancedAuthTabs"));
const DemoLists = React.lazy(() => import("./pages/DemoLists"));
const Lists = React.lazy(() => import("./pages/EnhancedLists"));
const ListDetail = React.lazy(() => import("./pages/ListDetail"));
const Everyday = React.lazy(() => import("./pages/Everyday"));
const Account = React.lazy(() => import("./pages/Account"));
const Help = React.lazy(() => import("./pages/Help"));
const OAuthCallback = React.lazy(() => import("./pages/OAuthCallback"));
const Terms = React.lazy(() => import("./pages/Terms"));
const ResetPassword = React.lazy(() => import("./pages/ResetPassword"));
const Stores = React.lazy(() => import("./pages/Stores"));
const Recipes = React.lazy(() => import("./pages/Recipes"));
const Templates = React.lazy(() => import("./pages/Templates"));
const NavBar = React.lazy(() => import("./components/NavBar"));

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/lists" replace /> : children;
}

function AppShell() {
  const { user, loading, isDemo: demoMode } = useAuth();

  useEffect(() => {
    document.documentElement.setAttribute("data-bs-theme", "light");
  }, []);

  const location = useLocation();
  if (user && demoMode && location.pathname !== "/reset") {
    return (
      <div className="app-shell">
        <PageMetadata />
        <Suspense fallback={<p role="status">Loading your demo list…</p>}>
          <Routes>
            <Route path="/lists" element={<DemoLists />} />
            <Route path="*" element={<Navigate to="/lists" replace />} />
          </Routes>
        </Suspense>
      </div>
    );
  }

  return (
    <JoinList user={user} loading={loading || ["/oauth/callback", "/reset", "/terms"].includes(location.pathname)}>
    <DemoImportGate key={user?.id || "guest"} userId={demoMode ? null : user?.id}>
    <div className="app-shell">
      <PageMetadata />
      <Suspense fallback={null}>
        {user && !demoMode && <NavBar />}
      </Suspense>
      <main id="main" tabIndex={-1} className={"app-main" + (user ? " app-main--nav" : "")}>
        <div style={{background:"#f4eec6",color:"#173f32",textAlign:"center",padding:6,fontSize:14}}>Sample preview · Lists saved in this browser only</div>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Navigate to={user ? "/lists" : "/login"} replace />} />

            <Route path="/login" element={<PublicOnly><AuthTabs /></PublicOnly>} />
            
            
            <Route path="/terms" element={<Terms />} />

            <Route path="/lists" element={<RequireAuth><Lists /></RequireAuth>} />
            <Route path="/lists/:id" element={<RequireAuth><ListDetail /></RequireAuth>} />
            <Route path="/everyday" element={<RequireAuth><Everyday /></RequireAuth>} />
            <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
            <Route path="/help" element={<RequireAuth><Help /></RequireAuth>} />
            <Route path="/stores" element={<RequireAuth><Stores /></RequireAuth>} />
            <Route path="/recipes" element={<RequireAuth><Recipes /></RequireAuth>} />
            <Route path="/templates" element={<RequireAuth><Templates /></RequireAuth>} />

            <Route path="*" element={<Navigate to="/lists" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
    </DemoImportGate>
    </JoinList>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  );
}
