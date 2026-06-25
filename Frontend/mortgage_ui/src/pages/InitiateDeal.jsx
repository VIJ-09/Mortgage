import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../Services/api";
import { useToast } from "../hooks/useToast";
import ToastContainer from "../components/ToastContainer";
import { formatCAD } from "../utils/formatCAD";
import AddressAutocomplete from "../components/AddressAutocomplete";
import { convertToPdf, SUPPORTED_EXTENSIONS, SUPPORTED_LABEL, isSupported } from "../utils/convertToPdf";
import "./InitiateDeal.css";

const STEPS = [
  { id: 1, label: "Property",  icon: "🏠" },
  { id: 2, label: "User",      icon: "👤" },
  { id: 3, label: "Mortgage",  icon: "📄" },
  { id: 4, label: "Lender",    icon: "🏦" },
  { id: 5, label: "Documents", icon: "📎" },
];

const CANADIAN_BANKS = ["TD Canada Trust","RBC Royal Bank","Scotiabank","BMO Bank of Montreal","CIBC","National Bank of Canada"];
const MORTGAGE_TERMS = ["6 months","1 year","2 years","3 years","4 years","5 years","7 years","10 years"];
const PAYMENT_FREQS  = ["Monthly","Semi-Monthly","Bi-Weekly","Weekly","Accelerated Bi-Weekly","Accelerated Weekly"];

const emptyProperty = () => ({ district: "", carpetArea: "", estimatedValue: "", subjectProperty: "" });

export default function InitiateDeal() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toasts, addToast, removeToast } = useToast();

  const [step, setStep]                   = useState(1);
  const [submitting, setSubmitting]       = useState(false);
  const [submitted, setSubmitted]         = useState(false);
  const [submittedData, setSubmittedData] = useState(null);

  // Step 1
  const [properties, setProperties] = useState([emptyProperty()]);

  const updateProperty = (idx, field, val) =>
    setProperties(prev => prev.map((p, i) => i === idx ? { ...p, [field]: val } : p));

  const addProperty = () => {
    const newIdx = properties.length;
    setProperties(prev => [...prev, emptyProperty()]);
    setMortgagePropIndices(prev => [...prev, newIdx]);
  };

  const removeProperty = (idx) => {
    setProperties(prev => prev.filter((_, i) => i !== idx));
    setMortgagePropIndices(prev =>
      prev.filter(i => i !== idx).map(i => i > idx ? i - 1 : i)
    );
  };

  // Step 2
  const [user, setUser] = useState({
    ownerName: "", last_name: "", contact_number: "", ownerAddress: "",
    hasCoApplicant: false,
    coApplicantFirstName: "", coApplicantLastName: "",
    coApplicantContact: "", coApplicantRelation: "",
  });

  const [contacts, setContacts]               = useState([]);
  const [contactSearch, setContactSearch]     = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [contactsLoaded, setContactsLoaded]   = useState(false);
  const searchRef = useRef(null);

  const loadContacts = useCallback(async () => {
    if (contactsLoaded) return;
    try {
      const res = await api.get("/contacts");
      setContacts(res.data);
      setContactsLoaded(true);
    } catch { /* silently ignore */ }
  }, [contactsLoaded]);

  useEffect(() => { if (step === 2) loadContacts(); }, [step, loadContacts]);

  const contactSuggestions = React.useMemo(() => {
    if (!contactSearch.trim()) return [];
    const q = contactSearch.toLowerCase();
    const seen = new Set();
    return contacts
      .filter(c => `${c.firstName} ${c.lastName}`.toLowerCase().includes(q))
      .filter(c => {
        const key = `${c.firstName}|${c.lastName}|${c.contactNumber || ""}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 6);
  }, [contacts, contactSearch]);

  const applyContact = (c) => {
    setUsr("ownerName",      c.firstName     || "");
    setUsr("last_name",      c.lastName      || "");
    setUsr("contact_number", c.contactNumber || "");
    setUsr("ownerAddress",   c.address       || "");
    setContactSearch(`${c.firstName} ${c.lastName}`);
    setShowSuggestions(false);
  };

  useEffect(() => {
    const handler = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target))
        setShowSuggestions(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Step 3
  const [mortgage, setMortgage] = useState({
    mortgageTerm: "", downPayment: "", loanAmount: "", paymentFrequency: "", notes: "",
  });
  const [mortgagePropIndices, setMortgagePropIndices] = useState([0]);

  useEffect(() => {
    const prefill = location.state?.prefill;
    if (!prefill) return;
    if (prefill.properties?.length)  setProperties(prefill.properties);
    if (prefill.user)                setUser(prefill.user);
    if (prefill.mortgage)            setMortgage(prefill.mortgage);
    if (prefill.mortgagePropIndices) setMortgagePropIndices(prefill.mortgagePropIndices);
    if (prefill.lender)              setLender(prefill.lender);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleMortgageProp = (idx) =>
    setMortgagePropIndices(prev =>
      prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx].sort((a, b) => a - b)
    );

  // Step 4
  const [lender, setLender] = useState({
    bankName: "", branchName: "", branchContact: "",
    advisorName: "", advisorContact: "", referenceNumber: "",
  });

  // Step 5 - documents
  const [dealId, setDealId]               = useState(null);
  const [docFiles, setDocFiles]           = useState([]);
  const [uploadedDocs, setUploadedDocs]   = useState([]);
  const [uploading, setUploading]         = useState(false);
  const [converting, setConverting]       = useState(false);
  const [convertStatus, setConvertStatus] = useState("");
  const [uploadErrors, setUploadErrors]   = useState([]);
  const fileInputRef = useRef(null);

  // Convert any supported file to PDF, then stage it
  const addValidFiles = async (rawFiles) => {
    const allFiles    = Array.from(rawFiles);
    const supported   = allFiles.filter(isSupported);
    const unsupported = allFiles.filter(f => !isSupported(f));
    if (unsupported.length > 0)
      addToast(`Unsupported: ${unsupported.map(f => f.name).join(", ")}. Supported: ${SUPPORTED_LABEL}`, "error");
    if (supported.length === 0) return;
    setConverting(true);
    for (const file of supported) {
      try {
        const pdf = await convertToPdf(file, msg => setConvertStatus(msg));
        setDocFiles(prev => prev.some(f => f.name === pdf.name) ? prev : [...prev, pdf]);
      } catch (err) {
        addToast(`Could not convert ${file.name}: ${err.message}`, "error");
      }
    }
    setConverting(false);
    setConvertStatus("");
  };

  const handleFileSelect = (e) => {
    addValidFiles(e.target.files);
    e.target.value = "";
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.currentTarget.classList.remove("dragging");
    addValidFiles(e.dataTransfer.files);
  };

  const removeDocFile = (name) => setDocFiles(prev => prev.filter(f => f.name !== name));

  const handleUpload = async () => {
    if (!dealId || docFiles.length === 0) { finishDeal(); return; }
    setUploading(true);
    setUploadErrors([]);
    try {
      const form = new FormData();
      docFiles.forEach(f => form.append("files", f));
      const res = await api.post(`/documents/${dealId}`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setUploadedDocs(res.data.uploaded || []);
      if (res.data.errors?.length) setUploadErrors(res.data.errors);
      setDocFiles([]);
      finishDeal();
    } catch {
      addToast("Document upload failed. You can upload later from the deal page.", "error");
      finishDeal();
    } finally {
      setUploading(false);
    }
  };

  const finishDeal = () => {
    setSubmittedData({ properties, user, mortgage, lender });
    setSubmitted(true);
  };

  const setUsr = (f, v) => setUser(u => ({ ...u, [f]: v }));
  const setMtg = (f, v) => setMortgage(m => ({ ...m, [f]: v }));
  const setLnd = (f, v) => setLender(l => ({ ...l, [f]: v }));

  const formatFileSize = (bytes) => {
    if (!bytes) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const canProceed = () => {
    if (step === 1)
      return properties.every(p => p.district && p.carpetArea && p.estimatedValue && p.subjectProperty);
    if (step === 2) {
      const base = user.ownerName && user.last_name && user.contact_number && user.ownerAddress;
      if (!base) return false;
      if (user.hasCoApplicant)
        return user.coApplicantFirstName && user.coApplicantLastName &&
               user.coApplicantContact   && user.coApplicantRelation;
      return true;
    }
    if (step === 3)
      return mortgage.mortgageTerm && mortgage.downPayment &&
             mortgage.loanAmount && mortgage.paymentFrequency &&
             mortgagePropIndices.length > 0;
    if (step === 4) return lender.bankName && lender.advisorName;
    return true;
  };

  const next = () => { if (canProceed()) setStep(s => s + 1); };
  const back = () => setStep(s => s - 1);

  const handleSubmitDeal = async () => {
    setSubmitting(true);
    try {
      const commonPayload = {
        ownerName:            user.ownerName,
        last_name:            user.last_name,
        contact_number:       user.contact_number,
        ownerAddress:         user.ownerAddress,
        hasCoApplicant:       user.hasCoApplicant,
        coApplicantFirstName: user.hasCoApplicant ? user.coApplicantFirstName : null,
        coApplicantLastName:  user.hasCoApplicant ? user.coApplicantLastName  : null,
        coApplicantContact:   user.hasCoApplicant ? user.coApplicantContact   : null,
        coApplicantRelation:  user.hasCoApplicant ? user.coApplicantRelation  : null,
        mortgage: {
          mortgageTerm:            mortgage.mortgageTerm,
          paymentFrequency:        mortgage.paymentFrequency,
          downPayment:             Number(mortgage.downPayment),
          loanAmount:              Number(mortgage.loanAmount),
          notes:                   mortgage.notes || null,
          mortgagePropertyIndices: mortgagePropIndices.join(","),
        },
        lender: {
          bankName:        lender.bankName,
          branchName:      lender.branchName      || null,
          branchContact:   lender.branchContact   || null,
          advisorName:     lender.advisorName,
          advisorContact:  lender.advisorContact  || null,
          referenceNumber: lender.referenceNumber || null,
        },
      };

      const [primary, ...rest] = properties;
      const res = await api.post("/auth/register-property", {
        ...commonPayload,
        district:             primary.district,
        carpetArea:           Number(primary.carpetArea),
        estimatedValue:       Number(primary.estimatedValue),
        subjectProperty:      primary.subjectProperty || null,
        additionalProperties: rest.length > 0 ? rest.map(p => ({
          district:        p.district,
          subjectProperty: p.subjectProperty || null,
          carpetArea:      Number(p.carpetArea),
          estimatedValue:  Number(p.estimatedValue),
        })) : null,
      });

      const newDealId = res.data?.dealId || res.data?.id || null;
      setDealId(newDealId);
      setStep(5);
    } catch {
      addToast("Failed to initiate deal. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAll = () => {
    setStep(1);
    setProperties([emptyProperty()]);
    setUser({ ownerName: "", last_name: "", contact_number: "", ownerAddress: "", hasCoApplicant: false,
              coApplicantFirstName: "", coApplicantLastName: "", coApplicantContact: "", coApplicantRelation: "" });
    setMortgage({ mortgageTerm: "", downPayment: "", loanAmount: "", paymentFrequency: "", notes: "" });
    setMortgagePropIndices([0]);
    setLender({ bankName: "", branchName: "", branchContact: "", advisorName: "", advisorContact: "", referenceNumber: "" });
    setDocFiles([]); setUploadedDocs([]); setUploadErrors([]);
    setSubmitted(false); setSubmittedData(null);
  };

  // Success screen
  if (submitted && submittedData) {
    const d = submittedData;
    return (
      <div className="id-container">
        <div className="id-card id-success-card">
          <div className="id-success-icon">✓</div>
          <h2 className="id-success-title">Deal Initiated!</h2>
          <p className="id-success-sub">
            Your deal has been submitted for admin review with {d.properties.length} {d.properties.length > 1 ? "properties" : "property"}.
            You'll be notified once a decision is made.
          </p>
          <div className="id-success-grid">
            <div className="id-success-section" style={{ gridColumn: d.properties.length > 1 ? "span 2" : undefined }}>
              <div className="id-success-section-title">🏠 {d.properties.length > 1 ? "Properties" : "Property"}</div>
              {d.properties.map((p, i) => (
                <React.Fragment key={i}>
                  {d.properties.length > 1 && <div className="id-success-prop-label">Property {i + 1}</div>}
                  <div className="id-success-row"><span>Subject Property</span><span>{p.subjectProperty}</span></div>
                  <div className="id-success-row"><span>District</span><span>{p.district}</span></div>
                  <div className="id-success-row"><span>Carpet Area</span><span>{p.carpetArea} sq.ft</span></div>
                  <div className="id-success-row"><span>Estimated Value</span><span className="id-highlight">{formatCAD(Number(p.estimatedValue))}</span></div>
                  {i < d.properties.length - 1 && <div className="id-success-prop-divider" />}
                </React.Fragment>
              ))}
            </div>
            <div className="id-success-section">
              <div className="id-success-section-title">👤 Owner</div>
              <div className="id-success-row"><span>Name</span><span>{d.user.ownerName} {d.user.last_name}</span></div>
              <div className="id-success-row"><span>Contact</span><span>{d.user.contact_number}</span></div>
              <div className="id-success-row"><span>Address</span><span>{d.user.ownerAddress}</span></div>
              {d.user.hasCoApplicant && <div className="id-success-row"><span>Co-applicant</span><span>{d.user.coApplicantFirstName} {d.user.coApplicantLastName} ({d.user.coApplicantRelation})</span></div>}
            </div>
            <div className="id-success-section">
              <div className="id-success-section-title">📄 Mortgage</div>
              <div className="id-success-row"><span>Term</span><span>{d.mortgage.mortgageTerm}</span></div>
              <div className="id-success-row"><span>Payment Frequency</span><span>{d.mortgage.paymentFrequency}</span></div>
              <div className="id-success-row"><span>Down Payment</span><span>{formatCAD(Number(d.mortgage.downPayment))}</span></div>
              <div className="id-success-row"><span>Loan Amount</span><span className="id-highlight">{formatCAD(Number(d.mortgage.loanAmount))}</span></div>
            </div>
            <div className="id-success-section">
              <div className="id-success-section-title">🏦 Lender</div>
              <div className="id-success-row"><span>Bank</span><span>{d.lender.bankName}</span></div>
              {d.lender.branchName && <div className="id-success-row"><span>Branch</span><span>{d.lender.branchName}</span></div>}
              <div className="id-success-row"><span>Advisor</span><span>{d.lender.advisorName}</span></div>
              {d.lender.advisorContact && <div className="id-success-row"><span>Advisor Contact</span><span>{d.lender.advisorContact}</span></div>}
              {d.lender.referenceNumber && <div className="id-success-row"><span>Reference #</span><span>{d.lender.referenceNumber}</span></div>}
            </div>
          </div>
          <div className="id-success-actions">
            <button className="id-btn-primary" onClick={() => navigate("/broker-deals")}>View My Deals</button>
            <button className="id-btn-secondary" onClick={resetAll}>Initiate Another Deal</button>
          </div>
        </div>
        <ToastContainer toasts={toasts} removeToast={removeToast} />
      </div>
    );
  }

  return (
    <div className="id-container">
      <div className="id-card">

        {/* Progress */}
        <div className="id-progress">
          {STEPS.map((s, i) => (
            <React.Fragment key={s.id}>
              <div className={`id-step ${step === s.id ? "active" : ""} ${step > s.id ? "done" : ""}`}>
                <div className="id-step-circle">{step > s.id ? "✓" : s.icon}</div>
                <span className="id-step-label">{s.label}</span>
              </div>
              {i < STEPS.length - 1 && <div className={`id-step-line ${step > s.id ? "done" : ""}`} />}
            </React.Fragment>
          ))}
        </div>

        <div className="id-divider" />

        {/* STEP 1 */}
        {step === 1 && (
          <div className="id-subform">
            <div className="id-subform-title">🏠 Property Details</div>
            <div className="id-subform-sub">Add one or more properties for this mortgage application.</div>
            {properties.map((p, idx) => (
              <div key={idx} className="id-property-card">
                <div className="id-property-card-header">
                  <span className="id-property-card-title">{properties.length > 1 ? `Property ${idx + 1}` : "Property"}</span>
                  {properties.length > 1 && <button className="id-property-remove" onClick={() => removeProperty(idx)}>✕ Remove</button>}
                </div>
                <label className="id-label">Subject Property Address <span>*</span></label>
                <AddressAutocomplete value={p.subjectProperty} onChange={val => updateProperty(idx, "subjectProperty", val)} placeholder="e.g. 456 Oak Ave, Toronto, ON M5V 1A1" required />
                <label className="id-label" style={{ marginTop: "14px" }}>District / Area <span>*</span></label>
                <AddressAutocomplete value={p.district} onChange={val => updateProperty(idx, "district", val)} placeholder="e.g. Downtown Toronto, ON" required />
                <div className="id-row" style={{ marginTop: "4px" }}>
                  <div className="id-field">
                    <label className="id-label">Carpet Area (sq.ft) <span>*</span></label>
                    <input className="id-input" type="number" placeholder="e.g. 1200" value={p.carpetArea} onChange={e => updateProperty(idx, "carpetArea", e.target.value)} />
                  </div>
                  <div className="id-field">
                    <label className="id-label">Estimated Value (CA$) <span>*</span></label>
                    <input className="id-input" type="number" placeholder="e.g. 650000" value={p.estimatedValue} onChange={e => updateProperty(idx, "estimatedValue", e.target.value)} />
                  </div>
                </div>
              </div>
            ))}
            <button className="id-add-property-btn" onClick={addProperty}>+ Add Another Property</button>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="id-subform">
            <div className="id-subform-title">👤 Owner / Applicant</div>
            <div className="id-subform-sub">Primary applicant's personal information.</div>
            <div className="id-contact-search-wrap" ref={searchRef}>
              <label className="id-label">Search from Contacts</label>
              <div className="id-contact-search-bar">
                <span className="id-contact-search-icon">🔍</span>
                <input className="id-contact-search-input" placeholder="Type a name to search saved contacts…" value={contactSearch}
                  onChange={e => { setContactSearch(e.target.value); setShowSuggestions(true); }}
                  onFocus={() => setShowSuggestions(true)} autoComplete="off" />
                {contactSearch && <button className="id-contact-search-clear" onClick={() => { setContactSearch(""); setShowSuggestions(false); }}>✕</button>}
              </div>
              {showSuggestions && contactSuggestions.length > 0 && (
                <ul className="id-contact-suggestions">
                  {contactSuggestions.map((c, i) => (
                    <li key={i} className="id-contact-suggestion-item" onMouseDown={e => { e.preventDefault(); applyContact(c); }}>
                      <div className="id-suggestion-avatar">{c.firstName?.[0]?.toUpperCase()}{c.lastName?.[0]?.toUpperCase()}</div>
                      <div className="id-suggestion-info">
                        <span className="id-suggestion-name">{c.firstName} {c.lastName}</span>
                        {c.contactNumber && <span className="id-suggestion-sub">📞 {c.contactNumber}</span>}
                        {c.district && <span className="id-suggestion-sub">📍 {c.district}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {showSuggestions && contactSearch.trim() && contactSuggestions.length === 0 && (
                <div className="id-contact-no-results">No contacts found for "{contactSearch}"</div>
              )}
            </div>
            <div className="id-contact-divider"><span>or fill in manually</span></div>
            <div className="id-row">
              <div className="id-field">
                <label className="id-label">First Name <span>*</span></label>
                <input className="id-input" type="text" placeholder="John" value={user.ownerName} onChange={e => setUsr("ownerName", e.target.value)} />
              </div>
              <div className="id-field">
                <label className="id-label">Last Name <span>*</span></label>
                <input className="id-input" type="text" placeholder="Smith" value={user.last_name} onChange={e => setUsr("last_name", e.target.value)} />
              </div>
            </div>
            <label className="id-label">Contact Number <span>*</span></label>
            <input className="id-input" type="tel" placeholder="+1 (416) 555-0100" inputMode="numeric" value={user.contact_number} onChange={e => setUsr("contact_number", e.target.value.replace(/[^0-9+() -]/g, ""))} />
            <label className="id-label">Home Address <span>*</span></label>
            <AddressAutocomplete value={user.ownerAddress} onChange={val => setUsr("ownerAddress", val)} placeholder="e.g. 123 Maple St, Toronto, ON" required />
            <div className="id-co-toggle" onClick={() => setUsr("hasCoApplicant", !user.hasCoApplicant)}>
              <div className={`id-checkbox ${user.hasCoApplicant ? "checked" : ""}`}>{user.hasCoApplicant && "✓"}</div>
              <span>Add a co-applicant to this mortgage</span>
            </div>
            {user.hasCoApplicant && (
              <div className="id-co-section">
                <div className="id-co-section-title">Co-applicant Details</div>
                <div className="id-row">
                  <div className="id-field"><label className="id-label">First Name <span>*</span></label><input className="id-input" type="text" placeholder="Jane" value={user.coApplicantFirstName} onChange={e => setUsr("coApplicantFirstName", e.target.value)} /></div>
                  <div className="id-field"><label className="id-label">Last Name <span>*</span></label><input className="id-input" type="text" placeholder="Smith" value={user.coApplicantLastName} onChange={e => setUsr("coApplicantLastName", e.target.value)} /></div>
                </div>
                <div className="id-row">
                  <div className="id-field"><label className="id-label">Contact <span>*</span></label><input className="id-input" type="tel" placeholder="+1 (416) 555-0101" inputMode="numeric" value={user.coApplicantContact} onChange={e => setUsr("coApplicantContact", e.target.value.replace(/[^0-9+() -]/g, ""))} /></div>
                  <div className="id-field"><label className="id-label">Relation <span>*</span></label><input className="id-input" type="text" placeholder="Spouse, Parent…" value={user.coApplicantRelation} onChange={e => setUsr("coApplicantRelation", e.target.value)} /></div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="id-subform">
            <div className="id-subform-title">📄 Mortgage Details</div>
            <div className="id-subform-sub">Define the terms of the mortgage being applied for.</div>
            {properties.length > 1 && (
              <div className="id-mortgage-prop-selector">
                <div className="id-mortgage-prop-label">🏠 Select properties this mortgage applies to <span>*</span></div>
                <div className="id-mortgage-prop-list">
                  {properties.map((p, idx) => (
                    <div key={idx} className={`id-mortgage-prop-item ${mortgagePropIndices.includes(idx) ? "selected" : ""}`} onClick={() => toggleMortgageProp(idx)}>
                      <div className={`id-mortgage-prop-check ${mortgagePropIndices.includes(idx) ? "checked" : ""}`}>{mortgagePropIndices.includes(idx) && "✓"}</div>
                      <div className="id-mortgage-prop-info">
                        <span className="id-mortgage-prop-num">Property {idx + 1}</span>
                        <span className="id-mortgage-prop-addr">{p.subjectProperty || p.district || "(no address yet)"}</span>
                      </div>
                    </div>
                  ))}
                </div>
                {mortgagePropIndices.length === 0 && <div className="id-mortgage-prop-warn">⚠️ Select at least one property</div>}
              </div>
            )}
            <div className="id-row">
              <div className="id-field">
                <label className="id-label">Mortgage Term <span>*</span></label>
                <select className="id-input id-select" value={mortgage.mortgageTerm} onChange={e => setMtg("mortgageTerm", e.target.value)}>
                  <option value="">Select term…</option>
                  {MORTGAGE_TERMS.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="id-field">
                <label className="id-label">Payment Frequency <span>*</span></label>
                <select className="id-input id-select" value={mortgage.paymentFrequency} onChange={e => setMtg("paymentFrequency", e.target.value)}>
                  <option value="">Select frequency…</option>
                  {PAYMENT_FREQS.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div className="id-row">
              <div className="id-field"><label className="id-label">Down Payment (CA$) <span>*</span></label><input className="id-input" type="number" placeholder="e.g. 130000" value={mortgage.downPayment} onChange={e => setMtg("downPayment", e.target.value)} /></div>
              <div className="id-field"><label className="id-label">Loan Amount (CA$) <span>*</span></label><input className="id-input" type="number" placeholder="e.g. 520000" value={mortgage.loanAmount} onChange={e => setMtg("loanAmount", e.target.value)} /></div>
            </div>
            <label className="id-label">Additional Notes</label>
            <textarea className="id-textarea" rows={3} placeholder="Any special conditions or notes…" value={mortgage.notes} onChange={e => setMtg("notes", e.target.value)} />
          </div>
        )}

        {/* STEP 4 */}
        {step === 4 && (
          <div className="id-subform">
            <div className="id-subform-title">🏦 Lender Information</div>
            <div className="id-subform-sub">The bank or institution through which this mortgage is being initiated.</div>
            <div className="id-row">
              <div className="id-field">
                <label className="id-label">Bank / Institution <span>*</span></label>
                <select className="id-input id-select" value={lender.bankName} onChange={e => setLnd("bankName", e.target.value)}>
                  <option value="">Select bank…</option>
                  {CANADIAN_BANKS.map(b => <option key={b}>{b}</option>)}
                </select>
              </div>
              <div className="id-field">
                <label className="id-label">Branch Address</label>
                <AddressAutocomplete value={lender.branchName} onChange={val => setLnd("branchName", val)} placeholder="e.g. 100 King St W, Toronto, ON" />
              </div>
            </div>
            <div className="id-row">
              <div className="id-field"><label className="id-label">Branch Contact</label><input className="id-input" type="tel" placeholder="+1 (416) 555-0200" inputMode="numeric" value={lender.branchContact} onChange={e => setLnd("branchContact", e.target.value.replace(/[^0-9+() -]/g, ""))} /></div>
              <div className="id-field"><label className="id-label">Reference / Application #</label><input className="id-input" type="text" placeholder="e.g. MTG-2024-00123" value={lender.referenceNumber} onChange={e => setLnd("referenceNumber", e.target.value)} /></div>
            </div>
            <div className="id-row">
              <div className="id-field"><label className="id-label">Mortgage Advisor Name <span>*</span></label><input className="id-input" type="text" placeholder="e.g. Sarah Johnson" value={lender.advisorName} onChange={e => setLnd("advisorName", e.target.value)} /></div>
              <div className="id-field"><label className="id-label">Advisor Contact</label><input className="id-input" type="tel" placeholder="+1 (416) 555-0201" inputMode="numeric" value={lender.advisorContact} onChange={e => setLnd("advisorContact", e.target.value.replace(/[^0-9+() -]/g, ""))} /></div>
            </div>
          </div>
        )}

        {/* STEP 5 - Documents */}
        {step === 5 && (
          <div className="id-subform">
            <div className="id-subform-title">📎 Documents</div>
            <div className="id-subform-sub">
              Upload supporting documents for this deal. Files are automatically converted to PDF before upload. This step is optional.
            </div>

            <div className="id-doc-pdf-only-banner">
              <span>📄</span>
              <span>Supported: <strong>PDF, Word (DOCX), Excel (XLSX), Images (JPG/PNG), Text (TXT/CSV)</strong> — all auto-converted to PDF.</span>
            </div>

            <div
              className="id-doc-dropzone"
              onClick={() => !converting && fileInputRef.current?.click()}
              onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add("dragging"); }}
              onDragLeave={e => e.currentTarget.classList.remove("dragging")}
              onDrop={handleDrop}
            >
              {converting ? (
                <>
                  <div className="id-doc-dropzone-icon">⏳</div>
                  <div className="id-doc-dropzone-text">{convertStatus || "Converting…"}</div>
                  <div className="id-doc-dropzone-hint">Converting to PDF before upload</div>
                </>
              ) : (
                <>
                  <div className="id-doc-dropzone-icon">📂</div>
                  <div className="id-doc-dropzone-text">Click to browse or drag & drop files here</div>
                  <div className="id-doc-dropzone-hint">PDF, Word, Excel, Images, TXT · auto-converted to PDF · max 20 MB</div>
                </>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={SUPPORTED_EXTENSIONS}
              style={{ display: "none" }}
              onChange={handleFileSelect}
            />

            {docFiles.length > 0 && (
              <div className="id-doc-list">
                <div className="id-doc-list-title">Ready to upload ({docFiles.length})</div>
                {docFiles.map(f => (
                  <div key={f.name} className="id-doc-item">
                    <span className="id-doc-icon">📄</span>
                    <div className="id-doc-info">
                      <span className="id-doc-name">{f.name}</span>
                      <span className="id-doc-size">{formatFileSize(f.size)}</span>
                    </div>
                    <button className="id-doc-remove" onClick={() => removeDocFile(f.name)}>✕</button>
                  </div>
                ))}
              </div>
            )}

            {uploadErrors.length > 0 && (
              <div className="id-doc-errors">
                {uploadErrors.map((e, i) => <div key={i} className="id-doc-error-item">⚠️ {e}</div>)}
              </div>
            )}

            {!dealId && (
              <div className="id-doc-warn">⚠️ Deal ID not available. Skip and upload later from the deal page.</div>
            )}
          </div>
        )}

        {/* Navigation */}
        <div className="id-nav">
          {step > 1 && step < 5 && <button className="id-btn-back" onClick={back}>← Back</button>}
          <div style={{ flex: 1 }} />
          {step < 4 && <button className="id-btn-next" onClick={next} disabled={!canProceed()}>Next →</button>}
          {step === 4 && (
            <button className="id-btn-submit" onClick={handleSubmitDeal} disabled={!canProceed() || submitting}>
              {submitting ? "Submitting…" : properties.length > 1 ? `Submit ${properties.length} Deals` : "Submit Deal"}
            </button>
          )}
          {step === 5 && (
            <>
              <button className="id-btn-back" style={{ marginRight: "auto" }} onClick={finishDeal}>Skip</button>
              <button className="id-btn-submit" onClick={handleUpload} disabled={uploading || converting}>
                {uploading ? "Uploading…" : docFiles.length > 0 ? `Upload ${docFiles.length} File${docFiles.length !== 1 ? "s" : ""} & Finish` : "Finish"}
              </button>
            </>
          )}
        </div>

      </div>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
