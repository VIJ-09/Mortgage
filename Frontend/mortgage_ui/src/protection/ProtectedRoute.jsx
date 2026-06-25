import { Navigate } from "react-router-dom";
import { isTokenExpired } from "../Services/api";

export default function ProtectedRoute({ children, role }) {
  const token = localStorage.getItem("accessToken");
  const user  = JSON.parse(localStorage.getItem("user") || "null");

  // Not logged in at all → back to login
  if (!token || !user) {
    return <Navigate to="/" replace />;
  }

  // Token is expired → clear session and redirect with reason
  if (isTokenExpired(token)) {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("user");
    sessionStorage.setItem("logout_reason", "session_expired");
    return <Navigate to="/" replace />;
  }

  // Logged in but wrong role → unauthorized page
  if (role && user.role !== role) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
}
