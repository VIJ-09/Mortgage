import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import { registerBroker } from "../Services/AuthService";
import "./addBroker.css";

export default function AddBroker() {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    Name: "",
    Email: "",
    Password: "",
  });

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const token = localStorage.getItem("accessToken");
    const decoded = jwtDecode(token);
    const adminId = decoded["http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"];

    const payload = {
      BAdmin: parseInt(adminId),
      Name: formData.Name,
      Email: formData.Email,
      Password: formData.Password,
    };

    try {
      await registerBroker(payload);
      alert("Broker added successfully!");
      navigate("/brokerage-dashboard");
    } catch (error) {
      console.log("Status:", error.response?.status);
      console.log("Backend Message:", error.response?.data);
      alert("Failed to add broker");
    }
  };

  return (
    <div className="add-broker-container">
      <div className="add-broker-card">
        <h2>Add New Broker</h2>

        <form onSubmit={handleSubmit}>
          <input
            type="text"
            name="Name"
            placeholder="Broker Name"
            value={formData.Name}
            onChange={handleChange}
            required
          />

          <input
            type="email"
            name="Email"
            placeholder="Broker Email"
            value={formData.Email}
            onChange={handleChange}
            required
          />

          <input
            type="password"
            name="Password"
            placeholder="Password"
            value={formData.Password}
            onChange={handleChange}
            required
          />

          <button type="submit">Add Broker</button>
        </form>
      </div>
    </div>
  );
}
