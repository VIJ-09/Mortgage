/**
 * DealDetail.test.jsx
 * Tests for src/pages/DealDetail.jsx
 *
 * Covers:
 *  - Loading state while fetching documents
 *  - Empty state when no documents exist
 *  - Document list renders with name, file icon, size
 *  - Delete a document → DELETE call → doc removed from list
 *  - Checkbox selection and select-all toggle
 *  - Merge actions shown only when 2+ docs selected
 *  - Merge & Save calls POST /documents/merge-confirm/:id
 *  - Upload calls POST /documents/:id with FormData
 *  - Back button navigates to /broker-deals
 *  - Error toast on failed load
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../Services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  isTokenExpired: vi.fn(() => false),
}));
vi.mock("../pages/DealDetail.css",        () => ({}));
vi.mock("../pages/DealDocuments.css",     () => ({}));
vi.mock("../pages/DealDocumentsExtra.css",() => ({}));
vi.mock("../pages/DealMerge.css",         () => ({}));
vi.mock("../components/ToastContainer", () => ({
  default: ({ toasts }) => (
    <div data-testid="toast-container">
      {toasts.map(t => <div key={t.id} data-testid="toast">{t.message}</div>)}
    </div>
  ),
}));

import api from "../Services/api";
import DealDetail from "../pages/DealDetail";

// ── Sample documents ──────────────────────────────────────────────────────────
const makeDoc = (overrides = {}) => ({
  id:           1,
  originalName: "report.pdf",
  fileSize:     102400,
  uploadedAt:   new Date().toISOString(),
  ...overrides,
});

const DOC1 = makeDoc({ id: 1, originalName: "report.pdf",    fileSize: 102400 });
const DOC2 = makeDoc({ id: 2, originalName: "contract.docx", fileSize: 51200  });

const renderPage = (dealId = "deal-abc") =>
  render(
    <MemoryRouter initialEntries={[`/deal/${dealId}`]}>
      <Routes>
        <Route path="/deal/:id"     element={<DealDetail />} />
        <Route path="/broker-deals" element={<div>Broker Deals</div>} />
      </Routes>
    </MemoryRouter>
  );

describe("DealDetail", () => {
  describe("Loading state", () => {
    it("shows 'Loading…' while documents are being fetched", () => {
      api.get.mockReturnValue(new Promise(() => {}));
      renderPage();
      expect(screen.getByText("Loading…")).toBeInTheDocument();
    });
  });

  describe("Error state", () => {
    it("shows error toast when document fetch fails", async () => {
      api.get.mockRejectedValue(new Error("Network error"));
      renderPage();
      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent("Failed to load documents.")
      );
    });
  });

  describe("Empty state", () => {
    it("shows 'No documents uploaded yet' when list is empty", async () => {
      api.get.mockResolvedValue({ data: [] });
      renderPage();
      await waitFor(() =>
        expect(screen.getByText("No documents uploaded yet")).toBeInTheDocument()
      );
    });
  });

  describe("Document list", () => {
    beforeEach(() => {
      api.get.mockResolvedValue({ data: [DOC1, DOC2] });
    });

    it("renders document names", async () => {
      renderPage();
      await waitFor(() => {
        expect(screen.getByText("report.pdf")).toBeInTheDocument();
        expect(screen.getByText("contract.docx")).toBeInTheDocument();
      });
    });

    it("renders document count badge", async () => {
      renderPage();
      await waitFor(() =>
        expect(screen.getByText("✓ 2 documents")).toBeInTheDocument()
      );
    });

    it("shows file icons for different types", async () => {
      renderPage();
      await waitFor(() => screen.getByText("report.pdf"));
      // PDF icon 📄 and DOCX icon 📝 should appear
      expect(screen.getByText("📄")).toBeInTheDocument();
      expect(screen.getByText("📝")).toBeInTheDocument();
    });

    it("shows formatted file sizes", async () => {
      renderPage();
      await waitFor(() => screen.getByText("100.0 KB"));
      expect(screen.getByText("50.0 KB")).toBeInTheDocument();
    });
  });

  describe("Delete document", () => {
    it("calls DELETE /documents/:dealId/:docId when delete button clicked", async () => {
      api.get.mockResolvedValue({ data: [DOC1] });
      api.delete.mockResolvedValue({});
      renderPage("deal-abc");

      await waitFor(() => screen.getByText("report.pdf"));
      fireEvent.click(screen.getByTitle("Delete"));

      await waitFor(() =>
        expect(api.delete).toHaveBeenCalledWith("/documents/deal-abc/1")
      );
    });

    it("removes the document from the list after deletion", async () => {
      api.get.mockResolvedValue({ data: [DOC1] });
      api.delete.mockResolvedValue({});
      renderPage();

      await waitFor(() => screen.getByText("report.pdf"));
      fireEvent.click(screen.getByTitle("Delete"));

      await waitFor(() =>
        expect(screen.queryByText("report.pdf")).not.toBeInTheDocument()
      );
    });

    it("shows success toast after deletion", async () => {
      api.get.mockResolvedValue({ data: [DOC1] });
      api.delete.mockResolvedValue({});
      renderPage();

      await waitFor(() => screen.getByText("report.pdf"));
      fireEvent.click(screen.getByTitle("Delete"));

      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent("File deleted.")
      );
    });

    it("shows error toast when deletion fails", async () => {
      api.get.mockResolvedValue({ data: [DOC1] });
      api.delete.mockRejectedValue(new Error("Server error"));
      renderPage();

      await waitFor(() => screen.getByText("report.pdf"));
      fireEvent.click(screen.getByTitle("Delete"));

      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent("Delete failed.")
      );
    });
  });

  describe("Checkbox selection", () => {
    beforeEach(() => {
      api.get.mockResolvedValue({ data: [DOC1, DOC2] });
    });

    it("selecting a checkbox adds the doc to selection", async () => {
      renderPage();
      await waitFor(() => screen.getByText("report.pdf"));

      const checkboxes = screen.getAllByRole("checkbox");
      // First checkbox is select-all, rest are individual
      fireEvent.click(checkboxes[1]);

      // Only 1 doc selected — merge actions should NOT appear (need 2+)
      expect(screen.queryByText("👁 Preview Merge")).not.toBeInTheDocument();
    });

    it("select-all checkbox selects all documents", async () => {
      renderPage();
      await waitFor(() => screen.getByText("report.pdf"));

      // Click the "Select all" checkbox (has label "Select all")
      fireEvent.click(screen.getByLabelText(/select all/i));

      // With 2 docs selected, merge actions should appear
      await waitFor(() =>
        expect(screen.getByText("👁 Preview Merge")).toBeInTheDocument()
      );
    });

    it("unchecking select-all clears all selections", async () => {
      renderPage();
      await waitFor(() => screen.getByText("report.pdf"));

      const selectAll = screen.getByLabelText(/select all/i);
      fireEvent.click(selectAll); // select all
      fireEvent.click(selectAll); // deselect all

      expect(screen.queryByText("👁 Preview Merge")).not.toBeInTheDocument();
    });
  });

  describe("Merge actions", () => {
    beforeEach(() => {
      api.get.mockResolvedValue({ data: [DOC1, DOC2] });
    });

    it("shows merge actions when 2+ documents are selected", async () => {
      renderPage();
      await waitFor(() => screen.getByText("report.pdf"));

      fireEvent.click(screen.getByLabelText(/select all/i));

      await waitFor(() => {
        expect(screen.getByText("👁 Preview Merge")).toBeInTheDocument();
        expect(screen.getByText("🧩 Merge & Save")).toBeInTheDocument();
        expect(screen.getByText("Clear selection")).toBeInTheDocument();
      });
    });

    it("hides merge actions when selection is cleared", async () => {
      renderPage();
      await waitFor(() => screen.getByText("report.pdf"));

      fireEvent.click(screen.getByLabelText(/select all/i));
      await waitFor(() => screen.getByText("Clear selection"));

      fireEvent.click(screen.getByText("Clear selection"));

      expect(screen.queryByText("👁 Preview Merge")).not.toBeInTheDocument();
    });

    it("calls POST /documents/merge-confirm/:id on Merge & Save", async () => {
      api.post.mockResolvedValue({ data: { originalName: "merged_report.pdf" } });
      renderPage("deal-abc");

      await waitFor(() => screen.getByText("report.pdf"));
      fireEvent.click(screen.getByLabelText(/select all/i));
      await waitFor(() => screen.getByText("🧩 Merge & Save"));

      fireEvent.click(screen.getByText("🧩 Merge & Save"));

      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
          "/documents/merge-confirm/deal-abc",
          expect.arrayContaining([1, 2]),
          expect.any(Object)
        )
      );
    });

    it("shows success toast after successful merge", async () => {
      api.post.mockResolvedValue({ data: { originalName: "merged_report.pdf" } });
      renderPage();

      await waitFor(() => screen.getByText("report.pdf"));
      fireEvent.click(screen.getByLabelText(/select all/i));
      await waitFor(() => screen.getByText("🧩 Merge & Save"));
      fireEvent.click(screen.getByText("🧩 Merge & Save"));

      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent(
          'Merged PDF saved as "merged_report.pdf".'
        )
      );
    });
  });

  describe("Navigation", () => {
    it("navigates to /broker-deals when Back button is clicked", async () => {
      api.get.mockResolvedValue({ data: [] });
      renderPage();

      await waitFor(() => screen.getByText("← Back to My Deals"));
      fireEvent.click(screen.getByText("← Back to My Deals"));

      expect(screen.getByText("Broker Deals")).toBeInTheDocument();
    });
  });

  describe("Upload", () => {
    it("calls POST /documents/:id with FormData when file is dropped", async () => {
      api.get.mockResolvedValue({ data: [] });
      api.post.mockResolvedValue({
        data: { uploaded: [{ originalName: "new.pdf" }], errors: [] },
      });
      renderPage("deal-abc");

      await waitFor(() => screen.getByText("No documents uploaded yet"));

      // Simulate dropping a file onto the dropzone
      const dropzone = document.querySelector(".dd-dropzone");
      const file = new File(["content"], "new.pdf", { type: "application/pdf" });

      fireEvent.drop(dropzone, {
        dataTransfer: { files: [file] },
      });

      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith(
          "/documents/deal-abc",
          expect.any(FormData),
          expect.any(Object)
        )
      );
    });

    it("shows success toast after upload", async () => {
      api.get.mockResolvedValue({ data: [] });
      api.post.mockResolvedValue({
        data: { uploaded: [{ originalName: "new.pdf", convertedFrom: null }], errors: [] },
      });
      renderPage();

      await waitFor(() => screen.getByText("No documents uploaded yet"));
      const dropzone = document.querySelector(".dd-dropzone");
      const file = new File(["content"], "new.pdf", { type: "application/pdf" });
      fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });

      await waitFor(() =>
        expect(screen.getByTestId("toast")).toHaveTextContent("1 file uploaded.")
      );
    });
  });
});
