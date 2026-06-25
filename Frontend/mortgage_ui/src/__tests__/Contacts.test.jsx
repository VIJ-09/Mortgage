/**
 * Contacts.test.jsx
 * Tests for src/pages/Contacts.jsx
 *
 * Key fixes from reading the actual component:
 * - "Add Contact" and "Initiate a Deal" appear in BOTH header and empty state
 *   → use getAllByText or query via specific class selectors
 * - Panel close button is .ct-panel-close with text ✕ — but search clear
 *   button also has ✕. Use querySelector for the panel close.
 * - Delete button only shows for standaloneId contacts with no deals
 * - Modal close buttons also have ✕
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../Services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  isTokenExpired: vi.fn(() => false),
}));

vi.mock("../hooks/useRefetchOnFocus", () => ({
  useRefetchOnFocus: vi.fn(),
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

vi.mock("../pages/Contacts.css", () => ({}));

import api from "../Services/api";
import Contacts from "../pages/Contacts";

// ── Standalone contact (no linked deal, has standaloneId) ────────────────────
const STANDALONE = {
  id: "c1", firstName: "John", lastName: "Smith",
  contactNumber: "4165550100", address: "123 Maple St", district: "Downtown",
  propertyId: null, dealStatus: null, brokerName: null,
};

// ── Contact linked to a deal ──────────────────────────────────────────────────
const DEAL_CONTACT = {
  id: "c2", firstName: "Jane", lastName: "Doe",
  contactNumber: "4165550200", address: "456 Oak Ave", district: "Uptown",
  propertyId: "p1", dealStatus: "Accepted", brokerName: "Bob Broker",
};

const renderContacts = (role = "Broker") => {
  localStorage.setItem("user", JSON.stringify({ role, fullName: "Bob" }));
  return render(
    <MemoryRouter initialEntries={["/contacts"]}>
      <Routes>
        <Route path="/contacts"       element={<Contacts />} />
        <Route path="/initiate-deal"  element={<div>Initiate Deal</div>} />
        <Route path="/deal/:id"       element={<div>Deal Detail</div>} />
        <Route path="/admin-deal/:id" element={<div>Admin Deal Detail</div>} />
      </Routes>
    </MemoryRouter>
  );
};

describe("Contacts page", () => {
  describe("Loading state", () => {
    it("shows loading text while API is pending", () => {
      api.get.mockReturnValue(new Promise(() => {}));
      renderContacts();
      expect(screen.getByText(/loading contacts/i)).toBeInTheDocument();
    });
  });

  describe("Error state", () => {
    it("shows error message when API fails", async () => {
      api.get.mockRejectedValue(new Error("Network error"));
      renderContacts();
      await waitFor(() =>
        expect(screen.getByText(/failed to load contacts/i)).toBeInTheDocument()
      );
    });
  });

  describe("Empty state", () => {
    it("shows 'No contacts yet' when no data returned", async () => {
      api.get.mockResolvedValue({ data: [] });
      renderContacts();
      await waitFor(() =>
        expect(screen.getByText(/no contacts yet/i)).toBeInTheDocument()
      );
    });

    it("shows 'Initiate a Deal' button for Broker in empty state", async () => {
      api.get.mockResolvedValue({ data: [] });
      renderContacts("Broker");
      await waitFor(() => {
        // This button is inside .ct-empty-actions
        const emptyActions = document.querySelector(".ct-empty-actions");
        expect(emptyActions).toHaveTextContent(/initiate a deal/i);
      });
    });
  });

  describe("Contact cards", () => {
    beforeEach(() => {
      api.get.mockResolvedValue({ data: [STANDALONE, DEAL_CONTACT] });
    });

    it("renders a card for each unique person", async () => {
      renderContacts();
      await waitFor(() => {
        expect(screen.getByText("John Smith")).toBeInTheDocument();
        expect(screen.getByText("Jane Doe")).toBeInTheDocument();
      });
    });

    it("shows 'Manual' badge for a standalone contact", async () => {
      renderContacts();
      await waitFor(() => expect(screen.getByText("Manual")).toBeInTheDocument());
    });

    it("shows deal count badge for a contact with linked deals", async () => {
      renderContacts();
      await waitFor(() => expect(screen.getByText("1 deal")).toBeInTheDocument());
    });

    it("displays contact number", async () => {
      renderContacts();
      await waitFor(() =>
        expect(screen.getByText("4165550100")).toBeInTheDocument()
      );
    });
  });

  describe("Search", () => {
    beforeEach(() => {
      api.get.mockResolvedValue({ data: [STANDALONE, DEAL_CONTACT] });
    });

    it("filters by first name", async () => {
      renderContacts();
      await waitFor(() => screen.getByText("John Smith"));
      await userEvent.type(
        screen.getByPlaceholderText(/search name/i),
        "john"
      );
      expect(screen.getByText("John Smith")).toBeInTheDocument();
      expect(screen.queryByText("Jane Doe")).not.toBeInTheDocument();
    });

    it("filters by district", async () => {
      renderContacts();
      await waitFor(() => screen.getByText("John Smith"));
      await userEvent.type(
        screen.getByPlaceholderText(/search name/i),
        "Uptown"
      );
      expect(screen.getByText("Jane Doe")).toBeInTheDocument();
      expect(screen.queryByText("John Smith")).not.toBeInTheDocument();
    });

    it("shows no-results message when nothing matches", async () => {
      renderContacts();
      await waitFor(() => screen.getByText("John Smith"));
      await userEvent.type(
        screen.getByPlaceholderText(/search name/i),
        "zzznomatch"
      );
      expect(screen.getByText(/no contacts match your search/i)).toBeInTheDocument();
    });

    it("clears search when ct-search-clear button is clicked", async () => {
      renderContacts();
      await waitFor(() => screen.getByText("John Smith"));
      const input = screen.getByPlaceholderText(/search name/i);
      await userEvent.type(input, "john");
      // The search clear button has class ct-search-clear
      fireEvent.click(document.querySelector(".ct-search-clear"));
      expect(input.value).toBe("");
      expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    });
  });

  describe("Detail panel", () => {
    it("opens panel on card click", async () => {
      api.get.mockResolvedValue({ data: [STANDALONE] });
      renderContacts();
      await waitFor(() => screen.getByText("John Smith"));
      fireEvent.click(screen.getByText("John Smith").closest(".ct-card"));
      expect(screen.getByText("👤 Contact Info")).toBeInTheDocument();
    });

    it("closes panel when the panel close button is clicked", async () => {
      api.get.mockResolvedValue({ data: [STANDALONE] });
      renderContacts();
      await waitFor(() => screen.getByText("John Smith"));
      fireEvent.click(screen.getByText("John Smith").closest(".ct-card"));
      fireEvent.click(document.querySelector(".ct-panel-close"));
      expect(screen.queryByText("👤 Contact Info")).not.toBeInTheDocument();
    });
  });

  describe("Add Contact modal", () => {
    beforeEach(() => {
      api.get.mockResolvedValue({ data: [] });
    });

    it("opens modal when header '+ Add Contact' button is clicked", async () => {
      renderContacts();
      await waitFor(() => screen.getByText(/no contacts yet/i));
      // Use the header button specifically (.ct-btn-add)
      fireEvent.click(document.querySelector(".ct-btn-add"));
      expect(screen.getByText("Add New Contact")).toBeInTheDocument();
    });

    it("closes modal when Cancel is clicked", async () => {
      renderContacts();
      await waitFor(() => screen.getByText(/no contacts yet/i));
      fireEvent.click(document.querySelector(".ct-btn-add"));
      // Cancel is inside .ct-modal
      const modal = document.querySelector(".ct-modal");
      fireEvent.click(within(modal).getByText("Cancel"));
      expect(screen.queryByText("Add New Contact")).not.toBeInTheDocument();
    });

    it("calls POST /contacts on form submit", async () => {
      api.post.mockResolvedValue({ data: {} });
      api.get
        .mockResolvedValueOnce({ data: [] })
        .mockResolvedValueOnce({ data: [] });

      renderContacts();
      await waitFor(() => screen.getByText(/no contacts yet/i));
      fireEvent.click(document.querySelector(".ct-btn-add"));

      const modal = document.querySelector(".ct-modal");
      await userEvent.type(within(modal).getByPlaceholderText("John"),  "Alice");
      await userEvent.type(within(modal).getByPlaceholderText("Smith"), "Wonder");
      fireEvent.click(within(modal).getByText("Add Contact"));

      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
          "/contacts",
          expect.objectContaining({ firstName: "Alice", lastName: "Wonder" })
        )
      );
    });

    it("shows error toast when add contact fails", async () => {
      api.post.mockRejectedValue(new Error("Server error"));
      renderContacts();
      await waitFor(() => screen.getByText(/no contacts yet/i));
      fireEvent.click(document.querySelector(".ct-btn-add"));

      const modal = document.querySelector(".ct-modal");
      await userEvent.type(within(modal).getByPlaceholderText("John"),  "Alice");
      await userEvent.type(within(modal).getByPlaceholderText("Smith"), "Wonder");
      fireEvent.click(within(modal).getByText("Add Contact"));

      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent(/failed to add contact/i)
      );
    });
  });

  describe("Delete modal", () => {
    // STANDALONE has no propertyId → standaloneId = "c1", deals = []
    // → the Delete button will be shown in the panel

    it("shows delete modal when Delete is clicked in the panel", async () => {
      api.get.mockResolvedValue({ data: [STANDALONE] });
      renderContacts();
      await waitFor(() => screen.getByText("John Smith"));
      fireEvent.click(screen.getByText("John Smith").closest(".ct-card"));
      // Delete button has class ct-btn-delete-panel
      fireEvent.click(document.querySelector(".ct-btn-delete-panel"));
      expect(screen.getByText("Delete Contact?")).toBeInTheDocument();
    });

    it("closes delete modal when Cancel is clicked", async () => {
      api.get.mockResolvedValue({ data: [STANDALONE] });
      renderContacts();
      await waitFor(() => screen.getByText("John Smith"));
      fireEvent.click(screen.getByText("John Smith").closest(".ct-card"));
      fireEvent.click(document.querySelector(".ct-btn-delete-panel"));
      // Cancel inside the delete modal
      fireEvent.click(screen.getByText("Cancel"));
      expect(screen.queryByText("Delete Contact?")).not.toBeInTheDocument();
    });

    it("calls DELETE /contacts/:id on confirm", async () => {
      api.delete.mockResolvedValue({});
      api.get
        .mockResolvedValueOnce({ data: [STANDALONE] })
        .mockResolvedValueOnce({ data: [] });

      renderContacts();
      await waitFor(() => screen.getByText("John Smith"));
      fireEvent.click(screen.getByText("John Smith").closest(".ct-card"));
      fireEvent.click(document.querySelector(".ct-btn-delete-panel"));
      fireEvent.click(screen.getByText("Yes, Delete"));

      await waitFor(() =>
        expect(api.delete).toHaveBeenCalledWith("/contacts/c1")
      );
    });
  });

  describe("Role-based endpoint", () => {
    it("calls /contacts for Broker role", async () => {
      api.get.mockResolvedValue({ data: [] });
      renderContacts("Broker");
      await waitFor(() => expect(api.get).toHaveBeenCalledWith("/contacts"));
    });

    it("calls /contacts/brokerage for BrokerageAdmin role", async () => {
      api.get.mockResolvedValue({ data: [] });
      renderContacts("BrokerageAdmin");
      await waitFor(() =>
        expect(api.get).toHaveBeenCalledWith("/contacts/brokerage")
      );
    });
  });
});
