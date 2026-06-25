import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../Services/api";
import { useToast } from "../hooks/useToast";
import ToastContainer from "../components/ToastContainer";
import AddressAutocomplete from "../components/AddressAutocomplete";
import "./EditProperty.css";

const CANADIAN_BANKS = [
  "TD Canada Trust",
  "RBC Royal Bank",
  "Scotiabank",
  "BMO Bank of Montreal",
  "CIBC",
  "National Bank of Canada",
];

const MORTGAGE_TYPES = ["Fixed Rate", "Variable Rate", "Open Mortgage", "Closed Mortgage", "Hybrid Mortgage"];
const MORTGAGE_TERMS = ["6 months", "1 year", "2 years", "3 years", "4 years", "5 years", "7 years", "10 years"];
const AMORTIZATION   = ["10 years", "15 years", "20 years", "25 years", "30 years"];
const PAYMENT_FREQS  = ["Monthly", "Semi-Monthly", "Bi-Weekly", "Weekly", "Accelerated Bi-Weekly", "Accelerated Weekly"];

export default function EditProperty() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toasts, addToast, removeToast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  // ── Owner / Property ──
  const [form, setForm] = useState({
    ownerName: "",
    last_name: "",
    contact_number: "",
    ownerAddress: "",
    subjectProperty: "",
    district: "",
    carpetArea: "",
    estimatedValue: "",
    hasCoApplicant: false,
    coApplicantFirstName: "",
    coApplicantLastName: "",
    coApplicantContact: "",
    coApplicantRelation: "",
  });

  // ── Mortgage ──
  const [hasMortgage, setHasMortgage] = useState(false);
  const [mortgage, setMortgage] = useState({
    mortgageTerm: "",
    paymentFrequency: "",
    downPayment: "",
    loanAmount: "",
    notes: "",
  });

  // ── Lender ──
  const [hasLender, setHasLender] = useState(false);
  const [lender, setLender] = useState({
    bankName: "",
    branchName: "",
    branchContact: "",
    advisorName: "",
    advisorContact: "",
    referenceNumber: "",
  });

  // ── Load existing data ──
  useEffect(() => {
    api.get(`/auth/properties/broker`).then(res => {
      const p = res.data.find(p => p.id === id);
      if (!p) return;

      setForm({
        ownerName:            p.ownerName            || "",
        last_name:            p.last_name            || "",
        contact_number:       p.contact_number       || "",
        ownerAddress:         p.ownerAddress         || "",
        subjectProperty:      p.subjectProperty      || "",
        district:             p.district             || "",
        carpetArea:           p.carpetArea           || "",
        estimatedValue:       p.estimatedValue       || "",
        hasCoApplicant:       p.hasCoApplicant       || false,
        coApplicantFirstName: p.coApplicantFirstName || "",
        coApplicantLastName:  p.coApplicantLastName  || "",
        coApplicantContact:   p.coApplicantContact   || "",
        coApplicantRelation:  p.coApplicantRelation  || "",
      });

      if (p.mortgageDetail) {
        setHasMortgage(true);
        setMortgage({
          mortgageTerm:    p.mortgageDetail.mortgageTerm    || "",
          paymentFrequency: p.mortgageDetail.paymentFrequency || "",
          downPayment:     p.mortgageDetail.downPayment     || "",
          loanAmount:      p.mortgageDetail.loanAmount      || "",
          notes:           p.mortgageDetail.notes           || "",
        });
      }

      if (p.lenderDetail) {
        setHasLender(true);
        setLender({
          bankName:        p.lenderDetail.bankName        || "",
          branchName:      p.lenderDetail.branchName      || "",
          branchContact:   p.lenderDetail.branchContact   || "",
          advisorName:     p.lenderDetail.advisorName     || "",
          advisorContact:  p.lenderDetail.advisorContact  || "",
          referenceNumber: p.lenderDetail.referenceNumber || "",
        });
      }
    });
  }, [id]);

  const handleChange  = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const handleMtg     = (e) => setMortgage({ ...mortgage, [e.target.name]: e.target.value });
  const handleLnd     = (e) => setLender({ ...lender, [e.target.name]: e.target.value });

  const toggleCoApplicant = () => {
    setForm(prev => ({
      ...prev,
      hasCoApplicant: !prev.hasCoApplicant,
      ...(!prev.hasCoApplicant ? {} : {
        coApplicantFirstName: "",
        coApplicantLastName: "",
        coApplicantContact: "",
        coApplicantRelation: "",
      }),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.put(`/auth/properties/edit/${id}`, {
        ...form,
        mortgage: hasMortgage ? {
          mortgageTerm:     mortgage.mortgageTerm,
          paymentFrequency: mortgage.paymentFrequency,
          downPayment:      Number(mortgage.downPayment),
          loanAmount:       Number(mortgage.loanAmount),
          notes:            mortgage.notes || null,
        } : null,
        lender: hasLender ? {
          bankName:        lender.bankName,
          branchName:      lender.branchName      || null,
          branchContact:   lender.branchContact   || null,
          advisorName:     lender.advisorName,
          advisorContact:  lender.advisorContact  || null,
          referenceNumber: lender.referenceNumber || null,
        } : null,
      });
      navigate("/broker-deals");
    } catch (err) {
      addToast("Failed to save changes. Please try again.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-container">
      <h2>Edit Property</h2>

      <form onSubmit={handleSubmit}>

        {/* ── Primary Owner ── */}
        <div className="form-section-label">Primary Owner</div>
        <input name="ownerName"      value={form.ownerName}      onChange={handleChange} placeholder="First Name"           required />
        <input name="last_name"      value={form.last_name}      onChange={handleChange} placeholder="Last Name"            required />
        <input name="contact_number" value={form.contact_number} placeholder="Contact Number"
          type="tel" inputMode="numeric" required
          onChange={e => setForm(f => ({ ...f, contact_number: e.target.value.replace(/[^0-9+() -]/g, "") }))} />

        <div className="form-section-label">Home Address</div>
        <AddressAutocomplete
          value={form.ownerAddress}
          onChange={val => setForm(f => ({ ...f, ownerAddress: val }))}
          placeholder="e.g. 123 Maple St, Toronto, ON"
        />

        <div className="form-section-label">Subject Property Address</div>
        <AddressAutocomplete
          value={form.subjectProperty}
          onChange={val => setForm(f => ({ ...f, subjectProperty: val }))}
          placeholder="e.g. 456 Oak Ave, Toronto, ON M5V 1A1"
        />

        <input name="district"       value={form.district}       onChange={handleChange} placeholder="District"             required />
        <input name="carpetArea"     value={form.carpetArea}     onChange={handleChange} placeholder="Carpet Area (sq.ft)"  type="number" required />
        <input name="estimatedValue" value={form.estimatedValue} onChange={handleChange} placeholder="Estimated Value (CA$)" type="number" required />

        {/* ── Co-applicant Toggle ── */}
        <div className="co-app-toggle" onClick={toggleCoApplicant}>
          <div className={`co-app-checkbox ${form.hasCoApplicant ? "checked" : ""}`}>
            {form.hasCoApplicant && "✓"}
          </div>
          <span className="co-app-toggle-label">Add a co-applicant to this mortgage</span>
        </div>

        {form.hasCoApplicant && (
          <div className="co-app-section">
            <div className="form-section-label">Co-applicant Details</div>
            <input name="coApplicantFirstName" value={form.coApplicantFirstName} onChange={handleChange} placeholder="First Name"    required />
            <input name="coApplicantLastName"  value={form.coApplicantLastName}  onChange={handleChange} placeholder="Last Name"     required />
            <input name="coApplicantContact" value={form.coApplicantContact} placeholder="Contact Number"
              type="tel" inputMode="numeric" required
              onChange={e => setForm(f => ({ ...f, coApplicantContact: e.target.value.replace(/[^0-9+() -]/g, "") }))} />
            <input name="coApplicantRelation"  value={form.coApplicantRelation}  onChange={handleChange} placeholder="Relation to Primary Owner (e.g. Spouse, Parent)" required />
          </div>
        )}

        {/* ── Mortgage Toggle ── */}
        <div className="co-app-toggle" onClick={() => setHasMortgage(p => !p)}>
          <div className={`co-app-checkbox ${hasMortgage ? "checked" : ""}`}>
            {hasMortgage && "✓"}
          </div>
          <span className="co-app-toggle-label">Edit mortgage details</span>
        </div>

        {hasMortgage && (
          <div className="co-app-section">
            <div className="form-section-label">Mortgage Details</div>

            <div className="edit-two-col">
              <div>
                <label className="edit-field-label">Mortgage Term <span>*</span></label>
                <select className="edit-select" name="mortgageTerm" value={mortgage.mortgageTerm} onChange={handleMtg} required>
                  <option value="">Select term…</option>
                  {MORTGAGE_TERMS.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="edit-field-label">Payment Frequency <span>*</span></label>
                <select className="edit-select" name="paymentFrequency" value={mortgage.paymentFrequency} onChange={handleMtg} required>
                  <option value="">Select frequency…</option>
                  {PAYMENT_FREQS.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div className="edit-two-col">
              <div>
                <label className="edit-field-label">Down Payment (CA$) <span>*</span></label>
                <input className="edit-col-input" name="downPayment" type="number" placeholder="e.g. 130000" value={mortgage.downPayment} onChange={handleMtg} required />
              </div>
              <div>
                <label className="edit-field-label">Loan Amount (CA$) <span>*</span></label>
                <input className="edit-col-input" name="loanAmount" type="number" placeholder="e.g. 520000" value={mortgage.loanAmount} onChange={handleMtg} required />
              </div>
            </div>

            <label className="edit-field-label">Additional Notes</label>
            <textarea className="edit-textarea" name="notes" rows={3} placeholder="Any special conditions or notes…" value={mortgage.notes} onChange={handleMtg} />
          </div>
        )}

        {/* ── Lender Toggle ── */}
        <div className="co-app-toggle" onClick={() => setHasLender(p => !p)}>
          <div className={`co-app-checkbox ${hasLender ? "checked" : ""}`}>
            {hasLender && "✓"}
          </div>
          <span className="co-app-toggle-label">Edit lender details</span>
        </div>

        {hasLender && (
          <div className="co-app-section">
            <div className="form-section-label">Lender Details</div>

            <div className="edit-two-col">
              <div>
                <label className="edit-field-label">Bank / Institution <span>*</span></label>
                <select className="edit-select" name="bankName" value={lender.bankName} onChange={handleLnd} required>
                  <option value="">Select bank…</option>
                  {CANADIAN_BANKS.map(b => <option key={b}>{b}</option>)}
                </select>
              </div>
              <div>
                <label className="edit-field-label">Branch Address</label>
                <AddressAutocomplete
                  value={lender.branchName}
                  onChange={val => setLender(l => ({ ...l, branchName: val }))}
                  placeholder="e.g. 100 King St W, Toronto, ON"
                />
              </div>
            </div>

            <div className="edit-two-col">
              <div>
                <label className="edit-field-label">Branch Contact</label>
                <input className="edit-col-input" name="branchContact" type="tel"
                  inputMode="numeric"
                  placeholder="+1 (416) 555-0200" value={lender.branchContact}
                  onChange={e => setLender(l => ({ ...l, branchContact: e.target.value.replace(/[^0-9+() -]/g, "") }))} />
              </div>
              <div>
                <label className="edit-field-label">Reference / Application #</label>
                <input className="edit-col-input" name="referenceNumber" type="text" placeholder="e.g. MTG-2024-00123" value={lender.referenceNumber} onChange={handleLnd} />
              </div>
            </div>

            <div className="edit-two-col">
              <div>
                <label className="edit-field-label">Advisor Name <span>*</span></label>
                <input className="edit-col-input" name="advisorName" type="text" placeholder="e.g. Sarah Johnson" value={lender.advisorName} onChange={handleLnd} required />
              </div>
              <div>
                <label className="edit-field-label">Advisor Contact</label>
                <input className="edit-col-input" name="advisorContact" type="tel"
                  inputMode="numeric"
                  placeholder="+1 (416) 555-0201" value={lender.advisorContact}
                  onChange={e => setLender(l => ({ ...l, advisorContact: e.target.value.replace(/[^0-9+() -]/g, "") }))} />
              </div>
            </div>
          </div>
        )}

        <button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : "Save Changes"}
        </button>

      </form>

      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
