import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import api from "../Services/api";
import { useRefetchOnFocus } from "../hooks/useRefetchOnFocus";
import "./BrokerageDashboard.css";

export default function BrokerageDashboard() {
  const [name, setName] = useState("");
  const [stats, setStats] = useState({
    total: 0, pending: 0, accepted: 0, rejected: 0, brokers: 0
  });
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const fetchStats = useCallback(async () => {
    try {
      const [propsRes, brokersRes] = await Promise.all([
        api.get("/auth/properties/my-brokerage"),
        api.get("/auth/with-admin"),
      ]);
      const properties = propsRes.data;
      setStats({
        total:    properties.length,
        pending:  properties.filter(p => p.deal === "Pending").length,
        accepted: properties.filter(p => p.deal === "Accepted").length,
        rejected: properties.filter(p => p.deal === "Rejected").length,
        brokers:  brokersRes.data.length,
      });
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem("user"));
    if (storedUser?.name) setName(storedUser.name);
    else if (storedUser?.fullName) setName(storedUser.fullName);
    fetchStats();
  }, [fetchStats]);

  useRefetchOnFocus(fetchStats);

  const statCards = [
    {
      label: "Total Deals",
      value: stats.total,
      icon: "📋",
      color: "var(--primary)",
      bg: "var(--primary-light)",
      nav: () => navigate("/brokerage-properties"),
    },
    {
      label: "Pending Review",
      value: stats.pending,
      icon: "⏳",
      color: "#d97706",
      bg: "#fef3c7",
      nav: () => navigate("/brokerage-properties", { state: { tab: "new" } }),
    },
    {
      label: "Accepted",
      value: stats.accepted,
      icon: "✅",
      color: "var(--success)",
      bg: "var(--success-light)",
      nav: () => navigate("/brokerage-properties", { state: { tab: "past" } }),
    },
    {
      label: "Rejected",
      value: stats.rejected,
      icon: "❌",
      color: "var(--danger)",
      bg: "var(--danger-light)",
      nav: () => navigate("/brokerage-properties", { state: { tab: "past" } }),
    },
    {
      label: "Brokers",
      value: stats.brokers,
      icon: "👥",
      color: "#7c3aed",
      bg: "#ede9fe",
      nav: () => navigate("/brokers-under-me"),
    },
  ];

  return (
    <div className="admin-dashboard-container">
      <div className="admin-dashboard-inner">

        {/* Header */}
        <div className="admin-welcome-section">
          <div>
            <h1 className="admin-welcome-text">
              Welcome back, <span>{name}</span> 👋
            </h1>
            <p className="admin-welcome-sub">
              Here's an overview of your brokerage activity.
            </p>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="admin-stats-grid">
          {loading ? (
            <p className="admin-stats-loading">Loading stats...</p>
          ) : (
            statCards.map(card => (
              <div
                key={card.label}
                className="admin-stat-card"
                style={{ background: card.bg, "--card-accent": card.color }}
                onClick={card.nav}
              >
                <div className="admin-stat-icon">{card.icon}</div>
                <div className="admin-stat-value" style={{ color: card.color }}>
                  {card.value}
                </div>
                <div className="admin-stat-label" style={{ color: card.color }}>
                  {card.label}
                </div>
                <div className="admin-stat-arrow" style={{ color: card.color }}>→</div>
              </div>
            ))
          )}
        </div>

        {/* Quick actions */}
        <div className="admin-quick-actions">
          <button onClick={() => navigate("/brokerage-properties", { state: { tab: "new" } })} className="admin-action-btn primary">
            Review Pending Deals
          </button>
          <button onClick={() => navigate("/register/broker")} className="admin-action-btn">
            Add New Broker
          </button>
          <button onClick={() => navigate("/chat")} className="admin-action-btn">
            Open Chat
          </button>
        </div>

      </div>
    </div>
  );
}
