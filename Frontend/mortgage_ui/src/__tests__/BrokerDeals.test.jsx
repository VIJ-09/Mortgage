/**
 * BrokerDeals.test.jsx
 * Tests for src/pages/BrokerDeals.jsx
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
vi.mock("../pages/BrokerDeals.css",   () => ({}));
vi.mock("../components/ToastContainer", () => ({
  default: ({ toasts }) => (
    <div data-testid="toast-container">
      {toasts.map(t => <div key={t.id} data-testid="toast">{t.message}</div>)}
    </div>
  ),
}));

import api from "../Services/api";
import BrokerDeals from "../pages/BrokerDeals";

const makeProp = (overrides = {}) => ({
  id: "p1", ownerName: "Alice", last_name: "Smith",
  district: "Downtown", carpetArea: 1200, estimatedValue: 800000,
  contact_number: "4165550100", deal: "Pending",
  ...overrides,
});

const PENDING_PROP  = makeProp({ id: "p1", deal: "Pending"  });
const ACCEPTED_PROP = makeProp({ id: "p2", deal: "Accepted", ownerName: "Bob"   });
const REJECTED_PROP = makeProp({ id: "p3", deal: "Rejected", ownerName: "Carol" });

// ── Helper: get the tab buttons container ─────────────────────────────────────
// The tabs div has class "deals-tabs". This avoids ambiguity with status badges
// on deal cards which also contain "Pending", "Accepted", "Rejected".
const getTabsContainer = () => document.querySelector(".deals-tabs");
const getTabButton = (label) =>
  Array.from(document.querySelectorAll(".deals-tab-btn"))
       .find(btn => btn.textContent.includes(label));

const renderPage = (locationState = null) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: "/broker-deals", state: locationState }]}>
      <Routes>
        <Route path="/broker-deals"  element={<BrokerDeals />} />
        <Route path="/deal/:id"      element={<div data-testid="deal-detail">Deal Detail</div>} />
        <Route path="/initiate-deal" element={<div>Initiate Deal</div>} />
      </Routes>
    </MemoryRouter>
  );

describe("BrokerDeals", () => {
  beforeEach(() => {
    api.get.mockImplementation((url) => {
      if (url.startsWith("/documents/")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [PENDING_PROP, ACCEPTED_PROP, REJECTED_PROP] });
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

  it("renders all three tab buttons", async () => {
    renderPage();
    await waitFor(() => expect(getTabsContainer()).not.toBeNull());
    const tabs = getTabsContainer();
    expect(tabs.textContent).toMatch(/Pending/);
    expect(tabs.textContent).toMatch(/Accepted/);
    expect(tabs.textContent).toMatch(/Rejected/);
  });

  it("defaults to Pending tab and shows pending deals", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Alice"));
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.queryByText("Bob")).not.toBeInTheDocument();
  });

  it("switches to Accepted tab and shows accepted deals", async () => {
    renderPage();
    await waitFor(() => expect(getTabButton("Accepted")).toBeTruthy());
    fireEvent.click(getTabButton("Accepted"));
    await waitFor(() => expect(screen.getByText("Bob")).toBeInTheDocument());
    expect(screen.queryByText("Alice")).not.toBeInTheDocument();
  });

  it("switches to Rejected tab and shows rejected deals", async () => {
    renderPage();
    await waitFor(() => expect(getTabButton("Rejected")).toBeTruthy());
    fireEvent.click(getTabButton("Rejected"));
    await waitFor(() => expect(screen.getByText("Carol")).toBeInTheDocument());
  });

  it("initialises to tab from location.state", async () => {
    renderPage({ tab: "Accepted" });
    await waitFor(() => expect(screen.getByText("Bob")).toBeInTheDocument());
  });

  // ── Deal cards ──────────────────────────────────────────────────────────────

  it("renders deal card with district and contact number", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Alice"));
    expect(screen.getByText("Downtown")).toBeInTheDocument();
    expect(screen.getByText("4165550100")).toBeInTheDocument();
  });

  it("renders formatted estimated value", async () => {
    renderPage();
    await waitFor(() =>
      expect(screen.getByText("CA$800000")).toBeInTheDocument()
    );
  });

  it("navigates to deal detail when card is clicked", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Alice"));
    fireEvent.click(screen.getByText("Alice").closest(".deal-card"));
    expect(screen.getByTestId("deal-detail")).toBeInTheDocument();
  });

  it("navigates to deal detail when 'View Details' button is clicked", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Alice"));
    fireEvent.click(screen.getAllByText("View Details")[0]);
    expect(screen.getByTestId("deal-detail")).toBeInTheDocument();
  });

  // ── Empty states ────────────────────────────────────────────────────────────

  it("shows 'No pending deals yet' when Pending tab is empty", async () => {
    api.get.mockImplementation((url) => {
      if (url.startsWith("/documents/")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [ACCEPTED_PROP] });
    });
    renderPage();
    await waitFor(() =>
      expect(screen.getByText("No pending deals yet")).toBeInTheDocument()
    );
  });

  it("shows 'Initiate a Deal' button in empty Pending state", async () => {
    api.get.mockImplementation((url) => {
      if (url.startsWith("/documents/")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [] });
    });
    renderPage();
    await waitFor(() =>
      expect(screen.getByText("➕ Initiate a Deal")).toBeInTheDocument()
    );
  });

  it("shows 'No rejected deals' when Rejected tab is empty", async () => {
    api.get.mockImplementation((url) => {
      if (url.startsWith("/documents/")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [PENDING_PROP] });
    });
    renderPage();
    await waitFor(() => expect(getTabButton("Rejected")).toBeTruthy());
    fireEvent.click(getTabButton("Rejected"));
    await waitFor(() =>
      expect(screen.getByText("No rejected deals")).toBeInTheDocument()
    );
  });

  // ── Re-propose ──────────────────────────────────────────────────────────────

  it("shows Re-propose button only on Rejected deals", async () => {
    renderPage();
    await waitFor(() => expect(getTabButton("Rejected")).toBeTruthy());
    fireEvent.click(getTabButton("Rejected"));
    await waitFor(() => screen.getByText("Carol"));
    expect(screen.getByText("Re-propose")).toBeInTheDocument();
  });

  it("does NOT show Re-propose button on Pending deals", async () => {
    renderPage();
    await waitFor(() => screen.getByText("Alice"));
    expect(screen.queryByText("Re-propose")).not.toBeInTheDocument();
  });

  it("opens re-propose form when Re-propose is clicked", async () => {
    renderPage();
    await waitFor(() => expect(getTabButton("Rejected")).toBeTruthy());
    fireEvent.click(getTabButton("Rejected"));
    await waitFor(() => screen.getByText("Carol"));
    fireEvent.click(screen.getByText("Re-propose"));
    expect(screen.getByText("Re-propose Deal")).toBeInTheDocument();
  });

  it("closes re-propose form when Cancel is clicked", async () => {
    renderPage();
    await waitFor(() => expect(getTabButton("Rejected")).toBeTruthy());
    fireEvent.click(getTabButton("Rejected"));
    await waitFor(() => screen.getByText("Carol"));
    fireEvent.click(screen.getByText("Re-propose"));
    fireEvent.click(screen.getByText("Cancel"));
    expect(screen.queryByText("Re-propose Deal")).not.toBeInTheDocument();
  });

  it("submits PUT on re-propose form submit and shows success toast", async () => {
    api.put.mockResolvedValue({});
    renderPage();
    await waitFor(() => expect(getTabButton("Rejected")).toBeTruthy());
    fireEvent.click(getTabButton("Rejected"));
    await waitFor(() => screen.getByText("Carol"));
    fireEvent.click(screen.getByText("Re-propose"));
    fireEvent.click(screen.getByText("Submit Re-proposal"));
    await waitFor(() =>
      expect(api.put).toHaveBeenCalledWith(
        "/auth/properties/edit/p3",
        expect.any(Object)
      )
    );
    await waitFor(() =>
      expect(screen.getByTestId("toast")).toHaveTextContent(
        "Re-proposal submitted successfully."
      )
    );
  });

  // ── Search ──────────────────────────────────────────────────────────────────

  it("calls search API when Search button is clicked with a term", async () => {
    api.get.mockImplementation((url) => {
      if (url.includes("/auth/properties/search"))
        return Promise.resolve({ data: { data: [PENDING_PROP], totalRecords: 1 } });
      if (url.startsWith("/documents/")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [PENDING_PROP, ACCEPTED_PROP, REJECTED_PROP] });
    });
    renderPage();
    await waitFor(() => screen.getByText("Alice"));
    await userEvent.type(
      screen.getByPlaceholderText(/search by name/i),
      "Alice"
    );
    fireEvent.click(screen.getByText("Search"));
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith(
        expect.stringContaining("searchTerm=Alice")
      )
    );
  });

  it("clears search and returns to normal mode when Clear is clicked", async () => {
    api.get.mockImplementation((url) => {
      if (url.includes("/auth/properties/search"))
        return Promise.resolve({ data: { data: [PENDING_PROP], totalRecords: 1 } });
      if (url.startsWith("/documents/")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [PENDING_PROP, ACCEPTED_PROP, REJECTED_PROP] });
    });
    renderPage();
    await waitFor(() => screen.getByText("Alice"));
    await userEvent.type(
      screen.getByPlaceholderText(/search by name/i),
      "Alice"
    );
    fireEvent.click(screen.getByText("Search"));
    await waitFor(() => screen.getByText("✕ Clear"));
    fireEvent.click(screen.getByText("✕ Clear"));

    // After clearing, the tabs container should reappear
    await waitFor(() =>
      expect(getTabsContainer()).not.toBeNull()
    );
  });
});
