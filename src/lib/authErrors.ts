/**
 * Hebrew messages for the "send me a sign-in link" errors. Most failures here are setup problems
 * in the Firebase console, so the message says what to fix and shows the Firebase code
 * (the manager can pass it on). Kept free of Firebase imports so it is easy to test.
 */
export function loginLinkErrorMessage(err: unknown): string {
  const code = String((err as { code?: string } | null)?.code ?? "");
  const message = err instanceof Error ? err.message : "";
  if (message.includes("לא תקינה") || code === "auth/invalid-email") return "כתובת המייל לא תקינה";
  const short = code.replace(/^auth\//, "");
  const suffix = short ? ` (קוד: ${short})` : "";
  if (/unauthorized-(continue-uri|domain)|invalid-continue-uri/.test(code)) {
    return `כתובת האתר לא מאושרת ב-Firebase. המנהל/ת צריך/ה להוסיף אותה ב-Firebase Console → Authentication → Settings → Authorized domains.${suffix}`;
  }
  if (/operation-not-allowed|admin-restricted-operation/.test(code)) {
    return `כניסה בקישור במייל לא מופעלת ב-Firebase. המנהל/ת צריך/ה להפעיל את Email link (passwordless sign-in) ב-Firebase Console → Authentication → Sign-in method.${suffix}`;
  }
  if (code === "auth/network-request-failed") return "אין חיבור לאינטרנט. בדקו את החיבור ונסו שוב.";
  return `לא הצלחנו לשלוח קישור. נסו שוב.${suffix}`;
}
