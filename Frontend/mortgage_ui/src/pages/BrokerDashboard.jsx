import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import api from "../Services/api";
import { useRefetchOnFocus } from "../hooks/useRefetchOnFocus";
import "./BrokerDashboard.css";

export default function BrokerDashboard() {
  const [name, setName] = useState("");
  const [stats, setStats] = useState({ total: 0, pending: 0, accepted: 0, rejected: 0 });
  const [statsLoading, setStatsLoading] = useState(true);

  const fetchStats = useCallback(async () => {
    try {
      const res = await api.get("/auth/properties/broker");
      const properties = res.data;
      setStats({
        total:    properties.length,
        pending:  properties.filter(p => p.deal === "Pending").length,
        accepted: properties.filter(p => p.deal === "Accepted").length,
        rejected: properties.filter(p => p.deal === "Rejected").length,
      });
    } catch { /* ignore */ }
    finally { setStatsLoading(false); }
  }, []);

  useEffect(() => {
    const storedUser = JSON.parse(localStorage.getItem("user"));
    if (storedUser?.fullName) setName(storedUser.fullName);
    else if (storedUser?.name)  setName(storedUser.name);
    fetchStats();
  }, [fetchStats]);

  useRefetchOnFocus(fetchStats);

  const navigate = useNavigate();

  const statCards = [
    { label: "Total Deals",  value: stats.total,    color: "#2563eb", bg: "#eff6ff", tab: "Pending"  },
    { label: "Pending",      value: stats.pending,  color: "#1e3a8a", bg: "#e0e7ff", tab: "Pending"  },
    { label: "Accepted",     value: stats.accepted, color: "#15803d", bg: "#dcfce7", tab: "Accepted" },
    { label: "Rejected",     value: stats.rejected, color: "#b91c1c", bg: "#fee2e2", tab: "Rejected" },
  ];

  return (
    <div className="dashboard-container">
      <div className="dashboard-card">
        <h1 className="welcome-text">
          Welcome, <span>{name}</span> 👋
        </h1>
        <p>Select an option from the menu to get started.</p>

        {/* Stats Cards */}
        <div className="stats-grid">
          {statsLoading ? (
            <p style={{ gridColumn: "span 4", color: "#6b7280" }}>Loading stats...</p>
          ) : (
            statCards.map(card => (
              <div key={card.label} className="stat-card" style={{ background: card.bg }} onClick={() => navigate("/broker-deals", { state: { tab: card.tab } })}>
                <div className="stat-value" style={{ color: card.color }}>{card.value}</div>
                <div className="stat-label" style={{ color: card.color }}>{card.label}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
