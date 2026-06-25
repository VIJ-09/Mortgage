import { useNavigate, useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import {
  startNotificationConnection,
  getNotificationConnection,
  disconnectAll,
} from "../Services/chatservice";
import api from "../Services/api";
import { timeAgo } from "../utils/timeAgo";
import { notifyDealUpdated } from "../hooks/useRefetchOnFocus";
import "./Navbar.css";

export default function Navbar({ onToggleTheme, isDark }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);

  const user     = JSON.parse(localStorage.getItem("user"));
  const userName = user?.fullName || user?.name || "Menu";
  const role     = user?.role;

  const isActive = (path) => location.pathname === path;

  // ==========================
  // LOGOUT — disconnect SignalR before clearing session
  // ==========================
  const handleLogout = async () => {
    try {
      await disconnectAll(); // stop both hub connections & reset singletons
    } catch (err) {
      console.error("SignalR disconnect error on logout:", err);
    } finally {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("user");
      navigate("/");
    }
  };

  const goToDashboard = () => {
    if (role === "Broker") navigate("/broker-dashboard");
    if (role === "BrokerageAdmin") navigate("/brokerage-dashboard");
  };

  // ==========================
  // 🔔 Notification Logic
  // ==========================
  useEffect(() => {
    const initNotifications = async () => {
      try {
        const countRes = await api.get("/notifications/unread-count");
        setUnreadCount(countRes.data);

        const listRes = await api.get("/notifications/my");
        setNotifications(listRes.data);

        await startNotificationConnection();
        const connection = getNotificationConnection();
        if (!connection) return;

        connection.off("ReceiveNotification");
        connection.on("ReceiveNotification", (notification) => {
          const normalized = {
            id:           notification.id           ?? notification.Id,
            title:        notification.title        ?? notification.Title,
            message:      notification.message      ?? notification.Message,
            isRead:       notification.isRead       ?? notification.IsRead       ?? false,
            createdAt:    notification.createdAt    ?? notification.CreatedAt,
            type:         notification.type         ?? notification.Type,
            receiverId:   notification.receiverId   ?? notification.ReceiverId,
            receiverRole: notification.receiverRole ?? notification.ReceiverRole,
          };
          setUnreadCount(prev => prev + 1);
          setNotifications(prev => [normalized, ...prev]);
          notifyDealUpdated();
        });

      } catch (err) {
        console.error("Notification init error:", err);
      }
    };

    if (user) initNotifications();

    return () => {
      // Only remove the listener on unmount — do NOT stop the connection
      // here, as the Navbar stays mounted for the full session.
      // The connection is fully stopped only on logout via disconnectAll().
      const connection = getNotificationConnection();
      if (connection) connection.off("ReceiveNotification");
    };
  }, []);

  const handleMarkAsRead = async (id) => {
    try {
      await api.put(`/notifications/mark-as-read/${id}`);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
      setUnreadCount(prev => (prev > 0 ? prev - 1 : 0));
    } catch (err) {
      console.error("Mark single read error:", err);
    }
  };

  const handleMarkAll = async () => {
    try {
      await api.post("/notifications/mark-all-read");
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error("Mark all read error:", err);
    }
  };

  const handleDeleteNotification = async (id) => {
    try {
      await api.delete(`/notifications/${id}`);
      setNotifications(prev => prev.filter(n => n.id !== id));
    } catch (err) {
      console.error("Delete notification error:", err);
    }
  };

  return (
    <nav className="navbar">
      <div className="navbar-container">

        {/* Logo */}
        <div className="logo" onClick={goToDashboard}>
          Mortgage Portal M3
        </div>

        {/* 🔔 Notification Bell */}
        <div className="notif-wrapper">
          <div className="notification-bell">
            🔔
            {unreadCount > 0 && (
              <span className="notif-badge">{unreadCount}</span>
            )}
          </div>

          <div className="notif-dropdown">
            <div className="notif-header">
              <span className="notif-title">Notifications</span>
              {notifications.length > 0 && (
                <button className="notif-mark-all" onClick={handleMarkAll}>
                  Mark all read
                </button>
              )}
            </div>

            <div className="notif-list">
              {notifications.length === 0 ? (
                <p className="notif-empty">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className={`notif-item ${n.isRead ? "read" : "unread"}`}>
                    <div
                      className="notif-message"
                      onClick={() => !n.isRead && handleMarkAsRead(n.id)}
                    >
                      {!n.isRead && <span className="notif-dot" />}
                      <div className="notif-text-wrap">
                        <span className="notif-text">{n.message}</span>
                        <span className="notif-time">{timeAgo(n.createdAt)}</span>
                      </div>
                    </div>
                    <button
                      className="notif-delete"
                      onClick={() => handleDeleteNotification(n.id)}
                    >
                      ✕
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Theme Toggle */}
        <button
          onClick={onToggleTheme}
          className="theme-toggle-btn"
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {isDark ? "☀️" : "🌙"}
        </button>

        {/* Dropdown Menu */}
        <div className="menu-wrapper">
          <button className="menu-btn" onClick={() => setOpen(!open)}>
            {userName} ▼
          </button>

          {open && (
            <div className="dropdown-menu">
              {role === "Broker" && (
                <>
                  <div className={isActive("/broker-dashboard") ? "active-link" : ""} onClick={() => navigate("/broker-dashboard")}>Home</div>
                  <div className={isActive("/broker-deals") ? "active-link" : ""} onClick={() => navigate("/broker-deals")}>My Deals</div>
                  <div className={isActive("/contacts") ? "active-link" : ""} onClick={() => navigate("/contacts")}>Contacts</div>
                  <div className={isActive("/chat") ? "active-link" : ""} onClick={() => navigate("/chat")}>Chat</div>
                  <div className={isActive("/initiate-deal") ? "active-link" : ""} onClick={() => navigate("/initiate-deal")}>Initiate Deal</div>
                </>
              )}

              {role === "BrokerageAdmin" && (
                <>
                  <div className={isActive("/brokerage-dashboard") ? "active-link" : ""} onClick={() => navigate("/brokerage-dashboard")}>Home</div>
                  <div className={isActive("/register/broker") ? "active-link" : ""} onClick={() => navigate("/register/broker")}>Add Broker</div>
                  <div className={isActive("/brokers-under-me") ? "active-link" : ""} onClick={() => navigate("/brokers-under-me")}>Check Brokers Under Me</div>
                  <div className={isActive("/brokerage-properties") ? "active-link" : ""} onClick={() => navigate("/brokerage-properties")}>View Deals</div>
                  <div className={isActive("/admin-contacts") ? "active-link" : ""} onClick={() => navigate("/admin-contacts")}>Contacts</div>
                  <div className={isActive("/chat") ? "active-link" : ""} onClick={() => navigate("/chat")}>Chat</div>
                </>
              )}

              <hr />
              <div className="logout-item" onClick={handleLogout}>Logout</div>
            </div>
          )}
        </div>

      </div>
    </nav>
  );
}
