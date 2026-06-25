/**
 * AddBroker.test.jsx
 * Tests for src/pages/AddBroker.jsx
 *
 * Covers:
 *  - Form renders (name, email, password, submit button)
 *  - Successful submit calls registerBroker with correct payload
 *  - JWT is decoded to extract adminId for the BAdmin field
 *  - Navigates to /brokerage-dashboard on success
 *  - Shows alert on failure
 *  - Form fields are required (HTML5 validation)
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// ── Mock AuthService ──────────────────────────────────────────────────────────
vi.mock("../Services/AuthService", () => ({
  registerBroker: vi.fn(),
}));

// ── Mock jwt-decode — return adminId = 5 ─────────────────────────────────────
vi.mock("jwt-decode", () => ({
  jwtDecode: vi.fn(() => ({
    "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier": "5",
  })),
}));

vi.mock("../pages/addBroker.css", () => ({}));

import { registerBroker } from "../Services/AuthService";
import AddBroker from "../pages/AddBroker";

const renderPage = () => {
  // Store a fake token so jwtDecode has something to decode
  localStorage.setItem("accessToken", "fake.jwt.token");
  return render(
    <MemoryRouter initialEntries={["/register/broker"]}>
      <Routes>
        <Route path="/register/broker"     element={<AddBroker />} />
        <Route path="/brokerage-dashboard" element={<div>Brokerage Dashboard</div>} />
      </Routes>
    </MemoryRouter>
  );
};

const fillForm = async (name = "Bob Broker", email = "bob@gmail.com", password = "Pass123!") => {
  await userEvent.type(screen.getByPlaceholderText("Broker Name"),     name);
  await userEvent.type(screen.getByPlaceholderText("Broker Email"),    email);
  await userEvent.type(screen.getByPlaceholderText("Password"),        password);
};

describe("AddBroker", () => {
  describe("Rendering", () => {
    it("renders the heading", () => {
      renderPage();
      expect(screen.getByText("Add New Broker")).toBeInTheDocument();
    });

    it("renders Name input", () => {
      renderPage();
      expect(screen.getByPlaceholderText("Broker Name")).toBeInTheDocument();
    });

    it("renders Email input", () => {
      renderPage();
      expect(screen.getByPlaceholderText("Broker Email")).toBeInTheDocument();
    });

    it("renders Password input of type password", () => {
      renderPage();
      const pwd = screen.getByPlaceholderText("Password");
      expect(pwd).toBeInTheDocument();
      expect(pwd).toHaveAttribute("type", "password");
    });

    it("renders Add Broker submit button", () => {
      renderPage();
      expect(screen.getByRole("button", { name: /add broker/i })).toBeInTheDocument();
    });
  });

  describe("Successful submission", () => {
    beforeEach(() => {
      registerBroker.mockResolvedValue({ data: "success" });
    });

    it("calls registerBroker with correct payload including BAdmin from JWT", async () => {
      renderPage();
      await fillForm();
      fireEvent.click(screen.getByRole("button", { name: /add broker/i }));

      await waitFor(() =>
        expect(registerBroker).toHaveBeenCalledWith({
          BAdmin:   5,          // decoded from mock JWT
          Name:     "Bob Broker",
          Email:    "bob@gmail.com",
          Password: "Pass123!",
        })
      );
    });

    it("navigates to /brokerage-dashboard after successful submission", async () => {
      renderPage();
      await fillForm();
      fireEvent.click(screen.getByRole("button", { name: /add broker/i }));

      await waitFor(() =>
        expect(screen.getByText("Brokerage Dashboard")).toBeInTheDocument()
      );
    });

    it("shows success alert after successful submission", async () => {
      const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
      renderPage();
      await fillForm();
      fireEvent.click(screen.getByRole("button", { name: /add broker/i }));

      await waitFor(() =>
        expect(alertSpy).toHaveBeenCalledWith("Broker added successfully!")
      );
      alertSpy.mockRestore();
    });
  });

  describe("Failed submission", () => {
    it("shows failure alert when registerBroker throws", async () => {
      registerBroker.mockRejectedValue({ response: { status: 400, data: "Email already exists" } });
      const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});

      renderPage();
      await fillForm("Bad Broker", "existing@gmail.com", "Pass123!");
      fireEvent.click(screen.getByRole("button", { name: /add broker/i }));

      await waitFor(() =>
        expect(alertSpy).toHaveBeenCalledWith("Failed to add broker")
      );
      alertSpy.mockRestore();
    });

    it("does NOT navigate on failure", async () => {
      registerBroker.mockRejectedValue(new Error("Server error"));
      vi.spyOn(window, "alert").mockImplementation(() => {});

      renderPage();
      await fillForm();
      fireEvent.click(screen.getByRole("button", { name: /add broker/i }));

      await waitFor(() => screen.getByText("Add New Broker"));
      expect(screen.queryByText("Brokerage Dashboard")).not.toBeInTheDocument();
    });
  });

  describe("Form field attributes", () => {
    it("Name field is required", () => {
      renderPage();
      expect(screen.getByPlaceholderText("Broker Name")).toHaveAttribute("required");
    });

    it("Email field is required and of type email", () => {
      renderPage();
      const email = screen.getByPlaceholderText("Broker Email");
      expect(email).toHaveAttribute("required");
      expect(email).toHaveAttribute("type", "email");
    });

    it("Password field is required", () => {
      renderPage();
      expect(screen.getByPlaceholderText("Password")).toHaveAttribute("required");
    });
  });
});
