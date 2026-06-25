import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getBrokersUnderMe } from "../Services/brokerageService";
import "./BrokersUnderMe.css";

function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join("");
}

// Cycles through a set of accent colours per card index
const AVATAR_COLORS = [
  { bg: "#f5f3ff", color: "#7c3aed" },
  { bg: "#d1fae5", color: "#059669" },
  { bg: "#fef3c7", color: "#d97706" },
  { bg: "#fee2e2", color: "#dc2626" },
  { bg: "#e0f2fe", color: "#0284c7" },
  { bg: "#fce7f3", color: "#db2777" },
];

export default function BrokersUnderMe() {
  const [brokers, setBrokers]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const navigate                = useNavigate();

  useEffect(() => {
    const fetchBrokers = async () => {
      try {
        const token = localStorage.getItem("accessToken");
        const res   = await getBrokersUnderMe(token);
        setBrokers(res.data);
      } catch (err) {
        console.error("Error fetching brokers:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchBrokers();
  }, []);

  if (loading) {
    return (
      <div className="bum-page">
        <div className="bum-loading">
          <div className="bum-loading-spinner" />
          <span>Loading brokers…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bum-page">

      {/* Header */}
      <div className="bum-header">
        <div>
          <h2 className="bum-title">Your Brokers</h2>
          <p className="bum-subtitle">
            {brokers.length === 0
              ? "No brokers registered yet"
              : `${brokers.length} broker${brokers.length !== 1 ? "s" : ""} under your brokerage`}
          </p>
        </div>
        <button className="bum-add-btn" onClick={() => navigate("/register/broker")}>
          ➕ Add Broker
        </button>
      </div>

      {/* Empty state */}
      {brokers.length === 0 ? (
        <div className="bum-empty">
          <div className="bum-empty-icon">👥</div>
          <div className="bum-empty-title">No brokers yet</div>
          <p className="bum-empty-sub">
            Add your first broker to get started. They'll be able to submit
            deals on behalf of your brokerage.
          </p>
          <button className="bum-empty-action" onClick={() => navigate("/register/broker")}>
            ➕ Add Your First Broker
          </button>
        </div>
      ) : (
        <div className="bum-grid">
          {brokers.map((broker, i) => {
            const colors  = AVATAR_COLORS[i % AVATAR_COLORS.length];
            const initials = getInitials(broker.brokerName);
            return (
              <div className="bum-card" key={broker.brokerId}>

                {/* Top accent bar inherits colour from card variant */}
                <div className="bum-card-bar" style={{ background: colors.color }} />

                <div className="bum-card-body">
                  {/* Avatar */}
                  <div
                    className="bum-avatar"
                    style={{ background: colors.bg, color: colors.color }}
                  >
                    {initials}
                  </div>

                  {/* Info */}
                  <div className="bum-info">
                    <div className="bum-name">{broker.brokerName}</div>
                    <div className="bum-email">{broker.email}</div>
                  </div>

                  {/* Role badge */}
                  <span className="bum-badge">Broker</span>
                </div>

                {/* Footer */}
                <div className="bum-card-footer">
                  <span className="bum-id">ID · {broker.brokerId}</span>
                  <button
                    className="bum-chat-btn"
                    onClick={e => {
                      e.stopPropagation();
                      navigate("/chat", { state: { brokerId: broker.brokerId } });
                    }}
                  >
                    💬 Chat
                  </button>
                </div>

              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
