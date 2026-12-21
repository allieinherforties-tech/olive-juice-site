import { MAGIC_LINK } from "@/lib/copy";

/**
 * The calendar route's friendly fallback (OD-9): the deep links' surface
 * 11 — one email field, one button, Allie's support line — as a
 * standalone HTML page. A route handler cannot import react-dom/server
 * (Next forbids it in route bundles), so this renders the same copy and
 * the app's own dark-sky palette by hand. Pure string in, string out:
 * no framework, no DOM, trivially testable.
 *
 * The form POSTs to /api/auth/consume — the same endpoint the React
 * FallbackScreen posts to — so a fresh key is one submit away, exactly
 * as on /ritual. No oracle about which part of the calendar validation
 * failed: every failure path renders this identical page.
 */

/** Escaped HTML text node (the copy is locked deck rows, but escape anyway). */
function esc(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function calendarFallbackHtml(): string {
  const prompt = esc(MAGIC_LINK.prompt);
  const button = esc(MAGIC_LINK.button);
  const supportLead = esc(MAGIC_LINK.supportLead);
  const supportEmail = esc(MAGIC_LINK.supportEmail);
  const supportTail = esc(MAGIC_LINK.supportTail);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>13 Wishes</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    background: #1a1a2e;
    color: #f5f2ec;
    font-family: system-ui, sans-serif;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 100svh;
    gap: 1.2rem;
    text-align: center;
    padding: clamp(16px, 4vw, 40px);
  }
  h1 { font-size: 1.6rem; font-weight: 600; max-width: 34rem; }
  form { display: flex; flex-direction: column; gap: 0.8rem; width: 100%; max-width: 24rem; }
  input {
    background: #23233d;
    border: 1px solid #26619c;
    border-radius: 8px;
    color: #f5f2ec;
    font-size: 1rem;
    padding: 0.75rem 1rem;
  }
  button {
    background: #d4af37;
    border: none;
    border-radius: 8px;
    color: #1a1a2e;
    font-size: 1rem;
    font-weight: 600;
    padding: 0.75rem 1.5rem;
    cursor: pointer;
  }
  .support { font-size: 0.9rem; opacity: 0.85; max-width: 34rem; }
  .support a { color: #d4af37; }
</style>
</head>
<body>
<h1>${prompt}</h1>
<form method="post" action="/api/auth/consume">
  <input type="email" name="email" aria-label="Email" autocomplete="email" placeholder="you@example.com" required>
  <button type="submit">${button}</button>
</form>
<p class="support">${supportLead}<a href="mailto:${supportEmail}">${supportEmail}</a>${supportTail}</p>
</body>
</html>
`;
}
