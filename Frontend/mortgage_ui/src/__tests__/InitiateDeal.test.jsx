/**
 * InitiateDeal.test.jsx
 * Tests for src/pages/InitiateDeal.jsx
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../Services/api", () => ({
  default: { get: vi.fn(), post: vi.fn() },
  isTokenExpired: vi.fn(() => false),
}));

vi.mock("../components/ToastContainer", () => ({
  default: ({ toasts }) => (
    <div data-testid="toast-container">
      {toasts.map((t) => (
        <div key={t.id} data-testid="toast">{t.message}</div>
      ))}
    </div>
  ),
}));

vi.mock("../components/AddressAutocomplete", () => ({
  default: ({ value, onChange, placeholder }) => (
    <input
      data-testid="address-autocomplete"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

vi.mock("../utils/convertToPdf", () => ({
  convertToPdf:         vi.fn(),
  SUPPORTED_EXTENSIONS: ".pdf,.docx",
  SUPPORTED_LABEL:      "PDF, Word",
  isSupported:          vi.fn(() => true),
}));

vi.mock("../utils/formatCAD", () => ({
  formatCAD: (n) => `CA$${n}`,
}));

vi.mock("../pages/InitiateDeal.css", () => ({}));

import api from "../Services/api";
import InitiateDeal from "../pages/InitiateDeal";

const renderDeal = () => {
  localStorage.setItem("user", JSON.stringify({ fullName: "Bob", role: "Broker" }));
  return render(
    <MemoryRouter initialEntries={["/initiate-deal"]}>
      <Routes>
        <Route path="/initiate-deal" element={<InitiateDeal />} />
        <Route path="/broker-deals"  element={<div>Broker Deals</div>} />
      </Routes>
    </MemoryRouter>
  );
};

// ── Step helpers ──────────────────────────────────────────────────────────────

const completeStep1 = () => {
  const ac = screen.getAllByTestId("address-autocomplete");
  // First AddressAutocomplete = subjectProperty, Second = district
  fireEvent.change(ac[0], { target: { value: "456 Oak Ave, Toronto, ON" } });
  fireEvent.change(ac[1], { target: { value: "Downtown Toronto, ON"    } });
  fireEvent.change(screen.getByPlaceholderText("e.g. 1200"),   { target: { value: "1200"   } });
  fireEvent.change(screen.getByPlaceholderText("e.g. 650000"), { target: { value: "650000" } });
  fireEvent.click(screen.getByText("Next →"));
};

const completeStep2 = async () => {
  // First/Last name inputs (not in autocomplete)
  await userEvent.type(screen.getByPlaceholderText("John"),              "Alice");
  await userEvent.type(screen.getByPlaceholderText("Smith"),             "Wonder");
  await userEvent.type(screen.getByPlaceholderText("+1 (416) 555-0100"), "4165551234");
  // Home Address autocomplete
  const ac = screen.getAllByTestId("address-autocomplete");
  fireEvent.change(ac[0], { target: { value: "123 Maple St" } });
  fireEvent.click(screen.getByText("Next →"));
};

const completeStep3 = () => {
  fireEvent.change(screen.getByDisplayValue("Select term…"),      { target: { value: "5 years" } });
  fireEvent.change(screen.getByDisplayValue("Select frequency…"), { target: { value: "Monthly" } });
  fireEvent.change(screen.getByPlaceholderText("e.g. 130000"),    { target: { value: "130000"  } });
  fireEvent.change(screen.getByPlaceholderText("e.g. 520000"),    { target: { value: "520000"  } });
  fireEvent.click(screen.getByText("Next →"));
};

describe("InitiateDeal – multi-step form", () => {
  describe("Step 1 – Property Details", () => {
    it("renders Property Details heading", () => {
      renderDeal();
      expect(screen.getByText(/🏠 Property Details/)).toBeInTheDocument();
    });

    it("Next button is disabled when fields are empty", () => {
      renderDeal();
      expect(screen.getByText("Next →")).toBeDisabled();
    });

    it("Next button is enabled when all Step 1 fields are filled", () => {
      renderDeal();
      const ac = screen.getAllByTestId("address-autocomplete");
      fireEvent.change(ac[0], { target: { value: "456 Oak Ave" } });
      fireEvent.change(ac[1], { target: { value: "Downtown"    } });
      fireEvent.change(screen.getByPlaceholderText("e.g. 1200"),   { target: { value: "1200"   } });
      fireEvent.change(screen.getByPlaceholderText("e.g. 650000"), { target: { value: "650000" } });
      expect(screen.getByText("Next →")).not.toBeDisabled();
    });

    it("'+ Add Another Property' adds a second property block", () => {
      renderDeal();
      fireEvent.click(screen.getByText("+ Add Another Property"));
      expect(screen.getByText("Property 1")).toBeInTheDocument();
      expect(screen.getByText("Property 2")).toBeInTheDocument();
    });

    it("'✕ Remove' button (id-property-remove) removes the second property", () => {
      renderDeal();
      fireEvent.click(screen.getByText("+ Add Another Property"));
      // Use the specific class — avoids conflict with other ✕ buttons
      fireEvent.click(document.querySelector(".id-property-remove"));
      expect(screen.queryByText("Property 2")).not.toBeInTheDocument();
    });
  });

  describe("Step 1 → Step 2", () => {
    it("shows Step 2 heading after completing Step 1", async () => {
      renderDeal();
      api.get.mockResolvedValue({ data: [] });
      completeStep1();
      await waitFor(() =>
        expect(screen.getByText(/👤 Owner \/ Applicant/)).toBeInTheDocument()
      );
    });

    it("marks step 1 as 'done' in the progress bar", async () => {
      renderDeal();
      api.get.mockResolvedValue({ data: [] });
      completeStep1();
      await waitFor(() => {
        const step1 = screen.getByText("Property").closest(".id-step");
        expect(step1).toHaveClass("done");
      });
    });
  });

  describe("Step 2 – Owner / Applicant", () => {
    beforeEach(async () => {
      api.get.mockResolvedValue({ data: [] });
      renderDeal();
      completeStep1();
      await waitFor(() => screen.getByText(/👤 Owner/));
    });

    it("Next button disabled when required fields are empty", () => {
      expect(screen.getByText("Next →")).toBeDisabled();
    });

    it("co-applicant section hidden by default", () => {
      expect(screen.queryByText("Co-applicant Details")).not.toBeInTheDocument();
    });

    it("co-applicant section shown when checkbox toggled", () => {
      fireEvent.click(screen.getByText(/Add a co-applicant/));
      expect(screen.getByText("Co-applicant Details")).toBeInTheDocument();
    });

    it("Back button returns to Step 1", () => {
      fireEvent.click(screen.getByText("← Back"));
      expect(screen.getByText(/🏠 Property Details/)).toBeInTheDocument();
    });
  });

  describe("Step 3 – Mortgage Details", () => {
    beforeEach(async () => {
      api.get.mockResolvedValue({ data: [] });
      renderDeal();
      completeStep1();
      await waitFor(() => screen.getByText(/👤 Owner/));
      await completeStep2();
      await waitFor(() => screen.getByText(/📄 Mortgage Details/));
    });

    it("shows Mortgage Details heading", () => {
      expect(screen.getByText(/📄 Mortgage Details/)).toBeInTheDocument();
    });

    it("Next disabled when mortgage fields are empty", () => {
      expect(screen.getByText("Next →")).toBeDisabled();
    });

    it("Next enabled after filling required mortgage fields", () => {
      fireEvent.change(screen.getByDisplayValue("Select term…"),      { target: { value: "5 years" } });
      fireEvent.change(screen.getByDisplayValue("Select frequency…"), { target: { value: "Monthly" } });
      fireEvent.change(screen.getByPlaceholderText("e.g. 130000"),    { target: { value: "130000"  } });
      fireEvent.change(screen.getByPlaceholderText("e.g. 520000"),    { target: { value: "520000"  } });
      expect(screen.getByText("Next →")).not.toBeDisabled();
    });
  });

  describe("Step 4 – Lender Information", () => {
    beforeEach(async () => {
      api.get.mockResolvedValue({ data: [] });
      renderDeal();
      completeStep1();
      await waitFor(() => screen.getByText(/👤 Owner/));
      await completeStep2();
      await waitFor(() => screen.getByText(/📄 Mortgage/));
      completeStep3();
      await waitFor(() => screen.getByText(/🏦 Lender Information/));
    });

    it("shows Lender Information heading", () => {
      expect(screen.getByText(/🏦 Lender Information/)).toBeInTheDocument();
    });

    it("Submit Deal disabled when bank/advisor are empty", () => {
      expect(screen.getByText(/Submit Deal/)).toBeDisabled();
    });

    it("Submit Deal enabled after filling bank and advisor", () => {
      fireEvent.change(screen.getByDisplayValue("Select bank…"),            { target: { value: "TD Canada Trust" } });
      fireEvent.change(screen.getByPlaceholderText("e.g. Sarah Johnson"),   { target: { value: "Sarah J."       } });
      expect(screen.getByText(/Submit Deal/)).not.toBeDisabled();
    });

    it("calls POST /auth/register-property on submit", async () => {
      api.post.mockResolvedValue({ data: { dealId: "deal-123" } });
      fireEvent.change(screen.getByDisplayValue("Select bank…"),          { target: { value: "TD Canada Trust" } });
      fireEvent.change(screen.getByPlaceholderText("e.g. Sarah Johnson"), { target: { value: "Sarah J."       } });
      fireEvent.click(screen.getByText(/Submit Deal/));
      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
          "/auth/register-property",
          expect.objectContaining({
            lender: expect.objectContaining({ bankName: "TD Canada Trust" }),
          })
        )
      );
    });

    it("shows error toast on API failure", async () => {
      api.post.mockRejectedValue(new Error("Server error"));
      fireEvent.change(screen.getByDisplayValue("Select bank…"),          { target: { value: "RBC Royal Bank" } });
      fireEvent.change(screen.getByPlaceholderText("e.g. Sarah Johnson"), { target: { value: "James K."      } });
      fireEvent.click(screen.getByText(/Submit Deal/));
      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent(/failed to initiate deal/i)
      );
    });
  });

  describe("Step 5 – Documents & Success", () => {
    const goToStep5 = async () => {
      api.get.mockResolvedValue({ data: [] });
      api.post.mockResolvedValue({ data: { dealId: "deal-123" } });
      renderDeal();
      completeStep1();
      await waitFor(() => screen.getByText(/👤 Owner/));
      await completeStep2();
      await waitFor(() => screen.getByText(/📄 Mortgage/));
      completeStep3();
      await waitFor(() => screen.getByText(/🏦 Lender/));
      fireEvent.change(screen.getByDisplayValue("Select bank…"),          { target: { value: "TD Canada Trust" } });
      fireEvent.change(screen.getByPlaceholderText("e.g. Sarah Johnson"), { target: { value: "Sarah J."       } });
      fireEvent.click(screen.getByText(/Submit Deal/));
      await waitFor(() => screen.getByText(/📎 Documents/));
    };

    it("shows documents step after successful submit", async () => {
      await goToStep5();
      expect(screen.getByText(/📎 Documents/)).toBeInTheDocument();
    });

    it("shows success screen after clicking Skip", async () => {
      await goToStep5();
      fireEvent.click(screen.getByText("Skip"));
      await waitFor(() =>
        expect(screen.getByText("Deal Initiated!")).toBeInTheDocument()
      );
    });

    it("shows 'View My Deals' on success screen", async () => {
      await goToStep5();
      fireEvent.click(screen.getByText("Skip"));
      await waitFor(() =>
        expect(screen.getByText("View My Deals")).toBeInTheDocument()
      );
    });

    it("'View My Deals' navigates to /broker-deals", async () => {
      await goToStep5();
      fireEvent.click(screen.getByText("Skip"));
      await waitFor(() => screen.getByText("View My Deals"));
      fireEvent.click(screen.getByText("View My Deals"));
      expect(screen.getByText("Broker Deals")).toBeInTheDocument();
    });

    it("'Initiate Another Deal' resets form to step 1", async () => {
      await goToStep5();
      fireEvent.click(screen.getByText("Skip"));
      await waitFor(() => screen.getByText("Initiate Another Deal"));
      fireEvent.click(screen.getByText("Initiate Another Deal"));
      expect(screen.getByText(/🏠 Property Details/)).toBeInTheDocument();
    });
  });
});
