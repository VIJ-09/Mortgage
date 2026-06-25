/**
 * ProtectedRoute.test.jsx
 * Tests for src/protection/ProtectedRoute.jsx
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../Services/api", () => ({
  isTokenExpired: vi.fn(),
  default: {},
}));

import { isTokenExpired } from "../Services/api";
import ProtectedRoute from "../protection/ProtectedRoute";

const makeToken = (exp) => {
  const payload = btoa(JSON.stringify({ exp }));
  return `header.${payload}.signature`;
};

const VALID_TOKEN   = makeToken(Math.floor(Date.now() / 1000) + 3600);
const EXPIRED_TOKEN = makeToken(Math.floor(Date.now() / 1000) - 100);

const BROKER_USER = JSON.stringify({ role: "Broker", fullName: "Bob" });
const ADMIN_USER  = JSON.stringify({ role: "BrokerageAdmin", name: "Alice" });

const renderRoute = (role) =>
  render(
    <MemoryRouter initialEntries={["/protected"]}>
      <Routes>
        <Route path="/"             element={<div>Login Page</div>} />
        <Route path="/unauthorized" element={<div>Unauthorized Page</div>} />
        <Route
          path="/protected"
          element={
            <ProtectedRoute role={role}>
              <div>Protected Content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );

describe("ProtectedRoute", () => {
  describe("No token", () => {
    it("redirects to / when accessToken is missing", () => {
      isTokenExpired.mockReturnValue(true);
      renderRoute("Broker");
      expect(screen.getByText("Login Page")).toBeInTheDocument();
    });

    it("redirects to / when user JSON is missing", () => {
      localStorage.setItem("accessToken", VALID_TOKEN);
      isTokenExpired.mockReturnValue(false);
      renderRoute("Broker");
      expect(screen.getByText("Login Page")).toBeInTheDocument();
    });
  });

  describe("Expired token", () => {
    it("redirects to / for an expired token", () => {
      localStorage.setItem("accessToken", EXPIRED_TOKEN);
      localStorage.setItem("user", BROKER_USER);
      isTokenExpired.mockReturnValue(true);
      renderRoute("Broker");
      expect(screen.getByText("Login Page")).toBeInTheDocument();
    });

    it("clears accessToken from localStorage", () => {
      localStorage.setItem("accessToken", EXPIRED_TOKEN);
      localStorage.setItem("user", BROKER_USER);
      isTokenExpired.mockReturnValue(true);
      renderRoute("Broker");
      expect(localStorage.getItem("accessToken")).toBeNull();
    });

    it("clears user from localStorage", () => {
      localStorage.setItem("accessToken", EXPIRED_TOKEN);
      localStorage.setItem("user", BROKER_USER);
      isTokenExpired.mockReturnValue(true);
      renderRoute("Broker");
      expect(localStorage.getItem("user")).toBeNull();
    });

    it("sets session_expired in sessionStorage", () => {
      localStorage.setItem("accessToken", EXPIRED_TOKEN);
      localStorage.setItem("user", BROKER_USER);
      isTokenExpired.mockReturnValue(true);
      renderRoute("Broker");
      expect(sessionStorage.getItem("logout_reason")).toBe("session_expired");
    });
  });

  describe("Wrong role", () => {
    it("redirects Broker trying to access BrokerageAdmin route", () => {
      localStorage.setItem("accessToken", VALID_TOKEN);
      localStorage.setItem("user", BROKER_USER);
      isTokenExpired.mockReturnValue(false);
      renderRoute("BrokerageAdmin");
      expect(screen.getByText("Unauthorized Page")).toBeInTheDocument();
    });

    it("redirects BrokerageAdmin trying to access Broker route", () => {
      localStorage.setItem("accessToken", VALID_TOKEN);
      localStorage.setItem("user", ADMIN_USER);
      isTokenExpired.mockReturnValue(false);
      renderRoute("Broker");
      expect(screen.getByText("Unauthorized Page")).toBeInTheDocument();
    });
  });

  describe("Valid token, correct role", () => {
    it("renders children for a Broker on Broker route", () => {
      localStorage.setItem("accessToken", VALID_TOKEN);
      localStorage.setItem("user", BROKER_USER);
      isTokenExpired.mockReturnValue(false);
      renderRoute("Broker");
      expect(screen.getByText("Protected Content")).toBeInTheDocument();
    });

    it("renders children for a BrokerageAdmin on admin route", () => {
      localStorage.setItem("accessToken", VALID_TOKEN);
      localStorage.setItem("user", ADMIN_USER);
      isTokenExpired.mockReturnValue(false);
      renderRoute("BrokerageAdmin");
      expect(screen.getByText("Protected Content")).toBeInTheDocument();
    });

    it("renders children when no role restriction is given", () => {
      localStorage.setItem("accessToken", VALID_TOKEN);
      localStorage.setItem("user", BROKER_USER);
      isTokenExpired.mockReturnValue(false);
      renderRoute(undefined);
      expect(screen.getByText("Protected Content")).toBeInTheDocument();
    });
  });
});
