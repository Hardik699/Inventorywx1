import { lazy, Suspense } from "react";
import { Navigate, Routes, Route, useLocation } from "react-router-dom";

const Index = lazy(() => import("./pages/Index"));
const Login = lazy(() => import("./pages/Login"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const HRDashboard = lazy(() => import("./pages/HRDashboard"));
const EmployeeDetailsPage = lazy(() => import("./pages/EmployeeDetailsPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Salary = lazy(() => import("./pages/Salary"));
const PayslipPage = lazy(() => import("./pages/PayslipPage"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Inventory = lazy(() => import("./pages/Inventory"));
const IT = lazy(() => import("./pages/IT"));
const ITDashboard = lazy(() => import("./pages/ITDashboard"));
const ITPreviewPage = lazy(() => import("./pages/ITPreviewPage"));
const SystemInfo = lazy(() => import("./pages/SystemInfo"));
const SystemInfoDetail = lazy(() => import("./pages/SystemInfoDetail"));
const PCLaptopInfo = lazy(() => import("./pages/PCLaptopInfo"));
const DemoDataView = lazy(() => import("./pages/DemoDataView"));
const GoogleSheetsConfig = lazy(() => import("./pages/GoogleSheetsConfig"));
const GoogleAppsScriptConfig = lazy(() => import("./pages/GoogleAppsScriptConfig"));
const LoginLogs = lazy(() => import("./pages/LoginLogs"));
const Helpdesk = lazy(() => import("./pages/Helpdesk"));
const HelpdeskSettings = lazy(() => import("./pages/HelpdeskSettings"));
const UserManagement = lazy(() => import("./pages/UserManagement"));
const PCMonitorDashboard = lazy(() => import("./pages/PCMonitorDashboard"));

export default function App() {
  const location = useLocation();
  const inventoryOnly = typeof window !== "undefined" && localStorage.getItem("inventoryOnly") === "true";
  if (inventoryOnly && location.pathname !== "/login" && !location.pathname.startsWith("/inventory")) {
    return <Navigate to="/inventory" replace />;
  }

  return (
    <Suspense fallback={<div role="status" className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">Loading page…</div>}>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/login" element={<Login />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/hr" element={<HRDashboard />} />
        <Route path="/employee/:employeeId" element={<EmployeeDetailsPage />} />
        <Route path="/salary" element={<Salary />} />
        <Route path="/payslip" element={<PayslipPage />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/deshbord" element={<Dashboard />} />
        <Route path="/inventory" element={<Inventory />} />
        <Route path="/it" element={<IT />} />
        <Route path="/it-dashboard" element={<ITDashboard />} />
        <Route path="/pc-monitor" element={<PCMonitorDashboard />} />
        <Route path="/it-deshbord" element={<ITDashboard />} />
        <Route path="/it-preview/:id" element={<ITPreviewPage />} />
        <Route path="/system-info" element={<SystemInfo />} />
        <Route path="/system-info/:slug" element={<SystemInfoDetail />} />
        <Route path="/pc-laptop-info" element={<PCLaptopInfo />} />
        <Route path="/demo-data" element={<DemoDataView />} />
        <Route path="/google-sheets-config" element={<GoogleSheetsConfig />} />
        <Route
          path="/google-apps-script-config"
          element={<GoogleAppsScriptConfig />}
        />
        <Route path="/login-logs" element={<LoginLogs />} />
        <Route path="/helpdesk" element={<Helpdesk />} />
        <Route path="/helpdesk/settings" element={<HelpdeskSettings />} />
        <Route path="/users" element={<UserManagement />} />
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
