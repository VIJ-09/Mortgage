// No external CSS import — styles live in DealDocuments.css (fpm-* classes added below)
// If DealDocuments.css doesn't have fpm-* yet, they are injected via a <style> tag at runtime.

const isImage = (name = "") => /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(name);
const isPdf   = (name = "")  => /\.pdf$/i.test(name);

export const fileIcon = (name = "") => {
  const ext = name.split(".").pop().toLowerCase();
  if (["jpg","jpeg","png","gif","webp","bmp"].includes(ext)) return "🖼️";
  if (ext === "pdf")                                          return "📄";
  if (["doc","docx"].includes(ext))                          return "📝";
  if (["xls","xlsx","csv"].includes(ext))                    return "📊";
  if (ext === "txt")                                         return "📃";
  return "📁";
};

/**
 * FilePreviewModal
 *
 * Props:
 *   doc         — { id, originalName, fileSize }
 *   blobUrl     — object URL created by the parent from a blob response
 *   onClose     — close handler
 *   onDownload  — optional download handler
 */
export default function FilePreviewModal({ doc, blobUrl, onClose, onDownload }) {
  if (!doc) return null;

  const fileName = doc.originalName ?? doc.name ?? "document";

  const handleOverlay = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <>
      {/* Scoped styles — no separate CSS file needed */}
      <style>{`
        .fpm-overlay {
          position: fixed; inset: 0;
          background: rgba(0,0,0,0.75);
          backdrop-filter: blur(4px);
          z-index: 3000;
          display: flex; align-items: center; justify-content: center;
          padding: 20px;
          animation: fpmFade 0.2s ease;
        }
        .fpm-card {
          background: var(--card-bg, #1e1e2e);
          border: 1px solid var(--border, #333);
          border-radius: 14px;
          width: 100%; max-width: 920px;
          max-height: 90vh;
          display: flex; flex-direction: column;
          overflow: hidden;
          box-shadow: 0 24px 64px rgba(0,0,0,0.5);
          animation: fpmSlide 0.25s ease;
        }
        .fpm-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 14px 20px;
          border-bottom: 1px solid var(--border, #333);
          gap: 12px; flex-shrink: 0;
        }
        .fpm-filename {
          font-size: 14px; font-weight: 700;
          color: var(--text-primary, #fff);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .fpm-header-actions { display: flex; gap: 8px; flex-shrink: 0; }
        .fpm-btn {
          padding: 6px 14px; border-radius: 8px; border: none;
          font-size: 13px; font-weight: 600; cursor: pointer;
          transition: all 0.18s;
        }
        .fpm-btn-dl {
          background: var(--primary-light, #e9e3ff);
          color: var(--primary, #7c3aed);
          border: 1.5px solid var(--primary, #7c3aed);
        }
        .fpm-btn-dl:hover { background: var(--primary, #7c3aed); color: #fff; }
        .fpm-btn-close {
          width: 32px; height: 32px; padding: 0;
          background: transparent;
          border: 1px solid var(--border, #333);
          color: var(--text-secondary, #999);
          border-radius: 50%; font-size: 14px;
        }
        .fpm-btn-close:hover { background: #fee2e2; color: #dc2626; border-color: #dc2626; }
        .fpm-body {
          flex: 1; min-height: 0; overflow: auto;
          background: var(--bg-subtle, #111);
          display: flex; align-items: center; justify-content: center;
        }
        .fpm-iframe { width: 100%; height: 75vh; border: none; }
        .fpm-img-wrap { padding: 20px; display: flex; align-items: center; justify-content: center; }
        .fpm-img { max-width: 100%; max-height: 72vh; object-fit: contain; border-radius: 8px; }
        .fpm-loading { color: var(--text-secondary, #999); font-size: 14px; padding: 48px; }
        .fpm-unsupported {
          text-align: center; padding: 48px 24px;
          color: var(--text-secondary, #999);
        }
        .fpm-unsupported-icon { font-size: 52px; display: block; margin-bottom: 16px; }
        .fpm-unsupported-hint { font-size: 12px; margin-top: 8px; }
        @keyframes fpmFade  { from { opacity: 0; } to { opacity: 1; } }
        @keyframes fpmSlide { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
      `}</style>

      <div className="fpm-overlay" onClick={handleOverlay}>
        <div className="fpm-card">

          {/* Header */}
          <div className="fpm-header">
            <span className="fpm-filename" title={fileName}>
              {fileIcon(fileName)} {fileName}
            </span>
            <div className="fpm-header-actions">
              {onDownload && (
                <button className="fpm-btn fpm-btn-dl" onClick={onDownload}>
                  ⬇️ Download
                </button>
              )}
              <button className="fpm-btn fpm-btn-close" onClick={onClose} title="Close (Esc)">
                ✕
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="fpm-body">
            {!blobUrl ? (
              <div className="fpm-loading">⏳ Loading preview…</div>
            ) : isPdf(fileName) ? (
              <iframe src={blobUrl} className="fpm-iframe" title={fileName} />
            ) : isImage(fileName) ? (
              <div className="fpm-img-wrap">
                <img src={blobUrl} alt={fileName} className="fpm-img" />
              </div>
            ) : (
              <div className="fpm-unsupported">
                <span className="fpm-unsupported-icon">{fileIcon(fileName)}</span>
                <p>Preview not available for this file type.</p>
                <p className="fpm-unsupported-hint">
                  Since all files are stored as PDF, click Download to open it.
                </p>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}
