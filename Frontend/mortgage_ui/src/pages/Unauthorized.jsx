import { useNavigate } from "react-router-dom";
import "./Unauthorized.css";

export default function Unauthorized() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user") || "null");

  const goHome = () => {
    if (!user) { navigate("/"); return; }
    if (user.role === "Broker") navigate("/broker-dashboard");
    else if (user.role === "BrokerageAdmin") navigate("/brokerage-dashboard");
    else navigate("/");
  };

  return (
    <div className="unauth-container">
      <div className="unauth-card">
        <div className="unauth-code">403</div>
        <h1 className="unauth-title">Access Denied</h1>
        <p className="unauth-message">
          You don't have permission to view this page.
          {user && <> This area is restricted to a different account type.</>}
        </p>
        <button className="unauth-btn" onClick={goHome}>
          Take me home
        </button>
      </div>
    </div>
  );
}
