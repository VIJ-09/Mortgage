import React, { useEffect, useState, useRef } from "react";
import { useLocation } from "react-router-dom";
import { startChatConnection, getChatConnection } from "../Services/chatservice";
import api from "../Services/api";
import "./BrokerChat.css";

function getInitials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join("");
}

function formatTime(date) {
  if (!date) return "";
  const d = new Date(date);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function Chat() {
  const [messages, setMessages]         = useState([]);
  const [message, setMessage]           = useState("");
  const [brokers, setBrokers]           = useState([]);
  const [selectedBrokerId, setSelectedBrokerId] = useState(null);
  const [selectedBrokerName, setSelectedBrokerName] = useState("");
  const [sidebarOpen, setSidebarOpen]   = useState(false);

  const chatEndRef  = useRef(null);
  const inputRef    = useRef(null);
  const location    = useLocation();

  const user          = JSON.parse(localStorage.getItem("user"));
  const role          = user?.role;
  const currentUserId = user?.userId;
  const adminName     = user?.name || "Admin";

  const receiverId =
    role === "Broker" ? user?.adminUserId : selectedBrokerId;

  // ── Fetch broker list (admin only) ─────────────────────────────
  useEffect(() => {
    if (role === "BrokerageAdmin") {
      api.get("/auth/with-admin").then(res => {
        setBrokers(res.data);
        const incomingId = location.state?.brokerId;
        if (incomingId) {
          const match = res.data.find(
            b => b.brokerId.toString() === incomingId.toString()
          );
          setSelectedBrokerId(incomingId.toString());
          if (match) setSelectedBrokerName(match.brokerName);
        }
      });
    }
  }, [role]);

  // ── SignalR connection + listener ───────────────────────────────
  useEffect(() => {
    let connection;

    const connect = async () => {
      await startChatConnection();
      connection = getChatConnection();
      if (!connection) return;

      connection.off("ReceiveMessage");
      connection.on("ReceiveMessage", payload => {
        if (
          payload.senderId == receiverId ||
          payload.senderId == currentUserId
        ) {
          setMessages(prev => [
            ...prev,
            { ...payload, receivedAt: new Date().toISOString() },
          ]);
        }
      });
    };

    connect();
    return () => { if (connection) connection.off("ReceiveMessage"); };
  }, [receiverId, currentUserId]);

  // Clear messages when switching broker
  useEffect(() => { setMessages([]); }, [receiverId]);

  // Auto-scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const selectBroker = (broker) => {
    setSelectedBrokerId(broker.brokerId.toString());
    setSelectedBrokerName(broker.brokerName);
    setSidebarOpen(false);
    inputRef.current?.focus();
  };

  const sendMessage = async () => {
    if (!message.trim() || !receiverId) return;
    const connection = getChatConnection();
    if (!connection) return;
    await connection.invoke("SendPrivateMessage", receiverId.toString(), message);
    setMessage("");
    inputRef.current?.focus();
  };

  // ── Determine chat header info ──────────────────────────────────
  const chatWithName =
    role === "Broker"
      ? adminName
      : selectedBrokerName || null;

  const chatWithInitials = chatWithName ? getInitials(chatWithName) : null;

  return (
    <div className="chat-root">

      {/* ── Sidebar (admin only) ─────────────────────────────── */}
      {role === "BrokerageAdmin" && (
        <>
          {/* Mobile overlay */}
          {sidebarOpen && (
            <div
              className="chat-sidebar-overlay"
              onClick={() => setSidebarOpen(false)}
            />
          )}

          <aside className={`chat-sidebar ${sidebarOpen ? "open" : ""}`}>
            <div className="chat-sidebar-header">
              <span className="chat-sidebar-title">Conversations</span>
              <span className="chat-sidebar-count">{brokers.length}</span>
            </div>

            <div className="chat-sidebar-list">
              {brokers.length === 0 && (
                <div className="chat-sidebar-empty">No brokers yet.</div>
              )}
              {brokers.map(b => {
                const isActive = selectedBrokerId === b.brokerId.toString();
                return (
                  <div
                    key={b.brokerId}
                    className={`chat-contact ${isActive ? "active" : ""}`}
                    onClick={() => selectBroker(b)}
                  >
                    <div className="chat-contact-avatar">
                      {getInitials(b.brokerName)}
                      <span className="chat-contact-dot" />
                    </div>
                    <div className="chat-contact-info">
                      <div className="chat-contact-name">{b.brokerName}</div>
                      <div className="chat-contact-role">Broker</div>
                    </div>
                    {isActive && <div className="chat-contact-active-bar" />}
                  </div>
                );
              })}
            </div>
          </aside>
        </>
      )}

      {/* ── Main chat panel ──────────────────────────────────── */}
      <div className="chat-main">

        {/* Chat header */}
        <div className="chat-header">
          {/* Mobile hamburger for admin */}
          {role === "BrokerageAdmin" && (
            <button
              className="chat-hamburger"
              onClick={() => setSidebarOpen(o => !o)}
              title="Open contacts"
            >
              ☰
            </button>
          )}

          {chatWithInitials ? (
            <div className="chat-header-avatar">{chatWithInitials}</div>
          ) : (
            <div className="chat-header-avatar placeholder">💬</div>
          )}

          <div className="chat-header-info">
            {chatWithName ? (
              <>
                <div className="chat-header-name">{chatWithName}</div>
                <div className="chat-header-status">
                  <span className="chat-status-dot" /> Online
                </div>
              </>
            ) : (
              <div className="chat-header-name muted">
                Select a broker to start chatting
              </div>
            )}
          </div>
        </div>

        {/* Message window */}
        <div className="chat-window">
          {!receiverId ? (
            <div className="chat-empty">
              <div className="chat-empty-icon">💬</div>
              <div className="chat-empty-title">No conversation selected</div>
              <p className="chat-empty-sub">
                Choose a broker from the left panel to open a conversation.
              </p>
            </div>
          ) : messages.length === 0 ? (
            <div className="chat-empty">
              <div className="chat-empty-icon">👋</div>
              <div className="chat-empty-title">No messages yet</div>
              <p className="chat-empty-sub">
                Say hello to {chatWithName}!
              </p>
            </div>
          ) : (
            <>
              {messages.map((m, index) => {
                const isMine = m.senderId?.toString() === currentUserId?.toString();
                const showSender =
                  index === 0 ||
                  messages[index - 1]?.senderId?.toString() !== m.senderId?.toString();

                return (
                  <div
                    key={index}
                    className={`chat-msg-group ${isMine ? "mine" : "theirs"}`}
                  >
                    {/* Avatar — only for first in a group, other side */}
                    {!isMine && showSender && (
                      <div className="chat-msg-avatar">
                        {getInitials(m.senderName || chatWithName || "?")}
                      </div>
                    )}

                    <div className="chat-msg-content">
                      {showSender && !isMine && (
                        <span className="chat-msg-sender">{m.senderName}</span>
                      )}
                      <div className="chat-bubble-wrap">
                        <div className={`chat-bubble ${isMine ? "mine" : "theirs"}`}>
                          {m.message}
                        </div>
                        <span className="chat-msg-time">
                          {formatTime(m.receivedAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input bar */}
        <div className={`chat-input-bar ${!receiverId ? "disabled" : ""}`}>
          <input
            ref={inputRef}
            className="chat-input"
            value={message}
            onChange={e => setMessage(e.target.value)}
            placeholder={
              receiverId
                ? `Message ${chatWithName || ""}…`
                : "Select a broker to start chatting"
            }
            disabled={!receiverId}
            onKeyDown={e => e.key === "Enter" && !e.shiftKey && sendMessage()}
          />
          <button
            className="chat-send-btn"
            onClick={sendMessage}
            disabled={!receiverId || !message.trim()}
            title="Send message"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M22 2L11 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>

      </div>
    </div>
  );
}
