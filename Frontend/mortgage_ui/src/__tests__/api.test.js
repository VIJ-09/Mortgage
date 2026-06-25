import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("axios", () => ({
  default: {
    create: vi.fn(() => ({
      interceptors: {
        request:  { use: vi.fn() },
        response: { use: vi.fn() },
      },
    })),
    Cancel:   class Cancel { constructor(msg) { this.message = msg; } },
    isCancel: vi.fn(() => false),
  },
}));

vi.mock("jwt-decode", () => ({
  jwtDecode: vi.fn(),
}));

import { jwtDecode } from "jwt-decode";
import { isTokenExpired, forceLogout } from "../Services/api";

const buildJwt = (exp) => {
  const header  = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify({ sub: "1", exp }));
  return `${header}.${payload}.fakesig`;
};

const FUTURE_EXP = Math.floor(Date.now() / 1000) + 3600;
const PAST_EXP   = Math.floor(Date.now() / 1000) - 100;

describe("isTokenExpired", () => {
  it("returns true for null token", () => {
    expect(isTokenExpired(null)).toBe(true);
  });

  it("returns true for undefined token", () => {
    expect(isTokenExpired(undefined)).toBe(true);
  });

  it("returns true for empty string", () => {
    expect(isTokenExpired("")).toBe(true);
  });

  it("returns true for a malformed token (jwtDecode throws)", () => {
    jwtDecode.mockImplementation(() => { throw new Error("Invalid token"); });
    expect(isTokenExpired("bad.token.here")).toBe(true);
  });

  it("returns true for an expired token", () => {
    jwtDecode.mockReturnValue({ exp: PAST_EXP });
    expect(isTokenExpired(buildJwt(PAST_EXP))).toBe(true);
  });

  it("returns false for a valid non-expired token", () => {
    jwtDecode.mockReturnValue({ exp: FUTURE_EXP });
    expect(isTokenExpired(buildJwt(FUTURE_EXP))).toBe(false);
  });
});

describe("forceLogout", () => {
  beforeEach(() => {
    localStorage.setItem("accessToken", "some-token");
    localStorage.setItem("user", JSON.stringify({ role: "Broker" }));
    window.location.pathname = "/broker-dashboard";
  });

  it("removes accessToken from localStorage", () => {
    forceLogout();
    expect(localStorage.getItem("accessToken")).toBeNull();
  });

  it("removes user from localStorage", () => {
    forceLogout();
    expect(localStorage.getItem("user")).toBeNull();
  });

  it("stores 'session_expired' in sessionStorage by default", () => {
    forceLogout();
    expect(sessionStorage.getItem("logout_reason")).toBe("session_expired");
  });

  it("stores custom reason when passed", () => {
    forceLogout("inactivity");
    expect(sessionStorage.getItem("logout_reason")).toBe("inactivity");
  });
});
