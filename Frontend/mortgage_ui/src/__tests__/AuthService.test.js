/**
 * AuthService.test.js
 * Tests for src/Services/AuthService.js
 *
 * Kept separate from api.test.js to avoid vi.mock conflicts.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("../Services/api", () => ({
  default: {
    get:    vi.fn(),
    post:   vi.fn(),
    put:    vi.fn(),
    delete: vi.fn(),
  },
  isTokenExpired: vi.fn(() => false),
  forceLogout:    vi.fn(),
}));

import api from "../Services/api";
import * as AuthService from "../Services/AuthService";

describe("AuthService", () => {
  describe("login", () => {
    it("POSTs to /auth/login with provided credentials", async () => {
      api.post.mockResolvedValue({ data: { token: "t", user: {} } });
      await AuthService.login({ username: "a@a.com", password: "pass" });
      expect(api.post).toHaveBeenCalledWith(
        "/auth/login",
        { username: "a@a.com", password: "pass" }
      );
    });

    it("returns the response data", async () => {
      const mockData = { token: "jwt-abc", user: { role: "Broker" } };
      api.post.mockResolvedValue({ data: mockData });
      const result = await AuthService.login({ username: "x", password: "y" });
      expect(result).toEqual(mockData);
    });
  });

  describe("registerBroker", () => {
    it("POSTs to /auth/register/broker", async () => {
      api.post.mockResolvedValue({ data: "Verification email sent." });
      await AuthService.registerBroker({ BAdmin: 1, Email: "bob@gmail.com" });
      expect(api.post).toHaveBeenCalledWith(
        "/auth/register/broker",
        expect.objectContaining({ Email: "bob@gmail.com" })
      );
    });

    it("returns the response data", async () => {
      api.post.mockResolvedValue({ data: "Verification email sent." });
      const result = await AuthService.registerBroker({ BAdmin: 1 });
      expect(result).toBe("Verification email sent.");
    });
  });
});
