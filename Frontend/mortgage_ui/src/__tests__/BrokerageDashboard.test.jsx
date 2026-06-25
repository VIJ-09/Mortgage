/**
 * BrokerageDashboard.test.jsx
 * Tests for src/pages/BrokerageDashboard.jsx
 *
 * The component renders: <h1>Welcome back, <span>{name}</span> 👋</h1>
 * So we query the <span> text directly, not the full h1 text.
 * name is set from storedUser.name first, then storedUser.fullName as fallback.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../Services/api", () => ({
  default: { get: vi.fn() },
  isTokenExpired: vi.fn(() => false),
}));

vi.mock("../hooks/useRefetchOnFocus", () => ({
  useRefetchOnFocus: vi.fn(),
}));

vi.mock("../pages/BrokerageDashboard.css", () => ({}));

import api from "../Services/api";
import BrokerageDashboard from "../pages/BrokerageDashboard";

const PROPERTIES = [
  { deal: "Pending"  },
  { deal: "Pending"  },
  { deal: "Pending"  },
  { deal: "Accepted" },
  { deal: "Rejected" },
];
const BROKERS = [{ id: 1 }, { id: 2 }];

// Note: renderDashboard does NOT set localStorage — each test sets it itself
// so the fallback test can set { fullName } without { name } being present.
const renderDashboard = () =>
  render(
    <MemoryRouter initialEntries={["/brokerage-dashboard"]}>
      <Routes>
        <Route path="/brokerage-dashboard"  element={<BrokerageDashboard />} />
        <Route path="/brokerage-properties" element={<div>Properties Page</div>} />
        <Route path="/register/broker"      element={<div>Add Broker Page</div>} />
        <Route path="/brokers-under-me"     element={<div>Brokers Page</div>} />
        <Route path="/chat"                 element={<div>Chat Page</div>} />
      </Routes>
    </MemoryRouter>
  );

describe("BrokerageDashboard", () => {
  describe("Welcome message", () => {
    it("shows admin name field from localStorage", async () => {
      // Has 'name' field → component uses storedUser.name
      localStorage.setItem("user", JSON.stringify({ name: "Alice", role: "BrokerageAdmin" }));
      api.get.mockResolvedValue({ data: [] });
      renderDashboard();
      // The name is rendered inside a <span> in the h1
      await waitFor(() =>
        expect(screen.getByText("Alice")).toBeInTheDocument()
      );
    });

    it("falls back to fullName when name field is absent", async () => {
      // Has only 'fullName', no 'name' → component uses storedUser.fullName
      localStorage.setItem("user", JSON.stringify({ fullName: "Alice Admin", role: "BrokerageAdmin" }));
      api.get.mockResolvedValue({ data: [] });
      renderDashboard();
      // "Alice Admin" is inside a <span> — getByText finds it as a text node
      await waitFor(() =>
        expect(screen.getByText("Alice Admin")).toBeInTheDocument()
      );
    });
  });

  describe("Loading state", () => {
    it("shows 'Loading stats...' while API is pending", () => {
      localStorage.setItem("user", JSON.stringify({ name: "Alice", role: "BrokerageAdmin" }));
      api.get.mockReturnValue(new Promise(() => {}));
      renderDashboard();
      expect(screen.getByText("Loading stats...")).toBeInTheDocument();
    });
  });

  describe("Stat cards", () => {
    beforeEach(() => {
      localStorage.setItem("user", JSON.stringify({ name: "Alice", role: "BrokerageAdmin" }));
      api.get
        .mockResolvedValueOnce({ data: PROPERTIES })
        .mockResolvedValueOnce({ data: BROKERS });
    });

    it("renders all 5 stat card labels", async () => {
      renderDashboard();
      await waitFor(() => {
        expect(screen.getByText("Total Deals")).toBeInTheDocument();
        expect(screen.getByText("Pending Review")).toBeInTheDocument();
        expect(screen.getByText("Accepted")).toBeInTheDocument();
        expect(screen.getByText("Rejected")).toBeInTheDocument();
        expect(screen.getByText("Brokers")).toBeInTheDocument();
      });
    });

    it("shows correct total count (5)", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Total Deals"));
      const cards = document.querySelectorAll(".admin-stat-card");
      expect(cards[0]).toHaveTextContent("5");
    });

    it("shows correct pending count (3)", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Pending Review"));
      const cards = document.querySelectorAll(".admin-stat-card");
      expect(cards[1]).toHaveTextContent("3");
    });

    it("shows correct accepted count (1)", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Accepted"));
      const cards = document.querySelectorAll(".admin-stat-card");
      expect(cards[2]).toHaveTextContent("1");
    });

    it("shows correct rejected count (1)", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Rejected"));
      const cards = document.querySelectorAll(".admin-stat-card");
      expect(cards[3]).toHaveTextContent("1");
    });

    it("shows correct brokers count (2)", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Brokers"));
      const cards = document.querySelectorAll(".admin-stat-card");
      expect(cards[4]).toHaveTextContent("2");
    });
  });

  describe("Quick-action buttons", () => {
    beforeEach(() => {
      localStorage.setItem("user", JSON.stringify({ name: "Alice", role: "BrokerageAdmin" }));
      api.get
        .mockResolvedValueOnce({ data: [] })
        .mockResolvedValueOnce({ data: [] });
    });

    it("navigates to /brokerage-properties on 'Review Pending Deals'", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Review Pending Deals"));
      fireEvent.click(screen.getByText("Review Pending Deals"));
      expect(screen.getByText("Properties Page")).toBeInTheDocument();
    });

    it("navigates to /register/broker on 'Add New Broker'", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Add New Broker"));
      fireEvent.click(screen.getByText("Add New Broker"));
      expect(screen.getByText("Add Broker Page")).toBeInTheDocument();
    });

    it("navigates to /chat on 'Open Chat'", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Open Chat"));
      fireEvent.click(screen.getByText("Open Chat"));
      expect(screen.getByText("Chat Page")).toBeInTheDocument();
    });
  });

  describe("Error handling", () => {
    it("does not crash when both API calls fail", async () => {
      localStorage.setItem("user", JSON.stringify({ name: "Alice", role: "BrokerageAdmin" }));
      api.get.mockRejectedValue(new Error("Network error"));
      renderDashboard();
      await waitFor(() =>
        expect(screen.queryByText("Loading stats...")).not.toBeInTheDocument()
      );
    });
  });
});
