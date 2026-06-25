/**
 * LoginBroker.test.jsx
 * Tests for src/pages/LoginBroker.jsx
 *
 * LoginBroker imports axios directly (not via api.js), so we mock
 * the axios module with a factory that provides post as a vi.fn().
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// ── Mock axios with a full factory so axios.post is a real vi.fn() ───────────
// This must come BEFORE importing anything that uses axios.
vi.mock("axios", () => {
  const mockPost = vi.fn();
  return {
    default: {
      post:     mockPost,
      get:      vi.fn(),
      put:      vi.fn(),
      delete:   vi.fn(),
      create:   vi.fn(() => ({
        interceptors: {
          request:  { use: vi.fn() },
          response: { use: vi.fn() },
        },
        post:   mockPost,
        get:    vi.fn(),
        put:    vi.fn(),
        delete: vi.fn(),
      })),
      interceptors: {
        request:  { use: vi.fn() },
        response: { use: vi.fn() },
      },
      Cancel:   class Cancel { constructor(msg) { this.message = msg; } },
      isCancel: vi.fn(() => false),
    },
  };
});

// ── Mock CSS ──────────────────────────────────────────────────────────────────
vi.mock("../pages/Login.css", () => ({}));

// ── Mock ToastContainer ───────────────────────────────────────────────────────
vi.mock("../components/ToastContainer", () => ({
  default: ({ toasts }) => (
    <div data-testid="toast-container">
      {toasts.map((t) => (
        <div key={t.id} data-testid="toast" data-type={t.type}>
          {t.message}
        </div>
      ))}
    </div>
  ),
}));

// ── Import AFTER mocks ────────────────────────────────────────────────────────
import axios from "axios";
import Login from "../pages/LoginBroker";

// ── Render helper ─────────────────────────────────────────────────────────────
const renderLogin = (search = "") =>
  render(
    <MemoryRouter initialEntries={[`/${search}`]}>
      <Routes>
        <Route path="/"                     element={<Login />} />
        <Route path="/brokerage-dashboard"  element={<div>BrokerageAdmin Dashboard</div>} />
        <Route path="/brokerage-properties" element={<div>Brokerage Properties</div>} />
        <Route path="/broker-dashboard"     element={<div>Broker Dashboard</div>} />
      </Routes>
    </MemoryRouter>
  );

// ── Fill and submit form helper ───────────────────────────────────────────────
const fillAndSubmit = async (username, password) => {
  await userEvent.type(screen.getByPlaceholderText("Email or Username"), username);
  await userEvent.type(screen.getByPlaceholderText("Password"), password);
  fireEvent.click(screen.getByRole("button", { name: /^login$/i }));
};

// ═════════════════════════════════════════════════════════════════════════════
describe("LoginBroker page", () => {

  describe("Initial render", () => {
    it("renders username input", () => {
      renderLogin();
      expect(screen.getByPlaceholderText("Email or Username")).toBeInTheDocument();
    });

    it("renders password input of type password", () => {
      renderLogin();
      expect(screen.getByPlaceholderText("Password")).toHaveAttribute("type", "password");
    });

    it("renders Login button", () => {
      renderLogin();
      expect(screen.getByRole("button", { name: /^login$/i })).toBeInTheDocument();
    });

    it("does not show any session banner by default", () => {
      renderLogin();
      expect(screen.queryByText(/session has expired/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/inactivity/i)).not.toBeInTheDocument();
    });
  });

  describe("Session banners", () => {
    it("shows session-expired message when logout_reason is 'session_expired'", () => {
      sessionStorage.setItem("logout_reason", "session_expired");
      renderLogin();
      expect(screen.getByText(/session has expired/i)).toBeInTheDocument();
    });

    it("shows inactivity message when logout_reason is 'inactivity'", () => {
      sessionStorage.setItem("logout_reason", "inactivity");
      renderLogin();
      expect(screen.getByText(/logged out after 1 hour of inactivity/i)).toBeInTheDocument();
    });

    it("clears logout_reason from sessionStorage after reading it", () => {
      sessionStorage.setItem("logout_reason", "session_expired");
      renderLogin();
      expect(sessionStorage.getItem("logout_reason")).toBeNull();
    });
  });

  describe("Successful login – BrokerageAdmin", () => {
    beforeEach(() => {
      axios.post.mockResolvedValue({
        data: {
          token: "fake-admin-jwt",
          user:  { userId: 1, name: "Alice", role: "BrokerageAdmin" },
        },
      });
    });

    it("stores the token in localStorage", async () => {
      renderLogin();
      await fillAndSubmit("alice@gmail.com", "Password1!");
      await waitFor(() =>
        expect(localStorage.getItem("accessToken")).toBe("fake-admin-jwt")
      );
    });

    it("stores user JSON in localStorage", async () => {
      renderLogin();
      await fillAndSubmit("alice@gmail.com", "Password1!");
      await waitFor(() => {
        const user = JSON.parse(localStorage.getItem("user"));
        expect(user.role).toBe("BrokerageAdmin");
      });
    });

    it("navigates to /brokerage-dashboard when no fromDeal param", async () => {
      renderLogin();
      await fillAndSubmit("alice@gmail.com", "Password1!");
      await waitFor(() =>
        expect(screen.getByText("BrokerageAdmin Dashboard")).toBeInTheDocument()
      );
    });

    it("navigates to /brokerage-properties when fromDeal=true", async () => {
      renderLogin("?fromDeal=true");
      await fillAndSubmit("alice@gmail.com", "Password1!");
      await waitFor(() =>
        expect(screen.getByText("Brokerage Properties")).toBeInTheDocument()
      );
    });
  });

  describe("Successful login – Broker", () => {
    it("navigates to /broker-dashboard", async () => {
      axios.post.mockResolvedValue({
        data: { token: "broker-jwt", user: { userId: 2, fullName: "Bob", role: "Broker" } },
      });
      renderLogin();
      await fillAndSubmit("bob@gmail.com", "Password1!");
      await waitFor(() =>
        expect(screen.getByText("Broker Dashboard")).toBeInTheDocument()
      );
    });
  });

  describe("Failed login", () => {
    it("shows a generic error toast on failure with no server message", async () => {
      axios.post.mockRejectedValue({ response: { data: null } });
      renderLogin();
      await fillAndSubmit("wrong@gmail.com", "badpass");
      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent(/invalid email or password/i)
      );
    });

    it("shows the server message when it is a short string", async () => {
      axios.post.mockRejectedValue({
        response: { data: "Please verify your email before logging in." },
      });
      renderLogin();
      await fillAndSubmit("unverified@gmail.com", "Pass1!");
      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent(/verify your email/i)
      );
    });

    it("shows generic error when server message is too long", async () => {
      axios.post.mockRejectedValue({ response: { data: "x".repeat(200) } });
      renderLogin();
      await fillAndSubmit("test@gmail.com", "Pass1!");
      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent(/invalid email or password/i)
      );
    });

    it("does NOT store a token on failed login", async () => {
      axios.post.mockRejectedValue({ response: { data: "bad creds" } });
      renderLogin();
      await fillAndSubmit("bad@gmail.com", "wrong");
      await waitFor(() => screen.getByTestId("toast"));
      expect(localStorage.getItem("accessToken")).toBeNull();
    });
  });

  describe("Loading state", () => {
    it("disables the button and shows 'Logging in…' while request is in-flight", async () => {
      let resolve;
      axios.post.mockReturnValue(new Promise((r) => { resolve = r; }));

      renderLogin();
      await fillAndSubmit("test@gmail.com", "Pass1!");

      const btn = screen.getByRole("button");
      expect(btn).toBeDisabled();
      expect(btn).toHaveTextContent(/logging in/i);

      resolve({ data: { token: "t", user: { role: "Broker" } } });
    });

    it("re-enables the button after a failed request", async () => {
      axios.post.mockRejectedValue({ response: { data: "bad" } });
      renderLogin();
      await fillAndSubmit("test@gmail.com", "Pass1!");
      await waitFor(() =>
        expect(screen.getByRole("button")).not.toBeDisabled()
      );
    });
  });
});
