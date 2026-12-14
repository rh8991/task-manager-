import { describe, expect, it } from "vitest";
import { loginLinkErrorMessage } from "../../src/lib/authErrors";

const fbErr = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

describe("loginLinkErrorMessage", () => {
  it("explains an unauthorized domain (the site's domain is not in Authorized domains)", () => {
    const m = loginLinkErrorMessage(fbErr("auth/unauthorized-continue-uri"));
    expect(m).toContain("Authorized domains");
    expect(m).toContain("unauthorized-continue-uri");
  });
  it("explains that email-link sign-in is turned off", () => {
    expect(loginLinkErrorMessage(fbErr("auth/operation-not-allowed"))).toContain("Email link");
  });
  it("keeps the invalid-email message", () => {
    expect(loginLinkErrorMessage(new Error("כתובת המייל לא תקינה"))).toBe("כתובת המייל לא תקינה");
    expect(loginLinkErrorMessage(fbErr("auth/invalid-email"))).toBe("כתובת המייל לא תקינה");
  });
  it("shows the code for anything else", () => {
    expect(loginLinkErrorMessage(fbErr("auth/internal-error"))).toContain("internal-error");
    expect(loginLinkErrorMessage("boom")).toBe("לא הצלחנו לשלוח קישור. נסו שוב.");
  });
});
