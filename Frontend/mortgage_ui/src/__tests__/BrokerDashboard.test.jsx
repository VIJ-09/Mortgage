/**
 * BrokerDashboard.test.jsx
 * Tests for src/pages/BrokerDashboard.jsx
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

vi.mock("../pages/BrokerDashboard.css", () => ({}));

import api from "../Services/api";
import BrokerDashboard from "../pages/BrokerDashboard";

const PROPS = [
  { id: "1", deal: "Pending"  },
  { id: "2", deal: "Pending"  },
  { id: "3", deal: "Accepted" },
  { id: "4", deal: "Rejected" },
  { id: "5", deal: "Accepted" },
];

const renderDashboard = () =>
  render(
    <MemoryRouter initialEntries={["/broker-dashboard"]}>
      <Routes>
        <Route path="/broker-dashboard" element={<BrokerDashboard />} />
        <Route path="/broker-deals"     element={<div data-testid="broker-deals">Broker Deals</div>} />
      </Routes>
    </MemoryRouter>
  );

describe("BrokerDashboard", () => {
  describe("Welcome message", () => {
    it("displays the broker fullName from localStorage", async () => {
      localStorage.setItem("user", JSON.stringify({ fullName: "Bob Broker", role: "Broker" }));
      api.get.mockResolvedValue({ data: [] });
      renderDashboard();
      await waitFor(() => expect(screen.getByText("Bob Broker")).toBeInTheDocument());
    });

    it("falls back to name field when fullName absent", async () => {
      localStorage.setItem("user", JSON.stringify({ name: "Alice", role: "BrokerageAdmin" }));
      api.get.mockResolvedValue({ data: [] });
      renderDashboard();
      await waitFor(() => expect(screen.getByText("Alice")).toBeInTheDocument());
    });
  });

  describe("Loading state", () => {
    it("shows 'Loading stats...' while API is pending", () => {
      localStorage.setItem("user", JSON.stringify({ fullName: "Bob", role: "Broker" }));
      api.get.mockReturnValue(new Promise(() => {}));
      renderDashboard();
      expect(screen.getByText("Loading stats...")).toBeInTheDocument();
    });

    it("hides 'Loading stats...' after data arrives", async () => {
      localStorage.setItem("user", JSON.stringify({ fullName: "Bob", role: "Broker" }));
      api.get.mockResolvedValue({ data: PROPS });
      renderDashboard();
      await waitFor(() =>
        expect(screen.queryByText("Loading stats...")).not.toBeInTheDocument()
      );
    });
  });

  describe("Stat cards", () => {
    beforeEach(() => {
      localStorage.setItem("user", JSON.stringify({ fullName: "Bob", role: "Broker" }));
      api.get.mockResolvedValue({ data: PROPS });
    });

    it("renders all four stat card labels", async () => {
      renderDashboard();
      await waitFor(() => {
        expect(screen.getByText("Total Deals")).toBeInTheDocument();
        expect(screen.getByText("Pending")).toBeInTheDocument();
        expect(screen.getByText("Accepted")).toBeInTheDocument();
        expect(screen.getByText("Rejected")).toBeInTheDocument();
      });
    });

    it("shows correct total count (5)", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Total Deals"));
      // The stat-value div precedes the stat-label div within each card
      // Find all stat-value elements and match by position
      const cards = document.querySelectorAll(".stat-card");
      expect(cards[0]).toHaveTextContent("5"); // Total Deals card
    });

    it("shows correct pending count (2)", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Pending"));
      const cards = document.querySelectorAll(".stat-card");
      expect(cards[1]).toHaveTextContent("2"); // Pending card
    });

    it("shows correct accepted count (2)", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Accepted"));
      const cards = document.querySelectorAll(".stat-card");
      expect(cards[2]).toHaveTextContent("2"); // Accepted card
    });

    it("shows correct rejected count (1)", async () => {
      renderDashboard();
      await waitFor(() => screen.getByText("Rejected"));
      const cards = document.querySelectorAll(".stat-card");
      expect(cards[3]).toHaveTextContent("1"); // Rejected card
    });

    it("shows all zeros when no properties returned", async () => {
      api.get.mockResolvedValue({ data: [] });
      renderDashboard();
      await waitFor(() => screen.getByText("Total Deals"));
      const zeros = screen.getAllByText("0");
      expect(zeros.length).toBeGreaterThanOrEqual(4);
    });
  });

  describe("API behaviour", () => {
    it("calls GET /auth/properties/broker on mount", async () => {
      localStorage.setItem("user", JSON.stringify({ fullName: "Bob", role: "Broker" }));
      api.get.mockResolvedValue({ data: [] });
      renderDashboard();
      await waitFor(() =>
        expect(api.get).toHaveBeenCalledWith("/auth/properties/broker")
      );
    });

    it("does not crash when API call fails", async () => {
      localStorage.setItem("user", JSON.stringify({ fullName: "Bob", role: "Broker" }));
      api.get.mockRejectedValue(new Error("Network error"));
      renderDashboard();
      await waitFor(() =>
        expect(screen.queryByText("Loading stats...")).not.toBeInTheDocument()
      );
    });
  });

  describe("Navigation", () => {
    it("navigates to /broker-deals when a stat card is clicked", async () => {
      localStorage.setItem("user", JSON.stringify({ fullName: "Bob", role: "Broker" }));
      api.get.mockResolvedValue({ data: PROPS });
      renderDashboard();
      await waitFor(() => screen.getByText("Total Deals"));
      fireEvent.click(screen.getByText("Total Deals").closest(".stat-card"));
      expect(screen.getByTestId("broker-deals")).toBeInTheDocument();
    });
  });
});
