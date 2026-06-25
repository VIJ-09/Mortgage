import { useEffect, useState, useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../Services/api";
import { useToast } from "../hooks/useToast";
import { useRefetchOnFocus } from "../hooks/useRefetchOnFocus";
import { useDebounce } from "../hooks/useDebounce";
import ToastContainer from "../components/ToastContainer";
import ConfirmModal from "../components/ConfirmModal";
import { formatCAD } from "../utils/formatCAD";
import "./BrokerageProperties.css";

export default function BrokerageProperties() {
  const [properties, setProperties] = useState([]);
  const [brokers, setBrokers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const location = useLocation();
  const [activeTab, setActiveTab] = useState(location.state?.tab || "new");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [searching, setSearching] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    searchTerm: "", dealStatus: "", district: "", brokerName: "",
    minValue: "", maxValue: "", minArea: "", maxArea: "",
    bankName: "", sortBy: "CreatedDate", sortOrder: "desc",
  });
  const itemsPerPage = 6;
  const CANADIAN_BANKS = ["TD Canada Trust","RBC Royal Bank","Scotiabank","BMO Bank of Montreal","CIBC","National Bank of Canada"];
  const setFilter = (key, val) => setFilters(f => ({ ...f, [key]: val }));

  const [confirm, setConfirm]         = useState(null);
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const { toasts, addToast, removeToast } = useToast();
  const navigate = useNavigate();

  // ── Debounce: wait 400ms after user stops typing before firing search ──
  const debouncedSearchTerm = useDebounce(filters.searchTerm, 400);

  // Track whether the debounced effect should actually trigger a search
  // (don't auto-search on very first render)
  const isFirstRender = useRef(true);

  const fetchData = useCallback(async () => {
    try {
      const [propsRes, brokersRes] = await Promise.all([
        api.get("/auth/properties/my-brokerage"),
        api.get("/auth/with-admin"),
      ]);
      setProperties(propsRes.data);
      setBrokers(brokersRes.data);
    } catch {
      setError("Failed to load properties");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);
  useRefetchOnFocus(fetchData);

  // ── Auto-search when debounced search term changes ──
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (debouncedSearchTerm.trim() === "") {
      // If user cleared the search bar, go back to normal mode
      handleClear();
      return;
    }
    setIsSearchMode(true);
    setCurrentPage(1);
    runSearch(1, { ...filters, searchTerm: debouncedSearchTerm });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearchTerm]);

  const getBrokerName = (brokerId) => {
    const b = brokers.find(b => b.brokerId === brokerId);
    return b ? b.brokerName : "Unknown Broker";
  };

  const requestAccept = (id, e) => { e.stopPropagation(); setConfirm({ id }); };

  const confirmAccept = async () => {
    const { id } = confirm;
    setConfirm(null);
    try {
      await api.put(`/auth/properties/update-deal/${id}`,
        { deal: "Accepted", rejectionReason: null },
        { headers: { "Content-Type": "application/json" } }
      );
      await fetchData();
      addToast("Deal accepted successfully.", "success");
    } catch { addToast("Failed to accept deal. Please try again.", "error"); }
  };

  const requestReject = (id, e) => { e.stopPropagation(); setRejectionReason(""); setRejectModal({ id }); };

  const confirmReject = async () => {
    const { id } = rejectModal;
    setRejectModal(null);
    try {
      await api.put(`/auth/properties/update-deal/${id}`,
        { deal: "Rejected", rejectionReason: rejectionReason.trim() || null },
        { headers: { "Content-Type": "application/json" } }
      );
      await fetchData();
      addToast("Deal rejected.", "error");
    } catch { addToast("Failed to reject deal. Please try again.", "error"); }
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setCurrentPage(1);
    if (isSearchMode) handleClear();
  };

  // Accept optional overrideFilters so the debounced effect can pass latest values
  const runSearch = async (overridePage, overrideFilters) => {
    const page = overridePage ?? currentPage;
    const f = overrideFilters ?? filters;
    setSearching(true);
    try {
      const params = new URLSearchParams();
      if (f.searchTerm) params.append("searchTerm", f.searchTerm);
      if (f.dealStatus) params.append("dealStatus", f.dealStatus);
      if (f.district)   params.append("district",   f.district);
      if (f.brokerName) params.append("brokerName", f.brokerName);
      if (f.minValue)   params.append("minValue",   f.minValue);
      if (f.maxValue)   params.append("maxValue",   f.maxValue);
      if (f.minArea)    params.append("minArea",    f.minArea);
      if (f.maxArea)    params.append("maxArea",    f.maxArea);
      if (f.bankName)   params.append("bankName",   f.bankName);
      params.append("sortBy",    f.sortBy);
      params.append("sortOrder", f.sortOrder);
      params.append("page",      page);
      params.append("pageSize",  itemsPerPage);
      const res = await api.get(`/auth/properties/search?${params}`);
      setProperties(res.data.data);
      setTotalRecords(res.data.totalRecords);
      setCurrentPage(page);
    } catch {
      addToast("Search failed. Please try again.", "error");
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = () => {
    const hasAny = Object.entries(filters).some(([k,v]) => !["sortBy","sortOrder"].includes(k) && v !== "");
    if (!hasAny) { handleClear(); return; }
    setIsSearchMode(true);
    setCurrentPage(1);
    runSearch(1);
  };

  const handleClear = () => {
    setFilters({ searchTerm:"", dealStatus:"", district:"", brokerName:"", minValue:"", maxValue:"", minArea:"", maxArea:"", bankName:"", sortBy:"CreatedDate", sortOrder:"desc" });
    setIsSearchMode(false);
    setCurrentPage(1);
    fetchData();
  };

  const filteredProperties = isSearchMode
    ? properties
    : properties.filter(p => activeTab === "new" ? p.deal === "Pending" : p.deal !== "Pending");
  const totalPages        = isSearchMode
    ? Math.ceil(totalRecords / itemsPerPage)
    : Math.ceil(filteredProperties.length / itemsPerPage);
  const currentProperties = isSearchMode
    ? filteredProperties
    : filteredProperties.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
  const newCount  = properties.filter(p => p.deal === "Pending").length;
  const pastCount = properties.filter(p => p.deal !== "Pending").length;
  const activeFiltersCount = Object.entries(filters).filter(([k,v]) => !["sortBy","sortOrder"].includes(k) && v !== "").length;

  const badgeClass = (deal) => {
    if (deal === "Pending")  return "admin-status-badge badge-pending";
    if (deal === "Accepted") return "admin-status-badge badge-accepted";
    return "admin-status-badge badge-rejected";
  };

  if (loading) return <div className="center">Loading...</div>;
  if (error)   return <div className="center error">{error}</div>;

  return (
    <div className="admin-deals-page">
      <h2>Deals</h2>

      <div className="admin-deals-tabs">
        <button className={`admin-tab-btn ${activeTab === "new" ? "active-new" : ""}`} onClick={() => handleTabChange("new")}>
          🆕 New Deals &nbsp;·&nbsp; {newCount}
        </button>
        <button className={`admin-tab-btn ${activeTab === "past" ? "active-past" : ""}`} onClick={() => handleTabChange("past")}>
          🗂 Past Deals &nbsp;·&nbsp; {pastCount}
        </button>
      </div>

      {/* ── Search bar ── */}
      <div className="ds-search-wrap">
        <div className="ds-search-bar">
          <span className="ds-search-icon">🔍</span>
          <input
            className="ds-search-input"
            placeholder="Search by owner, district, broker, bank…"
            value={filters.searchTerm}
            onChange={e => setFilter("searchTerm", e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSearch()}
          />
          {filters.searchTerm && (
            <button className="ds-clear-x" onClick={() => setFilter("searchTerm", "")}>✕</button>
          )}
          <button
            className={`ds-filter-toggle ${showFilters ? "active" : ""} ${activeFiltersCount > 0 ? "has-filters" : ""}`}
            onClick={() => setShowFilters(s => !s)}
          >
            ⚙ Filters {activeFiltersCount > 0 && <span className="ds-filter-badge">{activeFiltersCount}</span>}
          </button>
          <button className="ds-search-btn" onClick={handleSearch} disabled={searching}>
            {searching ? "…" : "Search"}
          </button>
          {isSearchMode && (
            <button className="ds-clear-btn" onClick={handleClear}>✕ Clear</button>
          )}
        </div>

        {showFilters && (
          <div className="ds-filters-panel">
            <div className="ds-filters-grid">
              <div className="ds-filter-group">
                <label>Deal Status</label>
                <select value={filters.dealStatus} onChange={e => setFilter("dealStatus", e.target.value)}>
                  <option value="">All statuses</option>
                  <option>Pending</option><option>Accepted</option><option>Rejected</option>
                </select>
              </div>
              <div className="ds-filter-group">
                <label>District</label>
                <input placeholder="e.g. Downtown Toronto" value={filters.district}
                  onChange={e => setFilter("district", e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleSearch()} />
              </div>
              <div className="ds-filter-group">
                <label>Broker Name</label>
                <input placeholder="e.g. John Smith" value={filters.brokerName}
                  onChange={e => setFilter("brokerName", e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleSearch()} />
              </div>
              <div className="ds-filter-group">
                <label>Bank</label>
                <select value={filters.bankName} onChange={e => setFilter("bankName", e.target.value)}>
                  <option value="">Any bank</option>
                  {CANADIAN_BANKS.map(b => <option key={b}>{b}</option>)}
                </select>
              </div>
              <div className="ds-filter-group">
                <label>Sort By</label>
                <select value={filters.sortBy} onChange={e => setFilter("sortBy", e.target.value)}>
                  <option value="CreatedDate">Date</option>
                  <option value="value">Estimated Value</option>
                  <option value="area">Carpet Area</option>
                  <option value="name">Owner Name</option>
                </select>
              </div>
              <div className="ds-filter-group">
                <label>Order</label>
                <select value={filters.sortOrder} onChange={e => setFilter("sortOrder", e.target.value)}>
                  <option value="desc">Newest / Highest first</option>
                  <option value="asc">Oldest / Lowest first</option>
                </select>
              </div>
              <div className="ds-filter-group ds-range-group">
                <label>Estimated Value (CA$)</label>
                <div className="ds-range-row">
                  <input type="number" placeholder="Min" value={filters.minValue} onChange={e => setFilter("minValue", e.target.value)} />
                  <span className="ds-range-sep">–</span>
                  <input type="number" placeholder="Max" value={filters.maxValue} onChange={e => setFilter("maxValue", e.target.value)} />
                </div>
              </div>
              <div className="ds-filter-group ds-range-group">
                <label>Carpet Area (sq.ft)</label>
                <div className="ds-range-row">
                  <input type="number" placeholder="Min" value={filters.minArea} onChange={e => setFilter("minArea", e.target.value)} />
                  <span className="ds-range-sep">–</span>
                  <input type="number" placeholder="Max" value={filters.maxArea} onChange={e => setFilter("maxArea", e.target.value)} />
                </div>
              </div>
            </div>
            <div className="ds-filters-footer">
              <button className="ds-filters-reset" onClick={() => setFilters({ searchTerm:"", dealStatus:"", district:"", brokerName:"", minValue:"", maxValue:"", minArea:"", maxArea:"", bankName:"", sortBy:"CreatedDate", sortOrder:"desc" })}>Reset filters</button>
              <button className="ds-filters-apply" onClick={handleSearch}>Apply & Search</button>
            </div>
          </div>
        )}

        {isSearchMode && (
          <div className="ds-result-info">
            {searching ? "Searching…" : `${totalRecords} result${totalRecords !== 1 ? "s" : ""} found`}
          </div>
        )}
      </div>

      {filteredProperties.length === 0 && !searching ? (
        <div className="admin-deals-empty">
          <div className="admin-deals-empty-icon">{activeTab === "new" ? "📭" : "🗄️"}</div>
          {activeTab === "new" ? (
            <>
              <div className="admin-deals-empty-title">{isSearchMode ? "No results found" : "No new deals waiting"}</div>
              <p className="admin-deals-empty-sub">{isSearchMode ? "Try adjusting your search or clearing filters." : "When a broker submits a deal, it will appear here for your review."}</p>
              {isSearchMode
                ? <button className="admin-deals-empty-action" onClick={handleClear}>✕ Clear Search</button>
                : <button className="admin-deals-empty-action" onClick={() => navigate("/brokers-under-me")}>👥 View Your Brokers</button>}
            </>
          ) : (
            <>
              <div className="admin-deals-empty-title">{isSearchMode ? "No results found" : "No past deals yet"}</div>
              <p className="admin-deals-empty-sub">{isSearchMode ? "Try adjusting your search or clearing filters." : "Accepted and rejected deals will be archived here once you review them."}</p>
              {isSearchMode && <button className="admin-deals-empty-action" onClick={handleClear}>✕ Clear Search</button>}
            </>
          )}
        </div>
      ) : (
        <>
          <div className="admin-deals-grid">
            {currentProperties.map(property => (
              <div
                key={property.id}
                className={`admin-deal-card ${property.deal.toLowerCase()}`}
                onClick={() => navigate(`/admin-deal/${property.id}`)}
              >
                <div className="admin-card-header">
                  <div>
                    <div className="admin-card-name">{property.ownerName} {property.last_name}</div>
                    <div className="admin-card-sub">{property.district}</div>
                  </div>
                  <span className={badgeClass(property.deal)}>{property.deal}</span>
                </div>

                <div className="admin-card-body">
                  <div className="admin-card-row">
                    <span className="admin-card-label">👤 Broker</span>
                    <span className="admin-card-value">{getBrokerName(property.brokerId)}</span>
                  </div>
                  <div className="admin-card-row">
                    <span className="admin-card-label">📐 Carpet Area</span>
                    <span className="admin-card-value">{property.carpetArea} sq.ft</span>
                  </div>
                  <div className="admin-card-row">
                    <span className="admin-card-label">📞 Contact</span>
                    <span className="admin-card-value">{property.contact_number}</span>
                  </div>
                </div>

                <hr className="admin-card-divider" />

                <div className="admin-card-row" style={{ marginBottom: "16px" }}>
                  <span className="admin-card-label">💰 Evaluation</span>
                  <span className="admin-card-value highlight">{formatCAD(property.estimatedValue)}</span>
                </div>

                <div className="admin-card-actions" onClick={e => e.stopPropagation()}>
                  <button className="btn-admin-view" onClick={() => navigate(`/admin-deal/${property.id}`)}>
                    View Details
                  </button>
                  {property.deal === "Pending" && (
                    <>
                      <button className="btn-accept" onClick={(e) => requestAccept(property.id, e)}>Accept</button>
                      <button className="btn-reject" onClick={(e) => requestReject(property.id, e)}>Reject</button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="admin-deals-pagination">
              <button onClick={() => { const p = currentPage-1; setCurrentPage(p); if(isSearchMode) runSearch(p); }} disabled={currentPage === 1}>← Previous</button>
              <span>Page {currentPage} of {totalPages}</span>
              <button onClick={() => { const p = currentPage+1; setCurrentPage(p); if(isSearchMode) runSearch(p); }} disabled={currentPage === totalPages}>Next →</button>
            </div>
          )}
        </>
      )}

      {confirm && (
        <ConfirmModal
          title="Accept this deal?"
          message="Are you sure you want to accept this deal? The broker will be notified immediately."
          confirmLabel="Accept"
          confirmClass="success"
          onConfirm={confirmAccept}
          onCancel={() => setConfirm(null)}
        />
      )}

      {rejectModal && (
        <div className="admin-modal-overlay" onClick={() => setRejectModal(null)}>
          <div className="admin-modal-card" style={{ maxWidth: "460px" }} onClick={e => e.stopPropagation()}>
            <button className="admin-modal-close" onClick={() => setRejectModal(null)}>✕</button>
            <div className="admin-modal-title">Reject this deal?</div>
            <div className="admin-modal-subtitle">Optionally provide a reason — the broker will see this in their notification.</div>
            <hr className="admin-modal-divider" />
            <div className="reject-reason-label">Reason for rejection</div>
            <textarea
              className="reject-reason-textarea"
              placeholder="e.g. Estimated value is too low, missing documentation, area not eligible..."
              value={rejectionReason}
              onChange={e => setRejectionReason(e.target.value)}
              rows={4}
            />
            <div className="admin-modal-actions" style={{ marginTop: "20px" }}>
              <button className="confirm-cancel-btn" style={{ flex: 1 }} onClick={() => setRejectModal(null)}>Cancel</button>
              <button className="btn-reject" style={{ flex: 1, padding: "10px" }} onClick={confirmReject}>Confirm Rejection</button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
