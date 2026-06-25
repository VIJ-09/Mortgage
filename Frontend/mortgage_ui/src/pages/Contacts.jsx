import { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import api from "../Services/api";
import { useToast } from "../hooks/useToast";
import ToastContainer from "../components/ToastContainer";
import { useRefetchOnFocus } from "../hooks/useRefetchOnFocus";
import AddressAutocomplete from "../components/AddressAutocomplete";
import "./Contacts.css";

const personKey = (c) =>
  `${c.firstName?.toLowerCase().trim()}|${c.lastName?.toLowerCase().trim()}|${c.contactNumber?.replace(/\D/g, "") || ""}`;

const emptyForm = () => ({
  firstName: "", lastName: "", contactNumber: "", address: "", district: "",
});

export default function Contacts() {
  const user    = JSON.parse(localStorage.getItem("user"));
  const role    = user?.role;
  const navigate = useNavigate();
  const { toasts, addToast, removeToast } = useToast();

  const [contacts, setContacts] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState("");
  const [search, setSearch]     = useState("");

  // detail panel
  const [selected, setSelected] = useState(null);
  const [editing, setEditing]   = useState(false);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving]     = useState(false);

  // add contact modal
  const [showAdd, setShowAdd]   = useState(false);
  const [addForm, setAddForm]   = useState(emptyForm());
  const [adding, setAdding]     = useState(false);

  // delete confirm
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting]         = useState(false);

  // ── fetch ────────────────────────────────────────────────────────────────────
  const fetchContacts = useCallback(async () => {
    try {
      const endpoint = role === "BrokerageAdmin" ? "/contacts/brokerage" : "/contacts";
      const res = await api.get(endpoint);
      setContacts(res.data);
    } catch {
      setError("Failed to load contacts.");
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => { fetchContacts(); }, [fetchContacts]);
  useRefetchOnFocus(fetchContacts);

  // ── group by person ───────────────────────────────────────────────────────────
  const grouped = useMemo(() => {
    const map = new Map();
    contacts.forEach(c => {
      const key = personKey(c);
      if (!map.has(key)) map.set(key, { rep: c, deals: [], standaloneId: null });
      const g = map.get(key);
      if (c.propertyId) {
        g.deals.push(c);
      } else {
        g.standaloneId = c.id; // track standalone contact id for delete
      }
    });
    return Array.from(map.values());
  }, [contacts]);

  // ── filter ────────────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    if (!search.trim()) return grouped;
    const q = search.toLowerCase();
    return grouped.filter(({ rep }) =>
      rep.firstName?.toLowerCase().includes(q) ||
      rep.lastName?.toLowerCase().includes(q) ||
      rep.contactNumber?.toLowerCase().includes(q) ||
      rep.district?.toLowerCase().includes(q) ||
      rep.address?.toLowerCase().includes(q)
    );
  }, [grouped, search]);

  // ── panel ─────────────────────────────────────────────────────────────────────
  const openPanel = (group) => { setSelected(group); setEditing(false); };
  const closePanel = () => { setSelected(null); setEditing(false); };

  const startEdit = () => {
    setEditForm({
      firstName:     selected.rep.firstName,
      lastName:      selected.rep.lastName,
      contactNumber: selected.rep.contactNumber || "",
      address:       selected.rep.address       || "",
      district:      selected.rep.district      || "",
    });
    setEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const allIds = [
        ...selected.deals.map(d => d.id),
        ...(selected.standaloneId ? [selected.standaloneId] : []),
      ];
      await Promise.all(
        allIds.map(id =>
          api.put(`/contacts/${id}`, {
            firstName:     editForm.firstName,
            lastName:      editForm.lastName,
            contactNumber: editForm.contactNumber || null,
            address:       editForm.address       || null,
            district:      editForm.district      || null,
          })
        )
      );
      addToast("Contact updated.", "success");
      setEditing(false);
      setSelected(null);
      await fetchContacts();
    } catch {
      addToast("Failed to update contact.", "error");
    } finally {
      setSaving(false);
    }
  };

  // ── add contact ───────────────────────────────────────────────────────────────
  const handleAdd = async (e) => {
    e.preventDefault();
    setAdding(true);
    try {
      await api.post("/contacts", {
        firstName:     addForm.firstName,
        lastName:      addForm.lastName,
        contactNumber: addForm.contactNumber || null,
        address:       addForm.address       || null,
        district:      addForm.district      || null,
      });
      addToast("Contact added successfully.", "success");
      setShowAdd(false);
      setAddForm(emptyForm());
      await fetchContacts();
    } catch {
      addToast("Failed to add contact.", "error");
    } finally {
      setAdding(false);
    }
  };

  // ── delete ────────────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/contacts/${deleteTarget}`);
      addToast("Contact deleted.", "success");
      setDeleteTarget(null);
      setSelected(null);
      await fetchContacts();
    } catch {
      addToast("Failed to delete contact.", "error");
    } finally {
      setDeleting(false);
    }
  };

  // ── badge ─────────────────────────────────────────────────────────────────────
  const badgeClass = (status) => {
    if (status === "Pending")  return "ct-badge ct-badge-pending";
    if (status === "Accepted") return "ct-badge ct-badge-accepted";
    return "ct-badge ct-badge-rejected";
  };

  const dealPath = (propertyId) =>
    role === "BrokerageAdmin" ? `/admin-deal/${propertyId}` : `/deal/${propertyId}`;

  if (loading) return <div className="ct-center">Loading contacts…</div>;
  if (error)   return <div className="ct-center ct-error">{error}</div>;

  return (
    <div className={`ct-page ${selected ? "ct-panel-open" : ""}`}>

      {/* ══════════════════════════════════════
          LEFT — card list
      ══════════════════════════════════════ */}
      <div className="ct-list-col">
        <div className="ct-header">
          <div>
            <h2 className="ct-title">Contacts</h2>
            <p className="ct-sub">
              {role === "BrokerageAdmin"
                ? "All property owners across your brokerage's deals."
                : "Property owners from your deals, plus any contacts you've added manually."}
            </p>
          </div>
          <div className="ct-header-actions">
            <div className="ct-search-wrap">
              <span className="ct-search-icon">🔍</span>
              <input
                className="ct-search"
                placeholder="Search name, contact, district…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              {search && (
                <button className="ct-search-clear" onClick={() => setSearch("")}>✕</button>
              )}
            </div>
            <button className="ct-btn-add" onClick={() => { setShowAdd(true); setAddForm(emptyForm()); }}>
              + Add Contact
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="ct-empty">
            <div className="ct-empty-icon">📋</div>
            <div className="ct-empty-title">
              {search ? "No contacts match your search" : "No contacts yet"}
            </div>
            <p className="ct-empty-sub">
              {search
                ? "Try a different search term."
                : "Add a contact manually or initiate a deal to create one automatically."}
            </p>
            {!search && (
              <div className="ct-empty-actions">
                <button className="ct-empty-action" onClick={() => { setShowAdd(true); setAddForm(emptyForm()); }}>
                  + Add Contact
                </button>
                {role === "Broker" && (
                  <button className="ct-empty-action-secondary" onClick={() => navigate("/initiate-deal")}>
                    ➕ Initiate a Deal
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="ct-grid">
            {filtered.map(({ rep, deals, standaloneId }) => (
              <div
                key={personKey(rep)}
                className={`ct-card ${selected && personKey(selected.rep) === personKey(rep) ? "ct-card-active" : ""}`}
                onClick={() => openPanel({ rep, deals, standaloneId })}
              >
                <div className="ct-card-header">
                  <div className="ct-avatar">
                    {rep.firstName?.[0]?.toUpperCase()}{rep.lastName?.[0]?.toUpperCase()}
                  </div>
                  <div className="ct-card-name-wrap">
                    <div className="ct-card-name">{rep.firstName} {rep.lastName}</div>
                    {rep.brokerName && (
                      <div className="ct-card-broker">via {rep.brokerName}</div>
                    )}
                  </div>
                  <div className="ct-card-meta">
                    {deals.length > 0
                      ? <div className="ct-deal-count">{deals.length} deal{deals.length !== 1 ? "s" : ""}</div>
                      : <div className="ct-standalone-badge">Manual</div>
                    }
                  </div>
                </div>

                <div className="ct-card-body">
                  {rep.contactNumber && (
                    <div className="ct-row">
                      <span className="ct-label">📞 Contact</span>
                      <span className="ct-value">{rep.contactNumber}</span>
                    </div>
                  )}
                  {rep.district && (
                    <div className="ct-row">
                      <span className="ct-label">📍 District</span>
                      <span className="ct-value">{rep.district}</span>
                    </div>
                  )}
                  {rep.address && (
                    <div className="ct-row">
                      <span className="ct-label">🏠 Address</span>
                      <span className="ct-value">{rep.address}</span>
                    </div>
                  )}
                </div>

                <div className="ct-card-footer">
                  <div className="ct-deals-preview">
                    {deals.length === 0
                      ? <span className="ct-no-deals">No linked deals</span>
                      : deals.slice(0, 3).map(d => (
                          <span key={d.id} className={badgeClass(d.dealStatus)}>{d.dealStatus}</span>
                        ))
                    }
                    {deals.length > 3 && (
                      <span className="ct-more">+{deals.length - 3} more</span>
                    )}
                  </div>
                  <span className="ct-open-hint">View →</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════
          RIGHT — detail panel
      ══════════════════════════════════════ */}
      {selected && (
        <>
          <div className="ct-overlay" onClick={closePanel} />
          <div className="ct-panel">
            <div className="ct-panel-header">
              <div className="ct-panel-avatar">
                {selected.rep.firstName?.[0]?.toUpperCase()}{selected.rep.lastName?.[0]?.toUpperCase()}
              </div>
              <div className="ct-panel-name-wrap">
                <div className="ct-panel-name">{selected.rep.firstName} {selected.rep.lastName}</div>
                <div className="ct-panel-sub">
                  {selected.deals.length > 0
                    ? `${selected.deals.length} linked deal${selected.deals.length !== 1 ? "s" : ""}`
                    : "Manual contact"}
                </div>
              </div>
              <button className="ct-panel-close" onClick={closePanel}>✕</button>
            </div>

            <div className="ct-panel-body">

              {/* Contact Info */}
              {!editing ? (
                <div className="ct-panel-section">
                  <div className="ct-panel-section-title">👤 Contact Info</div>
                  <div className="ct-info-grid">
                    {selected.rep.contactNumber && (
                      <div className="ct-info-item">
                        <span className="ct-info-label">Phone</span>
                        <span className="ct-info-value">{selected.rep.contactNumber}</span>
                      </div>
                    )}
                    {selected.rep.district && (
                      <div className="ct-info-item">
                        <span className="ct-info-label">District</span>
                        <span className="ct-info-value">{selected.rep.district}</span>
                      </div>
                    )}
                    {selected.rep.address && (
                      <div className="ct-info-item ct-info-full">
                        <span className="ct-info-label">Address</span>
                        <span className="ct-info-value">{selected.rep.address}</span>
                      </div>
                    )}
                    {selected.rep.brokerName && (
                      <div className="ct-info-item ct-info-full">
                        <span className="ct-info-label">Submitted by</span>
                        <span className="ct-info-value">{selected.rep.brokerName}</span>
                      </div>
                    )}
                  </div>

                  <div className="ct-panel-actions">
                    <button className="ct-btn-edit-panel" onClick={startEdit}>
                      ✏️ Edit
                    </button>
                    {/* Only allow deleting standalone contacts */}
                    {selected.standaloneId && selected.deals.length === 0 && (
                      <button
                        className="ct-btn-delete-panel"
                        onClick={() => setDeleteTarget(selected.standaloneId)}
                      >
                        🗑 Delete
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="ct-panel-section">
                  <div className="ct-panel-section-title">✏️ Edit Contact Info</div>
                  <form onSubmit={handleSave}>
                    <div className="ct-form-row">
                      <div className="ct-form-field">
                        <label>First Name <span>*</span></label>
                        <input value={editForm.firstName} onChange={e => setEditForm(f => ({ ...f, firstName: e.target.value }))} required />
                      </div>
                      <div className="ct-form-field">
                        <label>Last Name <span>*</span></label>
                        <input value={editForm.lastName} onChange={e => setEditForm(f => ({ ...f, lastName: e.target.value }))} required />
                      </div>
                    </div>
                    <div className="ct-form-field">
                      <label>Contact Number</label>
                      <input
                        type="tel" inputMode="numeric"
                        value={editForm.contactNumber}
                        onChange={e => setEditForm(f => ({ ...f, contactNumber: e.target.value.replace(/[^0-9+() -]/g, "") }))}
                        placeholder="+1 (416) 555-0100"
                      />
                    </div>
                    <div className="ct-form-field">
                      <label>Home Address</label>
                      <AddressAutocomplete
                        value={editForm.address}
                        onChange={val => setEditForm(f => ({ ...f, address: val }))}
                        placeholder="e.g. 123 Maple St, Toronto, ON"
                      />
                    </div>
                    <div className="ct-form-field">
                      <label>District</label>
                      <input value={editForm.district} onChange={e => setEditForm(f => ({ ...f, district: e.target.value }))} placeholder="e.g. Downtown Toronto" />
                    </div>
                    <div className="ct-modal-actions">
                      <button type="button" className="ct-btn-cancel" onClick={() => setEditing(false)}>Cancel</button>
                      <button type="submit" className="ct-btn-save" disabled={saving}>{saving ? "Saving…" : "Save Changes"}</button>
                    </div>
                  </form>
                </div>
              )}

              {/* Deals section */}
              <div className="ct-panel-section">
                <div className="ct-panel-section-title">🏠 Deals ({selected.deals.length})</div>
                {selected.deals.length === 0 ? (
                  <div className="ct-no-deals-msg">
                    <p>No deals linked to this contact yet.</p>
                    {role === "Broker" && (
                      <button className="ct-btn-initiate" onClick={() => navigate("/initiate-deal")}>
                        ➕ Initiate a Deal
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="ct-deals-list">
                    {selected.deals.map((deal, i) => (
                      <div key={deal.id} className="ct-deal-item">
                        <div className="ct-deal-item-top">
                          <div className="ct-deal-num">Deal {i + 1}</div>
                          <span className={badgeClass(deal.dealStatus)}>{deal.dealStatus}</span>
                        </div>
                        {(deal.subjectProperty || deal.district) && (
                          <div className="ct-deal-prop">
                            📍 {deal.subjectProperty || deal.district}
                          </div>
                        )}
                        <button className="ct-deal-view-btn" onClick={() => navigate(dealPath(deal.propertyId))}>
                          View Deal →
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>
          </div>
        </>
      )}

      {/* ══════════════════════════════════════
          ADD CONTACT MODAL
      ══════════════════════════════════════ */}
      {showAdd && (
        <div className="ct-modal-overlay" onClick={() => setShowAdd(false)}>
          <div className="ct-modal" onClick={e => e.stopPropagation()}>
            <button className="ct-modal-close" onClick={() => setShowAdd(false)}>✕</button>
            <div className="ct-modal-title">Add New Contact</div>
            <div className="ct-modal-sub">
              Create a standalone contact not linked to any deal.
            </div>
            <form onSubmit={handleAdd}>
              <div className="ct-form-row">
                <div className="ct-form-field">
                  <label>First Name <span>*</span></label>
                  <input
                    value={addForm.firstName}
                    onChange={e => setAddForm(f => ({ ...f, firstName: e.target.value }))}
                    placeholder="John"
                    required
                  />
                </div>
                <div className="ct-form-field">
                  <label>Last Name <span>*</span></label>
                  <input
                    value={addForm.lastName}
                    onChange={e => setAddForm(f => ({ ...f, lastName: e.target.value }))}
                    placeholder="Smith"
                    required
                  />
                </div>
              </div>
              <div className="ct-form-field">
                <label>Contact Number</label>
                <input
                  type="tel" inputMode="numeric"
                  value={addForm.contactNumber}
                  onChange={e => setAddForm(f => ({ ...f, contactNumber: e.target.value.replace(/[^0-9+() -]/g, "") }))}
                  placeholder="+1 (416) 555-0100"
                />
              </div>
              <div className="ct-form-field">
                <label>Home Address</label>
                <AddressAutocomplete
                  value={addForm.address}
                  onChange={val => setAddForm(f => ({ ...f, address: val }))}
                  placeholder="e.g. 123 Maple St, Toronto, ON"
                />
              </div>
              <div className="ct-form-field">
                <label>District</label>
                <input
                  value={addForm.district}
                  onChange={e => setAddForm(f => ({ ...f, district: e.target.value }))}
                  placeholder="e.g. Downtown Toronto"
                />
              </div>
              <div className="ct-modal-actions">
                <button type="button" className="ct-btn-cancel" onClick={() => setShowAdd(false)}>
                  Cancel
                </button>
                <button type="submit" className="ct-btn-save" disabled={adding}>
                  {adding ? "Adding…" : "Add Contact"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════
          DELETE CONFIRM MODAL
      ══════════════════════════════════════ */}
      {deleteTarget && (
        <div className="ct-modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="ct-modal ct-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="ct-modal-title">Delete Contact?</div>
            <div className="ct-modal-sub">
              This will permanently remove this contact. This action cannot be undone.
            </div>
            <div className="ct-modal-actions">
              <button className="ct-btn-cancel" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button className="ct-btn-delete-confirm" onClick={handleDelete} disabled={deleting}>
                {deleting ? "Deleting…" : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
