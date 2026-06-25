import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../Services/api";
import { formatCAD } from "../utils/formatCAD";
import { useToast } from "../hooks/useToast";
import ConfirmModal from "../components/ConfirmModal";
import ToastContainer from "../components/ToastContainer";
import FilePreviewModal, { fileIcon } from "../components/FilePreviewModal";
import "./DealDetail.css";
import "./DealDocuments.css";

const badgeClass = (deal) => {
  if (deal === "Pending")  return "dd-badge dd-badge-pending";
  if (deal === "Accepted") return "dd-badge dd-badge-accepted";
  return "dd-badge dd-badge-rejected";
};

const formatBytes = (bytes) => {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export default function AdminDealDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toasts, addToast, removeToast } = useToast();

  const [deal, setDeal]       = useState(null);
  const [brokers, setBrokers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");

  const [confirm, setConfirm]                 = useState(false);
  const [rejectOpen, setRejectOpen]           = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const [documents, setDocuments]       = useState([]);
  const [docsLoading, setDocsLoading]   = useState(false);
  const [previewDoc, setPreviewDoc]     = useState(null);
  const [loadingDocId, setLoadingDocId] = useState(null);

  const fetchDeal = useCallback(async () => {
    try {
      const [propsRes, brokersRes] = await Promise.all([api.get("/auth/properties/my-brokerage"), api.get("/auth/with-admin")]);
      const found = propsRes.data.find(p => p.id === id);
      if (!found) { setError("Deal not found."); return; }
      setDeal(found); setBrokers(brokersRes.data);
    } catch { setError("Failed to load deal."); }
    finally { setLoading(false); }
  }, [id]);

  const fetchDocuments = useCallback(async () => {
    setDocsLoading(true);
    try { const res = await api.get(`/documents/${id}`); setDocuments(res.data || []); }
    catch {}
    finally { setDocsLoading(false); }
  }, [id]);

  useEffect(() => { fetchDeal(); }, [fetchDeal]);
  useEffect(() => { fetchDocuments(); }, [fetchDocuments]);

  const fetchDocBlob = async (doc) => {
    const res = await api.get(`/documents/${id}/download/${doc.id}`, { responseType: "blob" });
    const contentType = res.headers["content-type"] || doc.contentType || "application/octet-stream";
    return window.URL.createObjectURL(new Blob([res.data], { type: contentType }));
  };

  const handlePreviewDoc = async (doc) => {
    if (loadingDocId) return;
    setLoadingDocId(doc.id);
    try { const blobUrl = await fetchDocBlob(doc); setPreviewDoc({ doc, blobUrl }); }
    catch { addToast("Failed to load preview.", "error"); }
    finally { setLoadingDocId(null); }
  };

  const handleDownloadDoc = async (doc) => {
    if (loadingDocId) return;
    setLoadingDocId(doc.id);
    try {
      const blobUrl = await fetchDocBlob(doc);
      const link = document.createElement("a");
      link.href = blobUrl; link.setAttribute("download", doc.originalName);
      document.body.appendChild(link); link.click(); link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch { addToast("Failed to download file.", "error"); }
    finally { setLoadingDocId(null); }
  };

  const closePreview = () => {
    if (previewDoc?.blobUrl) window.URL.revokeObjectURL(previewDoc.blobUrl);
    setPreviewDoc(null);
  };

  const getBrokerName = (brokerId) => {
    const b = brokers.find(b => b.brokerId === brokerId);
    return b ? b.brokerName : "Unknown Broker";
  };

  const confirmAccept = async () => {
    setConfirm(false);
    try { await api.put(`/auth/properties/update-deal/${id}`, { deal: "Accepted", rejectionReason: null }, { headers: { "Content-Type": "application/json" } }); addToast("Deal accepted successfully.", "success"); await fetchDeal(); }
    catch { addToast("Failed to accept deal. Please try again.", "error"); }
  };

  const confirmReject = async () => {
    setRejectOpen(false);
    try { await api.put(`/auth/properties/update-deal/${id}`, { deal: "Rejected", rejectionReason: rejectionReason.trim() || null }, { headers: { "Content-Type": "application/json" } }); addToast("Deal rejected.", "error"); await fetchDeal(); }
    catch { addToast("Failed to reject deal. Please try again.", "error"); }
  };

  if (loading) return <div className="dd-center">Loading deal…</div>;
  if (error)   return <div className="dd-center dd-error">{error}</div>;
  if (!deal)   return null;

  return (
    <div className="dd-page">
      <button className="dd-back" onClick={() => navigate("/brokerage-properties")}>← Back to Deals</button>
      <div className="dd-card">

        {/* Header */}
        <div className="dd-header">
          <div className="dd-header-left">
            <h1 className="dd-title">{deal.ownerName} {deal.last_name}</h1>
            <p className="dd-subtitle">Submitted by {getBrokerName(deal.brokerId)}</p>
          </div>
          <div className="dd-header-right">
            <span className={badgeClass(deal.deal)}>{deal.deal}</span>
            {deal.deal === "Pending" && (
              <div className="dd-action-btns">
                <button className="dd-accept-btn" onClick={() => setConfirm(true)}>✓ Accept</button>
                <button className="dd-reject-btn" onClick={() => { setRejectionReason(""); setRejectOpen(true); }}>✕ Reject</button>
              </div>
            )}
          </div>
        </div>

        <hr className="dd-divider" />

        {/* Owner Details */}
        <div className="dd-section">
          <div className="dd-section-title">👤 Owner Details</div>
          <div className="dd-grid">
            <div className="dd-field"><span className="dd-label">First Name</span><span className="dd-value">{deal.ownerName}</span></div>
            <div className="dd-field"><span className="dd-label">Last Name</span><span className="dd-value">{deal.last_name}</span></div>
            <div className="dd-field"><span className="dd-label">Contact</span><span className="dd-value">{deal.contact_number}</span></div>
            <div className="dd-field"><span className="dd-label">District</span><span className="dd-value">{deal.district}</span></div>
            {deal.ownerAddress && <div className="dd-field dd-span2"><span className="dd-label">Home Address</span><span className="dd-value">{deal.ownerAddress}</span></div>}
          </div>
        </div>

        <hr className="dd-divider" />

        {/* Property Details */}
        <div className="dd-section">
          <div className="dd-section-title">{deal.additionalProperties?.length > 0 ? "🏠 Property 1" : "🏠 Property Details"}</div>
          <div className="dd-grid">
            {deal.subjectProperty && <div className="dd-field dd-span2"><span className="dd-label">Subject Property</span><span className="dd-value">{deal.subjectProperty}</span></div>}
            <div className="dd-field"><span className="dd-label">District</span><span className="dd-value">{deal.district}</span></div>
            <div className="dd-field"><span className="dd-label">Carpet Area</span><span className="dd-value">{deal.carpetArea} sq.ft</span></div>
            <div className="dd-field"><span className="dd-label">Submitted By</span><span className="dd-value">{getBrokerName(deal.brokerId)}</span></div>
            <div className="dd-field dd-span2"><span className="dd-label">Estimated Value</span><span className="dd-value dd-value-big">{formatCAD(deal.estimatedValue)}</span></div>
          </div>
        </div>

        {deal.additionalProperties?.length > 0 && (<><hr className="dd-divider" /><div className="dd-section"><div className="dd-section-title">🏠 Additional Properties</div>{deal.additionalProperties.map((ap, i) => (<div key={ap.id} className="dd-additional-prop"><div className="dd-additional-prop-label">Property {i + 2}</div><div className="dd-grid">{ap.subjectProperty && <div className="dd-field dd-span2"><span className="dd-label">Subject Property</span><span className="dd-value">{ap.subjectProperty}</span></div>}<div className="dd-field"><span className="dd-label">District</span><span className="dd-value">{ap.district}</span></div><div className="dd-field"><span className="dd-label">Carpet Area</span><span className="dd-value">{ap.carpetArea} sq.ft</span></div><div className="dd-field dd-span2"><span className="dd-label">Estimated Value</span><span className="dd-value" style={{ color: "var(--primary)", fontWeight: 800 }}>{formatCAD(ap.estimatedValue)}</span></div></div></div>))}</div></>)}
        {deal.hasCoApplicant && (<><hr className="dd-divider" /><div className="dd-section"><div className="dd-section-title">👥 Co-applicant</div><div className="dd-grid"><div className="dd-field"><span className="dd-label">First Name</span><span className="dd-value">{deal.coApplicantFirstName}</span></div><div className="dd-field"><span className="dd-label">Last Name</span><span className="dd-value">{deal.coApplicantLastName}</span></div><div className="dd-field"><span className="dd-label">Contact</span><span className="dd-value">{deal.coApplicantContact}</span></div><div className="dd-field"><span className="dd-label">Relation</span><span className="dd-value">{deal.coApplicantRelation}</span></div></div></div></>)}
        {!deal.mortgageDetail && !deal.lenderDetail && (<><hr className="dd-divider" /><div className="dd-no-data">📋 No mortgage or lender details on this deal.</div></>)}
        {deal.mortgageDetail && (<><hr className="dd-divider" /><div className="dd-section"><div className="dd-section-title">📄 Mortgage Details</div><div className="dd-grid">{deal.mortgageDetail.mortgageType && <div className="dd-field"><span className="dd-label">Type</span><span className="dd-value">{deal.mortgageDetail.mortgageType}</span></div>}<div className="dd-field"><span className="dd-label">Term</span><span className="dd-value">{deal.mortgageDetail.mortgageTerm}</span></div>{deal.mortgageDetail.amortizationPeriod && <div className="dd-field"><span className="dd-label">Amortization</span><span className="dd-value">{deal.mortgageDetail.amortizationPeriod}</span></div>}<div className="dd-field"><span className="dd-label">Payment Frequency</span><span className="dd-value">{deal.mortgageDetail.paymentFrequency}</span></div><div className="dd-field"><span className="dd-label">Down Payment</span><span className="dd-value">{formatCAD(deal.mortgageDetail.downPayment)}</span></div><div className="dd-field"><span className="dd-label">Loan Amount</span><span className="dd-value" style={{ color: "var(--primary)", fontWeight: 800 }}>{formatCAD(deal.mortgageDetail.loanAmount)}</span></div>{deal.mortgageDetail.notes && <div className="dd-field dd-span2"><span className="dd-label">Notes</span><span className="dd-value">{deal.mortgageDetail.notes}</span></div>}</div></div></>)}
        {deal.lenderDetail && (<><hr className="dd-divider" /><div className="dd-section"><div className="dd-section-title">🏦 Lender Details</div><div className="dd-grid"><div className="dd-field"><span className="dd-label">Bank / Institution</span><span className="dd-value">{deal.lenderDetail.bankName}</span></div><div className="dd-field"><span className="dd-label">Advisor</span><span className="dd-value">{deal.lenderDetail.advisorName}</span></div>{deal.lenderDetail.branchName && <div className="dd-field"><span className="dd-label">Branch</span><span className="dd-value">{deal.lenderDetail.branchName}</span></div>}{deal.lenderDetail.branchContact && <div className="dd-field"><span className="dd-label">Branch Contact</span><span className="dd-value">{deal.lenderDetail.branchContact}</span></div>}{deal.lenderDetail.advisorContact && <div className="dd-field"><span className="dd-label">Advisor Contact</span><span className="dd-value">{deal.lenderDetail.advisorContact}</span></div>}{deal.lenderDetail.referenceNumber && <div className="dd-field"><span className="dd-label">Reference #</span><span className="dd-value">{deal.lenderDetail.referenceNumber}</span></div>}</div></div></>)}
        {deal.deal === "Rejected" && deal.rejectionReason && (<><hr className="dd-divider" /><div className="dd-section"><div className="dd-section-title">❌ Rejection Reason</div><div className="dd-rejection-box">{deal.rejectionReason}</div></div></>)}

        {/* ── DOCUMENTS — read-only for admin ── */}
        <hr className="dd-divider" />
        <div className="dd-section">
          <div className="dd-section-title">📁 Documents</div>

          {/* ── Admin status indicator ── */}
          {!docsLoading && documents.length === 0 && (
            <div className="dd-doc-warning">
              <span className="dd-doc-warning-icon">⚠️</span>
              <div className="dd-doc-warning-body">
                <div className="dd-doc-warning-title">No documents uploaded</div>
                <div className="dd-doc-warning-sub">
                  The broker has not attached any supporting documents to this deal.
                  Consider requesting proof of income, ID, or property photos before accepting.
                </div>
              </div>
            </div>
          )}
          {!docsLoading && documents.length > 0 && (
            <div className="dd-doc-status-ok">
              ✓ {documents.length} document{documents.length > 1 ? "s" : ""} attached
            </div>
          )}

          {docsLoading ? (
            <p className="dd-doc-loading">Loading documents…</p>
          ) : documents.length === 0 ? (
            <p className="dd-doc-empty">No documents uploaded by the broker for this deal.</p>
          ) : (
            <div className="dd-doc-list">
              {documents.map(doc => (
                <div key={doc.id} className="dd-doc-item">
                  <span className="dd-doc-icon">{fileIcon(doc.originalName)}</span>
                  <div className="dd-doc-info">
                    <button className="dd-doc-name-btn" onClick={() => handlePreviewDoc(doc)} title="Click to preview" disabled={loadingDocId === doc.id}>
                      {loadingDocId === doc.id ? "Loading…" : doc.originalName}
                    </button>
                    <span className="dd-doc-size">{formatBytes(doc.fileSize)}</span>
                  </div>
                  <button className="dd-doc-action" title="Download" disabled={loadingDocId === doc.id} onClick={() => handleDownloadDoc(doc)}>⬇️</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {previewDoc && <FilePreviewModal doc={previewDoc.doc} blobUrl={previewDoc.blobUrl} onClose={closePreview} onDownload={() => handleDownloadDoc(previewDoc.doc)} />}

      {confirm && <ConfirmModal title="Accept this deal?" message="Are you sure you want to accept this deal? The broker will be notified immediately." confirmLabel="Accept" confirmClass="success" onConfirm={confirmAccept} onCancel={() => setConfirm(false)} />}

      {rejectOpen && (
        <div className="dd-modal-overlay" onClick={() => setRejectOpen(false)}>
          <div className="dd-modal" onClick={e => e.stopPropagation()}>
            <button className="dd-modal-close" onClick={() => setRejectOpen(false)}>✕</button>
            <div className="dd-modal-title">Reject this deal?</div>
            <div className="dd-modal-sub">Optionally provide a reason — the broker will see this in their notification.</div>
            <hr className="dd-divider" />
            <label className="dd-label" style={{ display: "block", marginBottom: "8px" }}>Reason for rejection</label>
            <textarea className="dd-reject-textarea" rows={4} placeholder="e.g. Estimated value is too low, missing documentation…" value={rejectionReason} onChange={e => setRejectionReason(e.target.value)} />
            <div className="dd-modal-actions">
              <button className="dd-btn-cancel" onClick={() => setRejectOpen(false)}>Cancel</button>
              <button className="dd-reject-btn" style={{ flex: 1, padding: "10px" }} onClick={confirmReject}>Confirm Rejection</button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
