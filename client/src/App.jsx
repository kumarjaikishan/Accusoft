import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useEffect, lazy, Suspense } from 'react';
import Preloader from './preloader';
import { useSelector, useDispatch } from 'react-redux';
import { setnarrow } from './store/login';
import ProtectedRoutes from './utils/protectedRoute';
import AdminRoute from './utils/adminRoute';
import VaultRoute from './utils/vaultRoute';
import { useUserApi } from './store/apicalls';
import PrivacyBanner from './components/PrivacyBanner';

// 🚀 CORE STATIC CHUNKS FOR INSTANT LCP ON FIRST VISIT
import LandingLayout from './pages/landingPage/Landing';
import LandingBody from './pages/landingPage/LandingBody';
const InnerLayout = lazy(() => import('./utils/innerLayout'));

// Authentication & Core User Pages
const Login = lazy(() => import('./pages/login/login'));
const Logout = lazy(() => import('./pages/logout'));
const PasswordReset = lazy(() => import('./pages/password/password'));
const Home = lazy(() => import('./pages/homePage/home'));
const Expense = lazy(() => import('./pages/Expense/Expense'));
const Datanalysis = lazy(() => import('./pages/dataAnalysis/dataanalysis'));
const VoucherDetail = lazy(() => import('./pages/dataAnalysis/ledgerDetail'));
const Report = lazy(() => import('./pages/Report/Report'));
const Photo = lazy(() => import('./pages/photoCloudinary'));
const Officeexp = lazy(() => import('./pages/voucher'));

// 🧰 Utility Pages (Ledger & Todo)
const AccountLedgers = lazy(() => import('./pages/util/ledger/AccountLedgers'));
const LedgerStatementDetail = lazy(() => import('./pages/util/ledger/LedgerStatementDetail'));
const TodoPage = lazy(() => import('./pages/util/TodoPage'));

// Compliance & Informational Pages
const Terms = lazy(() => import('./pages/others/Terms'));
const Privacy = lazy(() => import('./pages/others/Policy'));
const Contact = lazy(() => import('./pages/others/Contact'));
const About = lazy(() => import('./pages/others/About'));
const Errorpage = lazy(() => import('./pages/Errorpage').then(m => ({ default: m.Errorpage })));
const Test = lazy(() => import('./pages/test'));

// 🛡️ ADMIN ONLY PAGES (Zero initial bundle cost for normal users)
const Admin_Dashboard = lazy(() => import('./pages/admin/admin_Dashboard'));
const AdminContacts = lazy(() => import('./pages/admin/AdminContacts'));
const Logger = lazy(() => import('./pages/admin/logger'));
const TipSender = lazy(() => import('./pages/admin/streamelement'));
const Filehandle = lazy(() => import('./pages/filehandle/filehandle'));
const SlowPage = lazy(() => import('./pages/serverTest/slow'));
const SlowWorkerPage = lazy(() => import('./pages/serverTest/workerSlow'));
const Vault = lazy(() => import('./pages/admin/vault/Vault'));

function App({ splashActive = false }) {
  const dispatch = useDispatch();
  const location = useLocation();

  const isLogin = useSelector((state) => state.login.islogin);
  const mode = useSelector((state) => state.theme.mode);
  const mainColor = useSelector((state) => state.theme.mainColor);
  const uiStyle = useSelector((state) => state.theme.uiStyle || "classic");

  // Apply mode, uiStyle, and mainColor globally
  useEffect(() => {
    document.documentElement.classList.toggle("dark", mode === "dark");
    document.documentElement.classList.toggle("ui-neumorphic", uiStyle === "neumorphism");
    document.documentElement.classList.toggle("ui-claymorphic", uiStyle === "claymorphism");
    if (mainColor) {
      document.documentElement.style.setProperty("--maincolor", mainColor);
    }
  }, [mode, mainColor, uiStyle]);

  const { userdatacall } = useUserApi();

  // Scroll to top on navigation
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [location.pathname, location.search]);

  // Fetch user profile if active session token exists
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      userdatacall();
    }
  }, []);

  // Initialize & handle sidebar layout based on screen width and user settings
  useEffect(() => {
    const handleSidebarLayout = () => {
      const isDesktop = window.innerWidth >= 1024;
      if (isDesktop) {
        const desktopCollapsed = localStorage.getItem("desktop_sidebar_collapsed");
        if (desktopCollapsed === "true") {
          dispatch(setnarrow(true));
        } else {
          // Default to expanded view on large screens if user hasn't set it to collapse
          dispatch(setnarrow(false));
        }
      } else {
        // Closed by default on mobile/tablet
        dispatch(setnarrow(true));
      }
    };

    handleSidebarLayout();
    window.addEventListener("resize", handleSidebarLayout);
    return () => window.removeEventListener("resize", handleSidebarLayout);
  }, [dispatch]);

  return (
    <>
      <Suspense fallback={splashActive ? null : <Preloader />}>
        <Routes>
          {/* Public Landing Pages */}
          <Route path="/" element={<LandingLayout />}>
            <Route index element={<LandingBody />} />
            <Route path="about" element={<About />} />
            <Route path="contact" element={<Contact />} />
            <Route path="privacy" element={<Privacy />} />
            <Route path="terms" element={<Terms />} />
          </Route>

          {/* Authentication */}
          <Route
            path="/login"
            element={isLogin ? <Navigate to="/dashboard" replace /> : <Login />}
          />
          <Route path="/logout" element={<Logout />} />
          <Route path="/passwordreset" element={<PasswordReset />} />
          <Route path="/passwordreset/:token" element={<PasswordReset />} />
          <Route path="/resetpassword/:token" element={<PasswordReset />} />

          {/* User Protected Dashboard & Financial Features */}
          <Route element={<ProtectedRoutes />}>
            <Route element={<InnerLayout />}>
              <Route path="/dashboard" element={<Home />} />
              <Route path="/expense" element={<Expense />} />
              <Route path="/analysis" element={<Datanalysis />} />
              <Route path="/data_analysis" element={<Datanalysis />} />
              <Route path="/detail/:id" element={<VoucherDetail />} />
              <Route path="/data_analysis/ledgerDetail/:id" element={<VoucherDetail />} />
              <Route path="/report" element={<Report />} />
              <Route path="/photo" element={<Photo />} />
              <Route path="/voucher" element={<Officeexp />} />
              <Route path="/voucher/:expId" element={<Officeexp />} />
              
              {/* Account Ledgers (Khata / Utility) */}
              <Route path="/util/ledger" element={<AccountLedgers />} />
              <Route path="/util/ledger/:id" element={<LedgerStatementDetail />} />
              
              {/* Personal Todo Tasks */}
              <Route path="/util/todo" element={<TodoPage />} />
            </Route>
          </Route>

          {/* Zero-Knowledge Credential Vault (Admin Default + Per-User Feature Flag) */}
          <Route element={<ProtectedRoutes />}>
            <Route element={<VaultRoute />}>
              <Route element={<InnerLayout />}>
                <Route path="/vault" element={<Vault />} />
                <Route path="/admin/vault" element={<Vault />} />
              </Route>
            </Route>
          </Route>

          {/* Admin Protected Operations */}
          <Route element={<AdminRoute />}>
            <Route element={<InnerLayout />}>
              <Route path="/admin/dashboard" element={<Admin_Dashboard />} />
              <Route path="/admin/contacts" element={<AdminContacts />} />
              <Route path="/admin/logger" element={<Logger />} />
              <Route path="/admin/tips" element={<TipSender />} />
              <Route path="/admin/files" element={<Filehandle />} />
              <Route path="/admin/slow" element={<SlowPage />} />
              <Route path="/admin/slowworker" element={<SlowWorkerPage />} />
              <Route path="/slow" element={<Navigate to="/admin/slow" replace />} />
              <Route path="/workerslow" element={<Navigate to="/admin/slowworker" replace />} />
              <Route path="/test" element={<Test />} />
            </Route>
          </Route>

          {/* 404 Catch-All Page */}
          <Route path="*" element={<Errorpage />} />
        </Routes>
      </Suspense>

      {/* Global GDPR / Privacy Consent Banner */}
      <PrivacyBanner />
    </>
  );
}

export default App;
