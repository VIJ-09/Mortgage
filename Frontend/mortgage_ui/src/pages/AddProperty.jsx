import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../Services/api";
import { useToast } from "../hooks/useToast";
import ToastContainer from "../components/ToastContainer";
import { formatCAD } from "../utils/formatCAD";
import "./AddProperty.css";

export default function AddProperty() {
  const [ownerName, setOwnerName]           = useState("");
  const [last_name, setlast_name]           = useState("");
  const [contact_number, setcontact_number] = useState("");
  const [district, setDistrict]             = useState("");
  const [carpetArea, setCarpetArea]         = useState("");
  const [estimatedValue, setEstimatedValue] = useState("");
  const [submitting, setSubmitting]         = useState(false);

  // Co-applicant
  const [hasCoApplicant, setHasCoApplicant]           = useState(false);
  const [coAppFirstName, setCoAppFirstName]           = useState("");
  const [coAppLastName, setCoAppLastName]             = useState("");
  const [coAppContact, setCoAppContact]               = useState("");
  const [coAppRelation, setCoAppRelation]             = useState("");

  // Success screen
  const [submitted, setSubmitted]       = useState(false);
  const [submittedData, setSubmittedData] = useState(null);

  const [suggestions, setSuggestions]   = useState([]);
  const [loadingAddress, setLoadingAddress] = useState(false);

  const { toasts, addToast, removeToast } = useToast();
  const navigate = useNavigate();

  const fetchAddressSuggestions = async (query) => {
    if (!query || query.length < 3) { setSuggestions([]); return; }
    try {
      setLoadingAddress(true);
      const res  = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${query}`);
      const data = await res.json();
      setSuggestions(data.slice(0, 5));
    } catch { /* silently ignore */ }
    finally { setLoadingAddress(false); }
  };

  const resetForm = () => {
    setOwnerName(""); setlast_name(""); setcontact_number("");
    setDistrict(""); setCarpetArea(""); setEstimatedValue("");
    setHasCoApplicant(false);
    setCoAppFirstName(""); setCoAppLastName("");
    setCoAppContact(""); setCoAppRelation("");
    setSuggestions([]);
    setSubmitted(false); setSubmittedData(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/auth/register-property", {
        ownerName,
        last_name,
        contact_number,
        district,
        carpetArea:        Number(carpetArea),
        estimatedValue:    Number(estimatedValue),
        hasCoApplicant,
        coApplicantFirstName: hasCoApplicant ? coAppFirstName : null,
        coApplicantLastName:  hasCoApplicant ? coAppLastName  : null,
        coApplicantContact:   hasCoApplicant ? coAppContact   : null,
        coApplicantRelation:  hasCoApplicant ? coAppRelation  : null,
      });

      setSubmittedData({
        ownerName, last_name, contact_number, district, carpetArea, estimatedValue,
        hasCoApplicant,
        coAppFirstName, coAppLastName, coAppContact, coAppRelation,
      });
      setSubmitted(true);
    } catch (err) {
      addToast("Failed to register property. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  // =============================================
  // SUCCESS SCREEN
  // =============================================
  if (submitted && submittedData) {
    return (
      <div className="add-property-container">
        <div className="add-property-card success-card">
          <div className="success-icon">✓</div>
          <h2 className="success-title">Property Submitted!</h2>
          <p className="success-sub">
            Your deal has been sent to the admin for review. You'll be notified once a decision is made.
          </p>

          <div className="success-summary">
            <div className="success-summary-row">
              <span className="success-summary-label">Owner</span>
              <span className="success-summary-value">{submittedData.ownerName} {submittedData.last_name}</span>
            </div>
            <div className="success-summary-row">
              <span className="success-summary-label">Contact</span>
              <span className="success-summary-value">{submittedData.contact_number}</span>
            </div>
            <div className="success-summary-row">
              <span className="success-summary-label">District</span>
              <span className="success-summary-value">{submittedData.district}</span>
            </div>
            <div className="success-summary-row">
              <span className="success-summary-label">Carpet Area</span>
              <span className="success-summary-value">{submittedData.carpetArea} sq.ft</span>
            </div>
            <div className="success-summary-row">
              <span className="success-summary-label">Estimated Value</span>
              <span className="success-summary-value success-value-highlight">
                {formatCAD(Number(submittedData.estimatedValue))}
              </span>
            </div>

            {submittedData.hasCoApplicant && (
              <>
                <div className="success-summary-divider" />
                <div className="success-summary-row">
                  <span className="success-summary-label">Co-applicant</span>
                  <span className="success-summary-value">
                    {submittedData.coAppFirstName} {submittedData.coAppLastName}
                  </span>
                </div>
                <div className="success-summary-row">
                  <span className="success-summary-label">Relation</span>
                  <span className="success-summary-value">{submittedData.coAppRelation}</span>
                </div>
                <div className="success-summary-row">
                  <span className="success-summary-label">Co-applicant Contact</span>
                  <span className="success-summary-value">{submittedData.coAppContact}</span>
                </div>
              </>
            )}
          </div>

          <div className="success-actions">
            <button className="success-btn-primary" onClick={() => navigate("/broker-deals")}>
              View My Deals
            </button>
            <button className="success-btn-secondary" onClick={resetForm}>
              Add Another Property
            </button>
          </div>
        </div>
        <ToastContainer toasts={toasts} removeToast={removeToast} />
      </div>
    );
  }

  // =============================================
  // FORM
  // =============================================
  return (
    <div className="add-property-container">
      <div className="add-property-card">
        <h2>Add Property</h2>

        <form onSubmit={handleSubmit}>
          {/* ── Primary Owner ── */}
          <div className="form-section-label">Primary Owner</div>

          <input
            type="text"
            placeholder="First Name"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            required
          />
          <input
            type="text"
            placeholder="Last Name"
            value={last_name}
            onChange={(e) => setlast_name(e.target.value)}
            required
          />
          <input
            type="tel"
            inputMode="numeric"
            placeholder="Contact Number"
            value={contact_number}
            onChange={(e) => setcontact_number(e.target.value.replace(/[^0-9+() -]/g, ""))}
            required
          />

          {/* District with autocomplete */}
          <div style={{ position: "relative" }}>
            <input
              type="text"
              placeholder="District"
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                fetchAddressSuggestions(e.target.value);
              }}
              required
            />
            {loadingAddress && (
              <div className="suggestions" style={{ padding: "10px 14px", fontSize: "13px" }}>
                Searching...
              </div>
            )}
            {suggestions.length > 0 && (
              <ul className="suggestions">
                {suggestions.map((item) => (
                  <li key={item.place_id} onClick={() => { setDistrict(item.display_name); setSuggestions([]); }}>
                    {item.display_name}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <input
            type="number"
            placeholder="Carpet Area (sq.ft)"
            value={carpetArea}
            onChange={(e) => setCarpetArea(e.target.value)}
            required
          />
          <input
            type="number"
            placeholder="Estimated Value (CA$)"
            value={estimatedValue}
            onChange={(e) => setEstimatedValue(e.target.value)}
            required
          />

          {/* ── Co-applicant Toggle ── */}
          <div className="co-app-toggle" onClick={() => setHasCoApplicant(p => !p)}>
            <div className={`co-app-checkbox ${hasCoApplicant ? "checked" : ""}`}>
              {hasCoApplicant && "✓"}
            </div>
            <span className="co-app-toggle-label">Add a co-applicant to this mortgage</span>
          </div>

          {/* ── Co-applicant Fields ── */}
          {hasCoApplicant && (
            <div className="co-app-section">
              <div className="form-section-label">Co-applicant Details</div>
              <input
                type="text"
                placeholder="First Name"
                value={coAppFirstName}
                onChange={(e) => setCoAppFirstName(e.target.value)}
                required
              />
              <input
                type="text"
                placeholder="Last Name"
                value={coAppLastName}
                onChange={(e) => setCoAppLastName(e.target.value)}
                required
              />
              <input
                type="tel"
                inputMode="numeric"
                placeholder="Contact Number"
                value={coAppContact}
                onChange={(e) => setCoAppContact(e.target.value.replace(/[^0-9+() -]/g, ""))}
                required
              />
              <input
                type="text"
                placeholder="Relation to Primary Owner (e.g. Spouse, Parent)"
                value={coAppRelation}
                onChange={(e) => setCoAppRelation(e.target.value)}
                required
              />
            </div>
          )}

          <button type="submit" disabled={submitting}>
            {submitting ? "Submitting..." : "Register Property"}
          </button>
        </form>
      </div>

      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
