import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import api from "../Services/api";
import { formatCAD } from "../utils/formatCAD";
import { useRefetchOnFocus } from "../hooks/useRefetchOnFocus";
import { useDebounce } from "../hooks/useDebounce";
import { useToast } from "../hooks/useToast";
import ToastContainer from "../components/ToastContainer";
import "./BrokerDeals.css";

const CANADIAN_BANKS = ["TD Canada Trust","RBC Royal Bank","Scotiabank","BMO Bank of Montreal","CIBC","National Bank of Canada"];

const emptyFilters = () => ({
  searchTerm: "", dealStatus: "", district: "",
  minValue: "", maxValue: "", minArea: "", maxArea: "",
  bankName: "", sortBy: "CreatedDate", sortOrder: "desc",
});

export default function BrokerDeals() {
  const [properties, setProperties]     = useState([]);
  const [loading, setLoading]           = useState(true);
  const [searching, setSearching]       = useState(false);
  const [error, setError]               = useState("");
  const [isSearchMode, setIsSearchMode] = useState(false);

  const [activeTab, setActiveTab]       = useState("Pending");
  const [currentPage, setCurrentPage]   = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const itemsPerPage = 6;

  const [filters, setFilters]           = useState(emptyFilters());
  const [showFilters, setShowFilters]   = useState(false);

  const [reproposeId, setReproposeId]           = useState(null);
  const [reproposeForm, setReproposeForm]       = useState({});
  const [reproposeLoading, setReproposeLoading] = useState(false);

  // ── Doc count map: { [propertyId]: number } ─────────────────
  const [docCounts, setDocCounts] = useState({});

  const navigate  = useNavigate();
  const location  = useLocation();
  const { toasts, addToast, removeToast } = useToast();

  const debouncedSearchTerm = useDebounce(filters.searchTerm, 400);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (location.state?.tab) setActiveTab(location.state.tab);
  }, []);

  // ── Fetch doc counts for a list of property IDs ─────────────
  const fetchDocCounts = useCallback(async (propertyIds) => {
    if (!propertyIds || propertyIds.length === 0) return;
    const results = await Promise.allSettled(
      propertyIds.map(pid =>
        api.get(`/documents/${pid}`).then(r => ({ pid, count: (r.data || []).length }))
      )
    );
    const map = {};
    results.forEach(r => {
      if (r.status === "fulfilled") map[r.value.pid] = r.value.count;
    });
    setDocCounts(prev => ({ ...prev, ...map }));
  }, []);

  // ── Normal fetch ─────────────────────────────────────────────
  const fetchProperties = useCallback(async () => {
    if (isSearchMode) return;
    try {
      const res = await api.get("/auth/properties/broker");
      setProperties(res.data);
      fetchDocCounts(res.data.map(p => p.id));
    } catch {
      setError("Failed to load properties");
    } finally {
      setLoading(false);
    }
  }, [isSearchMode, fetchDocCounts]);

  useEffect(() => { fetchProperties(); }, [fetchProperties]);
  useRefetchOnFocus(fetchProperties);

  // ── Search fetch ─────────────────────────────────────────────
  const runSearch = useCallback(async (overridePage, overrideFilters) => {
    const page = overridePage ?? currentPage;
    const f = overrideFilters ?? filters;
    setSearching(true);
    try {
      const params = new URLSearchParams();
      if (f.searchTerm) params.append("searchTerm", f.searchTerm);
      if (f.dealStatus) params.append("dealStatus", f.dealStatus);
      if (f.district)   params.append("district",   f.district);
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
      fetchDocCounts(res.data.data.map(p => p.id));
    } catch {
      setError("Search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  }, [filters, currentPage, fetchDocCounts]);

  // ── Auto-search on debounced term ────────────────────────────
  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return; }
    if (debouncedSearchTerm.trim() === "") { handleClear(); return; }
    setIsSearchMode(true);
    setCurrentPage(1);
    runSearch(1, { ...filters, searchTerm: debouncedSearchTerm });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearchTerm]);

  const handleSearch = () => {
    const hasAnyFilter = Object.entries(filters).some(([k, v]) => !["sortBy","sortOrder"].includes(k) && v !== "");
    if (!hasAnyFilter) { handleClear(); return; }
    setIsSearchMode(true); setCurrentPage(1); runSearch(1);
  };

  const handleClear = () => {
    setFilters(emptyFilters()); setIsSearchMode(false); setCurrentPage(1);
    setSearching(false); setLoading(true); fetchProperties();
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab); setCurrentPage(1); setReproposeId(null);
    if (isSearchMode) handleClear();
  };

  const setFilter = (key, val) => setFilters(f => ({ ...f, [key]: val }));
  const handleKeyDown = (e) => { if (e.key === "Enter") handleSearch(); };

  const allProps  = isSearchMode ? [] : properties;
  const tabCounts = {
    Pending:  isSearchMode ? "?" : allProps.filter(p => p.deal === "Pending").length,
    Accepted: isSearchMode ? "?" : allProps.filter(p => p.deal === "Accepted").length,
    Rejected: isSearchMode ? "?" : allProps.filter(p => p.deal === "Rejected").length,
  };

  const displayProps  = isSearchMode ? properties : properties.filter(p => p.deal === activeTab);
  const totalPages    = isSearchMode ? Math.ceil(totalRecords / itemsPerPage) : Math.ceil(displayProps.length / itemsPerPage);
  const currentProps  = isSearchMode ? displayProps : displayProps.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleReproposeOpen = (property, e) => {
    e.stopPropagation();
    setReproposeId(property.id);
    setReproposeForm({ ownerName: property.ownerName, last_name: property.last_name, contact_number: property.contact_number, district: property.district, carpetArea: property.carpetArea, estimatedValue: property.estimatedValue });
  };

  const handleReproposeChange = (e) => setReproposeForm({ ...reproposeForm, [e.target.name]: e.target.value });

  const handleReproposeSubmit = async (e) => {
    e.preventDefault(); setReproposeLoading(true);
    try {
      await api.put(`/auth/properties/edit/${reproposeId}`, reproposeForm);
      setReproposeId(null);
      addToast("Re-proposal submitted successfully.", "success");
      isSearchMode ? runSearch() : fetchProperties();
    } catch { addToast("Failed to re-propose deal. Please try again.", "error"); }
    finally { setReproposeLoading(false); }
  };

  const tabClass = (tab) => {
    if (activeTab !== tab) return "deals-tab-btn";
    if (tab === "Pending")  return "deals-tab-btn active-pending";
    if (tab === "Accepted") return "deals-tab-btn active-accepted";
    return "deals-tab-btn active-rejected";
  };

  const badgeClass = (deal) => {
    if (deal === "Pending")  return "deal-status-badge badge-pending";
    if (deal === "Accepted") return "deal-status-badge badge-accepted";
    return "deal-status-badge badge-rejected";
  };

  // ── Doc indicator pill for a property ───────────────────────
  const DocIndicator = ({ propertyId }) => {
    const count = docCounts[propertyId];
    // Still loading (not yet in map) — show nothing
    if (count === undefined) return null;
    if (count === 0) return (
      <span className="deal-doc-indicator no-docs" title="No documents uploaded">
        📎 No docs
      </span>
    );
    return (
      <span className="deal-doc-indicator has-docs" title={`${count} document${count > 1 ? "s" : ""} attached`}>
        📎 {count} doc{count > 1 ? "s" : ""}
      </span>
    );
  };

  if (loading) return <div className="center">Loading...</div>;
  if (error)   return <div className="center error">{error}</div>;

  const activeFiltersCount = Object.entries(filters).filter(([k, v]) => !["sortBy","sortOrder"].includes(k) && v !== "").length;

  return (
    <div className="deals-page">
      <h2>My Deals</h2>

      {!isSearchMode && (
        <div className="deals-tabs">
          {["Pending","Accepted","Rejected"].map(tab => (
            <button key={tab} className={tabClass(tab)} onClick={() => handleTabChange(tab)}>
              {tab} &nbsp;·&nbsp; {tabCounts[tab]}
            </button>
          ))}
        </div>
      )}

      {/* ── Search bar ── */}
      <div className="ds-search-wrap">
        <div className="ds-search-bar">
          <span className="ds-search-icon">🔍</span>
          <input className="ds-search-input" placeholder="Search by name, district, contact, bank…" value={filters.searchTerm} onChange={e => setFilter("searchTerm", e.target.value)} onKeyDown={handleKeyDown} />
          {filters.searchTerm && <button className="ds-clear-x" onClick={() => setFilter("searchTerm", "")}>✕</button>}
          <button className={`ds-filter-toggle ${showFilters ? "active" : ""} ${activeFiltersCount > 0 ? "has-filters" : ""}`} onClick={() => setShowFilters(s => !s)} title="Advanced filters">
            ⚙ Filters {activeFiltersCount > 0 && <span className="ds-filter-badge">{activeFiltersCount}</span>}
          </button>
          <button className="ds-search-btn" onClick={handleSearch} disabled={searching}>{searching ? "…" : "Search"}</button>
          {isSearchMode && <button className="ds-clear-btn" onClick={handleClear}>✕ Clear</button>}
        </div>

        {showFilters && (
          <div className="ds-filters-panel">
            <div className="ds-filters-grid">
              <div className="ds-filter-group"><label>Deal Status</label><select value={filters.dealStatus} onChange={e => setFilter("dealStatus", e.target.value)}><option value="">All statuses</option><option>Pending</option><option>Accepted</option><option>Rejected</option></select></div>
              <div className="ds-filter-group"><label>District</label><input placeholder="e.g. Downtown Toronto" value={filters.district} onChange={e => setFilter("district", e.target.value)} onKeyDown={handleKeyDown} /></div>
              <div className="ds-filter-group"><label>Bank</label><select value={filters.bankName} onChange={e => setFilter("bankName", e.target.value)}><option value="">Any bank</option>{CANADIAN_BANKS.map(b => <option key={b}>{b}</option>)}</select></div>
              <div className="ds-filter-group"><label>Sort By</label><select value={filters.sortBy} onChange={e => setFilter("sortBy", e.target.value)}><option value="CreatedDate">Date</option><option value="value">Estimated Value</option><option value="area">Carpet Area</option><option value="name">Owner Name</option></select></div>
              <div className="ds-filter-group"><label>Order</label><select value={filters.sortOrder} onChange={e => setFilter("sortOrder", e.target.value)}><option value="desc">Newest / Highest first</option><option value="asc">Oldest / Lowest first</option></select></div>
              <div className="ds-filter-group ds-range-group"><label>Estimated Value (CA$)</label><div className="ds-range-row"><input type="number" placeholder="Min" value={filters.minValue} onChange={e => setFilter("minValue", e.target.value)} /><span className="ds-range-sep">–</span><input type="number" placeholder="Max" value={filters.maxValue} onChange={e => setFilter("maxValue", e.target.value)} /></div></div>
              <div className="ds-filter-group ds-range-group"><label>Carpet Area (sq.ft)</label><div className="ds-range-row"><input type="number" placeholder="Min" value={filters.minArea} onChange={e => setFilter("minArea", e.target.value)} /><span className="ds-range-sep">–</span><input type="number" placeholder="Max" value={filters.maxArea} onChange={e => setFilter("maxArea", e.target.value)} /></div></div>
            </div>
            <div className="ds-filters-footer">
              <button className="ds-filters-reset" onClick={() => setFilters(emptyFilters())}>Reset filters</button>
              <button className="ds-filters-apply" onClick={handleSearch}>Apply & Search</button>
            </div>
          </div>
        )}

        {isSearchMode && <div className="ds-result-info">{searching ? "Searching…" : `${totalRecords} result${totalRecords !== 1 ? "s" : ""} found`}</div>}
      </div>

      {/* ── Empty state ── */}
      {currentProps.length === 0 && !searching ? (
        <div className="deals-empty">
          <div className="deals-empty-icon">{isSearchMode ? "🔍" : activeTab === "Pending" ? "⏳" : activeTab === "Accepted" ? "✅" : "❌"}</div>
          {isSearchMode ? (<><div className="deals-empty-title">No results found</div><p className="deals-empty-sub">Try adjusting your search or clearing filters.</p><button className="deals-empty-action" onClick={handleClear}>✕ Clear Search</button></>) :
           activeTab === "Pending" ? (<><div className="deals-empty-title">No pending deals yet</div><p className="deals-empty-sub">Ready to get started? Initiate your first deal and it'll show up here.</p><button className="deals-empty-action" onClick={() => navigate("/initiate-deal")}>➕ Initiate a Deal</button></>) :
           activeTab === "Accepted" ? (<><div className="deals-empty-title">No accepted deals yet</div><p className="deals-empty-sub">Deals approved by your admin will appear here. Keep submitting!</p></>) :
           (<><div className="deals-empty-title">No rejected deals</div><p className="deals-empty-sub">If a deal gets rejected, you'll be able to view the reason and re-propose it here.</p></>)}
        </div>
      ) : (
        <>
          <div className="deals-grid">
            {currentProps.map(property => (
              <div key={property.id} className={`deal-card ${property.deal.toLowerCase()}`} onClick={() => navigate(`/deal/${property.id}`)}>
                <div className="deal-card-header">
                  <div>
                    <div className="deal-card-name">{property.ownerName}</div>
                    <div className="deal-card-lastname">{property.last_name}</div>
                  </div>
                  {/* Status badge + doc indicator stacked */}
                  <div className="deal-card-badges">
                    <span className={badgeClass(property.deal)}>{property.deal}</span>
                    <DocIndicator propertyId={property.id} />
                  </div>
                </div>

                <div className="deal-card-body">
                  <div className="deal-card-row"><span className="deal-card-label">📍 District</span><span className="deal-card-value">{property.district}</span></div>
                  <div className="deal-card-row"><span className="deal-card-label">📐 Carpet Area</span><span className="deal-card-value">{property.carpetArea} sq.ft</span></div>
                  <div className="deal-card-row"><span className="deal-card-label">📞 Contact</span><span className="deal-card-value">{property.contact_number}</span></div>
                </div>

                <hr className="deal-card-divider" />

                <div className="deal-card-row" style={{ marginBottom: "16px" }}>
                  <span className="deal-card-label">💰 Evaluation</span>
                  <span className="deal-card-value highlight">{formatCAD(property.estimatedValue)}</span>
                </div>

                <div className="deal-card-actions" onClick={e => e.stopPropagation()}>
                  <button className="btn-view" onClick={() => navigate(`/deal/${property.id}`)}>View Details</button>
                  {(activeTab === "Rejected" || property.deal === "Rejected") && (
                    <button className="btn-repropose" onClick={e => handleReproposeOpen(property, e)}>Re-propose</button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {reproposeId && (
            <div className="repropose-section">
              <h3>Re-propose Deal</h3>
              <form onSubmit={handleReproposeSubmit}>
                <div className="repropose-grid">
                  <input name="ownerName"     value={reproposeForm.ownerName}     onChange={handleReproposeChange} placeholder="Owner Name"     required />
                  <input name="last_name"      value={reproposeForm.last_name}      onChange={handleReproposeChange} placeholder="Last Name"      required />
                  <input name="contact_number" value={reproposeForm.contact_number} onChange={handleReproposeChange} placeholder="Contact Number" required />
                  <input name="district"       value={reproposeForm.district}       onChange={handleReproposeChange} placeholder="District"       required />
                  <input name="carpetArea"     type="number" value={reproposeForm.carpetArea}     onChange={handleReproposeChange} placeholder="Carpet Area"    required />
                  <input name="estimatedValue" type="number" value={reproposeForm.estimatedValue}  onChange={handleReproposeChange} placeholder="Estimated Value (CAD)" required />
                </div>
                <div className="repropose-actions">
                  <button type="submit" className="btn-submit-repropose" disabled={reproposeLoading}>{reproposeLoading ? "Submitting..." : "Submit Re-proposal"}</button>
                  <button type="button" className="btn-cancel-repropose" onClick={() => setReproposeId(null)}>Cancel</button>
                </div>
              </form>
            </div>
          )}

          {totalPages > 1 && (
            <div className="deals-pagination">
              <button onClick={() => { setCurrentPage(p => p - 1); if (isSearchMode) runSearch(currentPage - 1); }} disabled={currentPage === 1}>← Previous</button>
              <span>Page {currentPage} of {totalPages}</span>
              <button onClick={() => { setCurrentPage(p => p + 1); if (isSearchMode) runSearch(currentPage + 1); }} disabled={currentPage === totalPages}>Next →</button>
            </div>
          )}
        </>
      )}

      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
