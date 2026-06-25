import "@testing-library/jest-dom";
import { vi } from "vitest";

// ── localStorage / sessionStorage mock ─────────────────────────────────────
const storageMock = (() => {
  let store = {};
  return {
    getItem:    (key)        => store[key] ?? null,
    setItem:    (key, value) => { store[key] = String(value); },
    removeItem: (key)        => { delete store[key]; },
    clear:      ()           => { store = {}; },
  };
})();

Object.defineProperty(window, "localStorage",  { value: storageMock });
Object.defineProperty(window, "sessionStorage", { value: storageMock });

// ── window.location mock ─────────────────────────────────────────────────────
// Must include href, origin, pathname — axios uses isURLSameOrigin which
// checks window.location.href and needs a valid URL with an origin.
delete window.location;
window.location = {
  href:     "http://localhost:5173/",
  origin:   "http://localhost:5173",
  pathname: "/",
  search:   "",
  hash:     "",
  assign:   vi.fn(),
  replace:  vi.fn(),
};

// ── IntersectionObserver stub ────────────────────────────────────────────────
global.IntersectionObserver = vi.fn(() => ({
  observe:    vi.fn(),
  unobserve:  vi.fn(),
  disconnect: vi.fn(),
}));

// ── CSS import stub ──────────────────────────────────────────────────────────
vi.mock("*.css", () => ({}));

// ── Clean up between tests ───────────────────────────────────────────────────
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  // Reset pathname after each test
  window.location.pathname = "/";
  window.location.search   = "";
  window.location.href     = "http://localhost:5173/";
});
