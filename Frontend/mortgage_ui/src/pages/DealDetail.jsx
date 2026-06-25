import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../Services/api";
import { useToast } from "../hooks/useToast";
import ToastContainer from "../components/ToastContainer";
import "./DealDetail.css";
import "./DealDocuments.css";
import "./DealDocumentsExtra.css";
import "./DealMerge.css";

// All types the server accepts and converts to PDF
const ACCEPTED = ".pdf,.jpg,.jpeg,.png,.gif,.webp,.bmp,.txt,.docx,.xlsx,.csv";

export default function DealDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toasts, addToast, removeToast } = useToast();

  const [documents, setDocuments]       = useState([]);
  const [selectedDocs, setSelectedDocs] = useState([]);
  const [loading, setLoading]           = useState(false);
  const [loadingDocId, setLoadingDocId] = useState(null);
  const [uploading, setUploading]       = useState(false);
  const [dragOver, setDragOver]         = useState(false);
  const [merging, setMerging]           = useState(false);
  const fileInputRef = useRef(null);

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/documents/${id}`);
      setDocuments(res.data || []);
    } catch { addToast("Failed to load documents.", "error"); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (id) fetchDocuments(); }, [id]);

  const formatBytes = (bytes) => {
    if (!bytes && bytes !== 0) return "";
    if (bytes === 0) return "0 B";
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
  };

  const fileIcon = (name = "") => {
    const ext = name.split(".").pop().toLowerCase();
    if (ext === "pdf")                                         return "📄";
    if (["jpg","jpeg","png","gif","webp","bmp"].includes(ext)) return "🖼️";
    if (["doc","docx"].includes(ext))                          return "📝";
    if (["xls","xlsx","csv"].includes(ext))                    return "📊";
    if (ext === "txt")                                         return "📃";
    return "📁";
  };

  const toggleSelect = (docId, checked) =>
    setSelectedDocs(prev => checked ? [...prev, docId] : prev.filter(x => x !== docId));

  const clearSelection = () => setSelectedDocs([]);

  const allSelected = React.useMemo(
    () => selectedDocs.length > 0 && selectedDocs.length === documents.length,
    [selectedDocs, documents]
  );

  const toggleSelectAll = () =>
    setSelectedDocs(allSelected ? [] : documents.map(d => d.id ?? d.Id));

  const handleFilesChosen = async (files) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const form = new FormData();
      Array.from(files).forEach(f => form.append("files", f));
      const res = await api.post(`/documents/${id}`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const { uploaded = [], errors = [] } = res.data;
      if (uploaded.length > 0) {
        const conversions = uploaded.filter(u => u.convertedFrom);
        if (conversions.length > 0)
          addToast(`${conversions.length} file(s) converted to PDF and saved.`, "success");
        else
          addToast(`${uploaded.length} file${uploaded.length > 1 ? "s" : ""} uploaded.`, "success");
      }
      errors.forEach(e => addToast(e, "error"));
      await fetchDocuments();
      clearSelection();
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch { addToast("Upload failed. Please try again.", "error"); }
    finally { setUploading(false); }
  };

  const handleFileChange = (e) => handleFilesChosen(e.target.files);
  const handleDrop = (e) => { e.preventDefault(); setDragOver(false); handleFilesChosen(e.dataTransfer.files); };

  const fetchDocBlob = async (doc) => {
    const res = await api.get(`/documents/${id}/download/${doc.id ?? doc.Id}`, { responseType: "blob" });
    return window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
  };

  const handlePreviewDoc = async (doc) => {
    const docId = doc.id ?? doc.Id;
    try { setLoadingDocId(docId); window.open(await fetchDocBlob(doc), "_blank"); }
    catch { addToast("Preview failed.", "error"); }
    finally { setLoadingDocId(null); }
  };

  const handleDownloadDoc = async (doc) => {
    const name = doc.originalName ?? doc.OriginalName ?? "file.pdf";
    try {
      const url = await fetchDocBlob(doc);
      const a = document.createElement("a");
      a.href = url; a.download = name; a.click();
      window.URL.revokeObjectURL(url);
    } catch { addToast("Download failed.", "error"); }
  };

  const handleDeleteDocument = async (docId) => {
    try {
      await api.delete(`/documents/${id}/${docId}`);
      addToast("File deleted.", "success");
      setDocuments(prev => prev.filter(d => (d.id ?? d.Id) !== docId));
      setSelectedDocs(prev => prev.filter(x => x !== docId));
    } catch { addToast("Delete failed.", "error"); }
  };

  const handlePreviewMerge = async () => {
    if (selectedDocs.length < 2) return;
    setMerging(true);
    try {
      const res = await api.post(`/documents/merge-preview/${id}`, selectedDocs,
        { responseType: "blob", headers: { "Content-Type": "application/json" } });
      window.open(window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" })), "_blank");
    } catch { addToast("Preview merge failed.", "error"); }
    finally { setMerging(false); }
  };

  const handleConfirmMerge = async () => {
    if (selectedDocs.length < 2) return;
    setMerging(true);
    try {
      const res = await api.post(`/documents/merge-confirm/${id}`, selectedDocs,
        { headers: { "Content-Type": "application/json" } });
      addToast(`Merged PDF saved as "${res.data.originalName}".`, "success");
      clearSelection();
      await fetchDocuments();
    } catch { addToast("Merge failed.", "error"); }
    finally { setMerging(false); }
  };

  return (
    <div className="dd-page">
      <button className="dd-back" onClick={() => navigate("/broker-deals")}>← Back to My Deals</button>

      <div className="dd-card">
        <div className="dd-section-title" style={{ fontSize: 22, fontWeight: 800, marginBottom: 20 }}>📁 Documents</div>

        {/* Conversion info banner */}
        <div className="dd-doc-convert-banner">
          <span>🔄</span>
          <span>
            All uploaded files are automatically <strong>converted to PDF</strong> on the server.
            Accepted: <strong>PDF, JPG, PNG, GIF, WEBP, BMP, TXT, DOCX, XLSX, CSV</strong>
          </span>
        </div>

        {/* Drop zone */}
        <div
          className={`dd-dropzone ${dragOver ? "dragover" : ""} ${uploading ? "uploading" : ""}`}
          onClick={() => !uploading && fileInputRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <input ref={fileInputRef} type="file" accept={ACCEPTED} multiple style={{ display: "none" }} onChange={handleFileChange} />
          {uploading ? (
            <div className="dd-dropzone-content"><div className="dd-upload-spinner" /><span>Uploading & converting…</span></div>
          ) : (
            <div className="dd-dropzone-content">
              <span className="dd-dropzone-icon">☁️</span>
              <span className="dd-dropzone-label">Drag & drop files here, or <span className="dd-dropzone-link">browse</span></span>
              <span className="dd-dropzone-sub">PDF, Images, DOCX, XLSX, CSV, TXT · Max 20 MB · Converted to PDF automatically</span>
            </div>
          )}
        </div>

        {/* List header */}
        {documents.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <div className="dd-doc-status-ok">✓ {documents.length} document{documents.length > 1 ? "s" : ""}</div>
            <label style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 6 }}>
              <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} style={{ accentColor: "var(--primary)" }} />
              Select all
            </label>
          </div>
        )}

        {loading && <p className="dd-doc-loading">Loading…</p>}

        {!loading && documents.length === 0 && (
          <div className="dd-doc-prompt">
            <span className="dd-doc-prompt-icon">📎</span>
            <div className="dd-doc-prompt-body">
              <div className="dd-doc-prompt-title">No documents uploaded yet</div>
              <div className="dd-doc-prompt-sub">Upload any supported file — all formats are converted to PDF automatically.</div>
            </div>
          </div>
        )}

        <div className="dd-doc-list">
          {documents.map(doc => {
            const docId    = doc.id ?? doc.Id;
            const name     = doc.originalName ?? doc.OriginalName;
            const size     = doc.fileSize ?? doc.FileSize;
            const selected = selectedDocs.includes(docId);

            return (
              <div key={docId} className={`dd-doc-item ${selected ? "dd-doc-item-selected" : ""}`}>
                <input type="checkbox" className="dd-doc-checkbox" checked={selected}
                  onChange={e => toggleSelect(docId, e.target.checked)} onClick={e => e.stopPropagation()} />
                <span className="dd-doc-icon">{fileIcon(name)}</span>
                <div className="dd-doc-info">
                  <button className="dd-doc-name-btn" onClick={() => handlePreviewDoc(doc)}
                    disabled={loadingDocId === docId} title="Click to preview">
                    {loadingDocId === docId ? "Loading…" : name}
                  </button>
                  <span className="dd-doc-size">{formatBytes(size)}</span>
                </div>
                <button className="dd-doc-action" title="Download" onClick={() => handleDownloadDoc(doc)}>⬇️</button>
                <button className="dd-doc-delete" title="Delete" onClick={() => handleDeleteDocument(docId)}>🗑️</button>
              </div>
            );
          })}
        </div>

        {/* Merge actions */}
        {selectedDocs.length >= 2 && (
          <div className="dd-merge-actions">
            <div className="dd-merge-hint">{selectedDocs.length} files selected — merge into a single PDF</div>
            <div className="dd-merge-btns">
              <button className="dd-merge-preview-btn" onClick={handlePreviewMerge} disabled={merging}>{merging ? "Processing…" : "👁 Preview Merge"}</button>
              <button className="dd-merge-save-btn"    onClick={handleConfirmMerge} disabled={merging}>{merging ? "Processing…" : "🧩 Merge & Save"}</button>
              <button className="dd-merge-clear-btn"   onClick={clearSelection}     disabled={merging}>Clear selection</button>
            </div>
          </div>
        )}
      </div>

      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
