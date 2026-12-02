import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { L } from './ds';
import { isSignedIn } from './store/db';
import { BrandingSync } from './app/branding';
import { P } from './app/nav';
import { LoginPage } from './pages/Login';
import { HomePage } from './pages/Home';
import { PlaceholderPage, ActivityLogPage } from './pages/Placeholders';
import { cityRoutes, incotermRoutes, inspectionRoutes, packagingRoutes, paymentTermRoutes, portRoutes } from './modules/masterdata';
import { countryRoutes } from './modules/masterdata/countries';
import { siteRoutes } from './modules/siteSettings';

/** Same-origin <a href="/…"> clicks (DS breadcrumbs, back buttons, link cells) go through the router. */
function LinkInterceptor() {
  const nav = useNavigate();
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest('a');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href || !href.startsWith('/') || href.startsWith('//')) return;
      e.preventDefault();
      nav(href);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [nav]);
  return null;
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function Guard({ children }: { children: ReactNode }) {
  const loc = useLocation();
  if (!isSignedIn()) return <Navigate to={'/login?next=' + encodeURIComponent(loc.pathname + loc.search)} replace />;
  return <>{children}</>;
}

export default function App() {
  const routes = [...inspectionRoutes, ...paymentTermRoutes, ...incotermRoutes, ...packagingRoutes, ...countryRoutes, ...cityRoutes, ...portRoutes, ...siteRoutes];
  return (
    <BrowserRouter>
      <LinkInterceptor />
      <ScrollTop />
      <BrandingSync />
      <L.Toaster />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<Guard><HomePage /></Guard>} />
        {routes.map((r) => <Route key={r.path} path={r.path} element={<Guard>{r.element}</Guard>} />)}
        <Route path={P.clients + '/*'} element={<Guard><PlaceholderPage title="Clients" icon="groups" text="Client onboarding, tenant permissions and activation links are built in the next chat." /></Guard>} />
        <Route path={P.clientTypes + '/*'} element={<Guard><PlaceholderPage title="Client Types" icon="account_tree" text="Default module packages with dependency rules are built in the next chat." /></Guard>} />
        <Route path={P.activityLog} element={<Guard><ActivityLogPage /></Guard>} />
        <Route path="*" element={<Guard><PlaceholderPage title="Page not found" icon="search_off" text="This page doesn’t exist. Use the side menu to find what you need." /></Guard>} />
      </Routes>
    </BrowserRouter>
  );
}
