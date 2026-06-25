/**
 * BrokerageProperties.test.jsx
 * Tests for src/pages/BrokerageProperties.jsx
 *
 * Covers:
 *  - Loading / error states
 *  - New Deals tab (Pending) and Past Deals tab
 *  - Property cards render correctly
 *  - Accept button triggers confirm modal → PUT call → success toast
 *  - Reject button opens reject modal with reason textarea
 *  - Reject confirm triggers PUT with rejection reason
 *  - Cancel on both modals closes them without API call
 *  - Empty state per tab
 *  - Navigation to admin deal detail
 *  - getBrokerName shows broker name from loaded brokers
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../Services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  isTokenExpired: vi.fn(() => false),
}));
vi.mock("../hooks/useRefetchOnFocus", () => ({ useRefetchOnFocus: vi.fn() }));
vi.mock("../hooks/useDebounce",       () => ({ useDebounce: (val) => val }));
vi.mock("../utils/formatCAD",         () => ({ formatCAD: (n) => `CA$${n}` }));
vi.mock("../pages/BrokerageProperties.css", () => ({}));
vi.mock("../components/ToastContainer", () => ({
  default: ({ toasts }) => (
    <div data-testid="toast-container">
      {toasts.map(t => <div key={t.id} data-testid="toast">{t.message}</div>)}
    </div>
  ),
}));
vi.mock("../components/ConfirmModal", () => ({
  default: ({ title, onConfirm, onCancel }) => (
    <div data-testid="confirm-modal">
      <div>{title}</div>
      <button onClick={onConfirm}>Confirm</button>
      <button onClick={onCancel}>Cancel</button>
    </div>
  ),
}));

import api from "../Services/api";
import BrokerageProperties from "../pages/BrokerageProperties";

// ── Sample data ───────────────────────────────────────────────────────────────
const PENDING_PROP = {
  id: "p1", ownerName: "Alice", last_name: "Smith",
  district: "Downtown", carpetArea: 1200, estimatedValue: 800000,
  contact_number: "4165550100", deal: "Pending", brokerId: 10,
};
const ACCEPTED_PROP = {
  id: "p2", ownerName: "Bob", last_name: "Jones",
  district: "Uptown", carpetArea: 900, estimatedValue: 600000,
  contact_number: "4165550200", deal: "Accepted", brokerId: 10,
};
const BROKER = { brokerId: 10, brokerName: "John Broker", email: "john@gmail.com" };

const renderPage = (locationState = null) => {
  localStorage.setItem("user", JSON.stringify({ role: "BrokerageAdmin", name: "Alice" }));
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/brokerage-properties", state: locationState }]}>
      <Routes>
        <Route path="/brokerage-properties" element={<BrokerageProperties />} />
        <Route path="/admin-deal/:id"        element={<div data-testid="admin-deal">Admin Deal</div>} />
        <Route path="/brokers-under-me"      element={<div>Brokers</div>} />
      </Routes>
    </MemoryRouter>
  );
};

describe("BrokerageProperties", () => {
  beforeEach(() => {
    api.get.mockImplementation((url) => {
      if (url === "/auth/with-admin")
        return Promise.resolve({ data: [BROKER] });
      return Promise.resolve({ data: [PENDING_PROP, ACCEPTED_PROP] });
    });
  });

  // ── Loading / error ─────────────────────────────────────────────────────────

  it("shows 'Loading...' while API is pending", () => {
    api.get.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it("shows error message when API fails", async () => {
    api.get.mockRejectedValue(new Error("Network error"));
    renderPage();
    await waitFor(() =>
      expect(screen.getByText("Failed to load properties")).toBeInTheDocument()
    );
  });

  // ── Tabs ────────────────────────────────────────────────────────────────────

  it("renders New Deals and Past Deals tabs", async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText(/New Deals/)).toBeInTheDocument();
      expect(screen.getByText(/Past Deals/)).toBeInTheDocument();
    });
  });

  it("defaults to New Deals tab showing only Pending properties", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Alice Smith"));
    expect(screen.getByText("Alice Smith")).toBeInTheDocument();
    expect(screen.queryByText("Bob Jones")).not.toBeInTheDocument();
  });

  it("switches to Past Deals tab and shows Accepted/Rejected deals", async () => {
    renderPage();
    await waitFor(() => screen.getByText(/Past Deals/));
    fireEvent.click(screen.getByText(/Past Deals/));
    await waitFor(() =>
      expect(screen.getByText("Bob Jones")).toBeInTheDocument()
    );
    expect(screen.queryByText("Alice Smith")).not.toBeInTheDocument();
  });

  it("initialises to tab from location.state", async () => {
    renderPage({ tab: "past" });
    await waitFor(() =>
      expect(screen.getByText("Bob Jones")).toBeInTheDocument()
    );
  });

  // ── Deal cards ──────────────────────────────────────────────────────────────

  it("renders property card with district, carpet area, contact", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Alice Smith"));
    expect(screen.getByText("Downtown")).toBeInTheDocument();
    expect(screen.getByText("1200 sq.ft")).toBeInTheDocument();
    expect(screen.getByText("4165550100")).toBeInTheDocument();
  });

  it("shows broker name from loaded brokers list", async () => {
    renderPage();
    await waitFor(() => screen.getByText("John Broker"));
    expect(screen.getByText("John Broker")).toBeInTheDocument();
  });

  it("shows formatted estimated value", async () => {
    renderPage();
    await waitFor(() =>
      expect(screen.getByText("CA$800000")).toBeInTheDocument()
    );
  });

  it("navigates to admin deal detail on card click", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Alice Smith"));
    fireEvent.click(screen.getByText("Alice Smith").closest(".admin-deal-card"));
    expect(screen.getByTestId("admin-deal")).toBeInTheDocument();
  });

  // ── Accept flow ─────────────────────────────────────────────────────────────

  it("shows Accept and Reject buttons only on Pending deals", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Alice Smith"));
    expect(screen.getByText("Accept")).toBeInTheDocument();
    expect(screen.getByText("Reject")).toBeInTheDocument();
  });

  it("does NOT show Accept/Reject on non-Pending deals", async () => {
    renderPage();
    await waitFor(() => screen.getByText(/Past Deals/));
    fireEvent.click(screen.getByText(/Past Deals/));
    await waitFor(() => screen.getByText("Bob Jones"));
    expect(screen.queryByText("Accept")).not.toBeInTheDocument();
    expect(screen.queryByText("Reject")).not.toBeInTheDocument();
  });

  it("opens confirm modal when Accept is clicked", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Accept"));
    fireEvent.click(screen.getByText("Accept"));
    expect(screen.getByTestId("confirm-modal")).toBeInTheDocument();
    expect(screen.getByText("Accept this deal?")).toBeInTheDocument();
  });

  it("calls PUT /update-deal with Accepted on confirm", async () => {
    api.put.mockResolvedValue({});
    renderPage();
    await waitFor(() => screen.getByText("Accept"));
    fireEvent.click(screen.getByText("Accept"));
    fireEvent.click(screen.getByText("Confirm"));
    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith(
        "/auth/properties/update-deal/p1",
        { deal: "Accepted", rejectionReason: null },
        expect.any(Object)
      )
    );
  });

  it("shows success toast after accepting", async () => {
    api.put.mockResolvedValue({});
    renderPage();
    await waitFor(() => screen.getByText("Accept"));
    fireEvent.click(screen.getByText("Accept"));
    fireEvent.click(screen.getByText("Confirm"));
    await waitFor(() =>
      expect(screen.getByTestId("toast")).toHaveTextContent("Deal accepted successfully.")
    );
  });

  it("closes confirm modal when Cancel is clicked without calling PUT", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Accept"));
    fireEvent.click(screen.getByText("Accept"));
    fireEvent.click(screen.getByText("Cancel"));
    expect(screen.queryByTestId("confirm-modal")).not.toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();
  });

  // ── Reject flow ─────────────────────────────────────────────────────────────

  it("opens reject modal when Reject is clicked", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Reject"));
    fireEvent.click(screen.getByText("Reject"));
    expect(screen.getByText("Reject this deal?")).toBeInTheDocument();
  });

  it("reject modal has a reason textarea", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Reject"));
    fireEvent.click(screen.getByText("Reject"));
    expect(
      screen.getByPlaceholderText(/e.g. Estimated value is too low/i)
    ).toBeInTheDocument();
  });

  it("calls PUT with rejection reason on confirm reject", async () => {
    api.put.mockResolvedValue({});
    renderPage();
    await waitFor(() => screen.getByText("Reject"));
    fireEvent.click(screen.getByText("Reject"));

    await userEvent.type(
      screen.getByPlaceholderText(/e.g. Estimated value/i),
      "Insufficient documentation"
    );
    fireEvent.click(screen.getByText("Confirm Rejection"));

    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith(
        "/auth/properties/update-deal/p1",
        { deal: "Rejected", rejectionReason: "Insufficient documentation" },
        expect.any(Object)
      )
    );
  });

  it("closes reject modal when Cancel is clicked", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Reject"));
    fireEvent.click(screen.getByText("Reject"));
    fireEvent.click(screen.getByText("Cancel"));
    expect(screen.queryByText("Reject this deal?")).not.toBeInTheDocument();
  });

  // ── Empty states ────────────────────────────────────────────────────────────

  it("shows 'No new deals waiting' when no Pending deals", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/auth/with-admin") return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [ACCEPTED_PROP] });
    });
    renderPage();
    await waitFor(() =>
      expect(screen.getByText("No new deals waiting")).toBeInTheDocument()
    );
  });

  it("shows 'No past deals yet' when no Accepted/Rejected deals", async () => {
    api.get.mockImplementation((url) => {
      if (url === "/auth/with-admin") return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [PENDING_PROP] });
    });
    renderPage();
    await waitFor(() => screen.getByText(/Past Deals/));
    fireEvent.click(screen.getByText(/Past Deals/));
    await waitFor(() =>
      expect(screen.getByText("No past deals yet")).toBeInTheDocument()
    );
  });
});
