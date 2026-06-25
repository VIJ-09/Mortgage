import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../Services/api";

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const [message, setMessage] = useState("Verifying...");
  const token = searchParams.get("token");

  useEffect(() => {
    if (token) {
      api.get(`/auth/verify-email?token=${token}`)
        .then(res => setMessage(res.data))
        .catch(() => setMessage("Verification failed or expired."));
    }
  }, [token]);

  return (
    <div style={{ padding: "40px", textAlign: "center" }}>
      <h2>{message}</h2>
    </div>
  );
}