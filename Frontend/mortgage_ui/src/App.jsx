import React, { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import LoginBroker from "./pages/LoginBroker";
import BrokerDashboard from "./pages/BrokerDashboard";
import BrokerageDashboard from "./pages/BrokerageDashboard";
import AddBroker from "./pages/AddBroker";
import BrokersUnderMe from "./pages/BrokersUnderMe";
import Navbar from "./pages/Navbar";
import BrokerageProperties from "./pages/BrokerageProperties";
import BrokerChat from "./pages/BrokerChat";
import EditProperty from "./pages/EditProperty";
import VerifyEmail from "./pages/VerifyEmail";
import BrokerDeals from "./pages/BrokerDeals";
import DealDetail from "./pages/DealDetail";
import AdminDealDetail from "./pages/AdminDealDetail";
import InitiateDeal from "./pages/InitiateDeal";
import Contacts from "./pages/Contacts";
import Unauthorized from "./pages/Unauthorized";
import ProtectedRoute from "./protection/ProtectedRoute";
import "./App.css";

function Layout({ children, onToggleTheme, isDark }) {
  return (
    <>
      <Navbar onToggleTheme={onToggleTheme} isDark={isDark} />
      <div>{children}</div>
    </>
  );
}

// Wraps Layout + ProtectedRoute together cleanly
function ProtectedLayout({ children, onToggleTheme, isDark, role }) {
  return (
    <ProtectedRoute role={role}>
      <Layout onToggleTheme={onToggleTheme} isDark={isDark}>
        {children}
      </Layout>
    </ProtectedRoute>
  );
}

export default function App() {
  const [isDark, setIsDark] = useState(() => {
    return localStorage.getItem("theme") === "dark";
  });

  useEffect(() => {
    const html = document.documentElement;
    if (isDark) {
      html.setAttribute("data-theme", "dark");
      localStorage.setItem("theme", "dark");
    } else {
      html.removeAttribute("data-theme");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  const handleToggleTheme = () => setIsDark(prev => !prev);
  const lp = { onToggleTheme: handleToggleTheme, isDark }; // layout props shorthand

  return (
    <BrowserRouter>
      <Routes>

        {/* ── Public routes (no auth required) ── */}
        <Route path="/"             element={<LoginBroker />} />
        <Route path="/login/broker" element={<LoginBroker />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/unauthorized" element={<Unauthorized />} />

        {/* ── Broker-only routes ── */}
        <Route path="/broker-dashboard" element={
          <ProtectedLayout {...lp} role="Broker">
            <BrokerDashboard />
          </ProtectedLayout>
        } />
        <Route path="/broker-deals" element={
          <ProtectedLayout {...lp} role="Broker">
            <BrokerDeals />
          </ProtectedLayout>
        } />
        <Route path="/add-property" element={
          <ProtectedLayout {...lp} role="Broker">
            <InitiateDeal />
          </ProtectedLayout>
        } />
        <Route path="/initiate-deal" element={
          <ProtectedLayout {...lp} role="Broker">
            <InitiateDeal />
          </ProtectedLayout>
        } />
        <Route path="/edit-property/:id" element={
          <ProtectedLayout {...lp} role="Broker">
            <EditProperty />
          </ProtectedLayout>
        } />
        <Route path="/deal/:id" element={
          <ProtectedLayout {...lp} role="Broker">
            <DealDetail />
          </ProtectedLayout>
        } />

        {/* ── Admin-only routes ── */}
        <Route path="/brokerage-dashboard" element={
          <ProtectedLayout {...lp} role="BrokerageAdmin">
            <BrokerageDashboard />
          </ProtectedLayout>
        } />
        <Route path="/brokerage-properties" element={
          <ProtectedLayout {...lp} role="BrokerageAdmin">
            <BrokerageProperties />
          </ProtectedLayout>
        } />
        <Route path="/register/broker" element={
          <ProtectedLayout {...lp} role="BrokerageAdmin">
            <AddBroker />
          </ProtectedLayout>
        } />
        <Route path="/brokers-under-me" element={
          <ProtectedLayout {...lp} role="BrokerageAdmin">
            <BrokersUnderMe />
          </ProtectedLayout>
        } />
        <Route path="/admin-deal/:id" element={
          <ProtectedLayout {...lp} role="BrokerageAdmin">
            <AdminDealDetail />
          </ProtectedLayout>
        } />

        <Route path="/contacts" element={
          <ProtectedLayout {...lp} role="Broker">
            <Contacts />
          </ProtectedLayout>
        } />
        <Route path="/admin-contacts" element={
          <ProtectedLayout {...lp} role="BrokerageAdmin">
            <Contacts />
          </ProtectedLayout>
        } />

        {/* ── Shared authenticated routes (any logged-in role) ── */}
        <Route path="/chat" element={
          <ProtectedLayout {...lp}>
            <BrokerChat />
          </ProtectedLayout>
        } />

      </Routes>
    </BrowserRouter>
  );
}
