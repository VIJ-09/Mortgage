import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { useToast } from "../hooks/useToast";
import ToastContainer from "../components/ToastContainer";
import "./Login.css";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading]   = useState(false);
  const [sessionMsg, setSessionMsg] = useState("");

  const navigate = useNavigate();
  const location = useLocation();
  const { toasts, addToast, removeToast } = useToast();

  const params   = new URLSearchParams(location.search);
  const fromDeal = params.get("fromDeal");

  // Check if user was redirected due to session expiry
  useEffect(() => {
    const reason = sessionStorage.getItem("logout_reason");
    if (reason === "session_expired") {
      setSessionMsg("Your session has expired. Please log in again to continue.");
    } else if (reason === "inactivity") {
      setSessionMsg("You were logged out after 1 hour of inactivity. Please log in again.");
    }
    if (reason) sessionStorage.removeItem("logout_reason");
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await axios.post(
        "https://localhost:7171/api/auth/login",
        { username, password }
      );

      if (res.data.token) {
        localStorage.setItem("accessToken", res.data.token);
        localStorage.setItem("user", JSON.stringify(res.data.user));

        const role = res.data.user.role;

        if (role === "BrokerageAdmin") {
          navigate(fromDeal === "true" ? "/brokerage-properties" : "/brokerage-dashboard");
        } else if (role === "Broker") {
          navigate("/broker-dashboard");
        }
      }
    } catch (err) {
      console.error("Login failed:", err?.response?.data || err.message);

      // Show specific message from server if available, else generic
      const serverMsg = err?.response?.data;
      const message   = typeof serverMsg === "string" && serverMsg.length < 100
        ? serverMsg
        : "Invalid email or password. Please try again.";

      addToast(message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <form onSubmit={handleLogin}>
        <h2>Login</h2>

        {/* Session expiry banner */}
        {sessionMsg && (
          <div className="login-session-banner">
            <span>⏱</span>
            <span>{sessionMsg}</span>
          </div>
        )}

        <input
          type="text"
          placeholder="Email or Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <button type="submit" disabled={loading}>
          {loading ? "Logging in…" : "Login"}
        </button>
      </form>

      {/* Toast lives here because LoginBroker has no Navbar/layout wrapper */}
      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
