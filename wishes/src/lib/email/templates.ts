import {
  BEGINNING_EMAIL_COPY,
  EMAIL_FOOTER,
  MAGIC_LINK_COPY,
  type EmailCopy,
  type NamedCopy,
  nightlyButton,
  nightlyEmail,
  personalize,
  revealEmail,
} from "./copy";

/**
 * Rendered email templates (spec D6). Every template takes only copy,
 * a name, and links — never wish content, with ONE sanctioned exception:
 * renderBeginningEmail (deck surface 7a) takes the participant's own
 * wishes, escaped per line, because the beginning email sends her words
 * back to her. Nightly, reveal, and magic-link keep the no-wish-content
 * guarantee by construction (the parameter types admit no wish text) and
 * by the sweep test; the beginning email is covered by its own fidelity
 * test instead.
 */

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export interface TemplateLinks {
  /** Base URL, e.g. https://wishes.olivejuice.digital (no trailing slash). */
  baseUrl: string;
  deepLinkToken: string;
  unsubscribeToken: string;
}

function renderHtml(opts: {
  body: string;
  buttonLabel: string;
  buttonUrl: string;
  unsubscribeUrl: string;
}): string {
  return renderLayout({
    // Plain-text body → escape exactly once, then break the lines.
    bodyHtml: escapeHtml(opts.body).replace(/\n/g, "<br />"),
    button: { label: opts.buttonLabel, url: opts.buttonUrl },
    unsubscribeUrl: opts.unsubscribeUrl,
  });
}
/**
 * The shared night-sky shell. `bodyHtml` arrives PRE-ESCAPED — the caller
 * owns escaping, which is how the beginning email can escape its wish
 * lines individually without this layer double-escaping them.
 *
 * Allie's Dec 21 request: every email sits on the app's night sky — the
 * deep navy (#0b1026 family) with a subtle star field. The stack degrades
 * gracefully: background-color carries the navy into every client (Gmail
 * strips background-image and the gradients simply vanish there), and the
 * stars are aria-hidden glyph characters in plain table cells above the
 * card — the safe top region — never absolutely positioned.
 */
function renderLayout(opts: {
  bodyHtml: string;
  button: { label: string; url: string } | null;
  unsubscribeUrl: string;
}): string {
  const buttonRow = opts.button
    ? `          <tr><td style="padding-top:24px;" align="center">
            <a href="${opts.button.url}" style="display:inline-block;background:#e8a13a;color:#0b1026;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:bold;padding:12px 28px;border-radius:999px;text-decoration:none;">${escapeHtml(opts.button.label)}</a>
          </td></tr>
`
    : "";
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#0b1026;background-image:radial-gradient(ellipse at 50% 0%,#1c2755 0%,rgba(11,16,38,0) 62%);font-family:Georgia,serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0b1026;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">
${starField()}
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#111a3a;background-image:linear-gradient(180deg,#17204a 0%,#111a3a 42%);border-radius:12px;padding:32px;">
          <tr><td style="color:#f5efe0;font-size:17px;line-height:1.6;">
            ${opts.bodyHtml}
          </td></tr>
${buttonRow}          <tr><td style="padding-top:32px;border-top:1px solid #2a3560;color:#8b93b8;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;">
            <p style="margin:0 0 8px;">${escapeHtml(EMAIL_FOOTER.why)}</p>
            <p style="margin:0 0 8px;"><a href="${opts.unsubscribeUrl}" style="color:#8b93b8;">${escapeHtml(EMAIL_FOOTER.unsubscribe)}</a></p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

/**
 * Two sparse rows of star glyphs between the sky and the card. Table
 * cells only, so every client keeps them above the card in the safe top
 * region; aria-hidden, they are decoration, never content.
 */
function starField(): string {
  return `          <tr aria-hidden="true">
            <td style="padding:0 0 10px 5%;color:#e8c46b;font-size:14px;line-height:1;">✦</td>
            <td align="center" style="padding:0 0 10px;color:#8b93b8;font-size:12px;line-height:1;">·</td>
            <td align="center" style="padding:0 0 10px;color:#c9b57e;font-size:10px;line-height:1;">✦</td>
            <td align="center" style="padding:0 0 10px;color:#8b93b8;font-size:12px;line-height:1;">·</td>
            <td align="right" style="padding:0 5% 10px 0;color:#e8c46b;font-size:12px;line-height:1;">✦</td>
          </tr>
          <tr aria-hidden="true">
            <td style="padding:0 0 14px 22%;color:#8b93b8;font-size:10px;line-height:1;">·</td>
            <td align="center" style="padding:0 0 14px;color:#e8c46b;font-size:11px;line-height:1;">✦</td>
            <td align="center" style="padding:0 0 14px;color:#8b93b8;font-size:12px;line-height:1;">·</td>
            <td align="center" style="padding:0 0 14px;color:#c9b57e;font-size:10px;line-height:1;">✦</td>
            <td align="right" style="padding:0 22% 14px 0;color:#8b93b8;font-size:10px;line-height:1;">·</td>
          </tr>`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Pick the deck's with-name variant when the participant gave a name;
 * otherwise the base copy. Subjects NEVER carry the name (deck note:
 * "adding the name to subjects is Allie's call" — her call is pending, so
 * subjects stay base): the subject always comes from the base copy, by
 * construction, so a deck variant can never leak a "{first name}"
 * placeholder into a subject line again.
 */
function pick(copy: NamedCopy, firstName: string | null): EmailCopy {
  if (firstName && copy.named) {
    return { subject: copy.base.subject, body: copy.named.body };
  }
  return copy.base;
}

/** Nights 1–12. */
export function renderNightlyEmail(opts: {
  night: number;
  firstName: string | null;
  links: TemplateLinks;
  /** Prepended when the participant is behind (deck surface 6). */
  catchUpLine?: string | null;
}): RenderedEmail {
  const copy = pick(nightlyEmail(opts.night), opts.firstName);
  return renderWithButtons({
    copy,
    firstName: opts.firstName,
    buttonLabel: nightlyButton(opts.night),
    links: opts.links,
    catchUpLine: opts.catchUpLine,
  });
}

/** Night 13 — the reveal. */
export function renderRevealEmail(opts: {
  firstName: string | null;
  links: TemplateLinks;
  /** Prepended when the participant is behind (deck surface 6). */
  catchUpLine?: string | null;
}): RenderedEmail {
  const copy = pick(revealEmail(), opts.firstName);
  return renderWithButtons({
    copy,
    firstName: opts.firstName,
    buttonLabel: nightlyButton(13),
    links: opts.links,
    catchUpLine: opts.catchUpLine,
  });
}

/**
 * The magic-link fallback (deck surface 11): the one-field screen's email.
 * The link opens the ritual authenticated, same deep-link seam as the
 * nightly email. Carries the same footer and unsubscribe control.
 */
export function renderMagicLinkEmail(opts: {
  links: TemplateLinks;
}): RenderedEmail {
  const { baseUrl, deepLinkToken, unsubscribeToken } = opts.links;
  const body = MAGIC_LINK_COPY.sent;
  const buttonUrl = `${baseUrl}/ritual?token=${deepLinkToken}`;
  const unsubscribeUrl = `${baseUrl}/api/unsubscribe?token=${unsubscribeToken}`;
  return {
    subject: MAGIC_LINK_COPY.subject,
    html: renderHtml({
      body,
      buttonLabel: MAGIC_LINK_COPY.button,
      buttonUrl,
      unsubscribeUrl,
    }),
    text: `${body}\n\n${MAGIC_LINK_COPY.button}: ${buttonUrl}\n\n${EMAIL_FOOTER.why}\n${EMAIL_FOOTER.unsubscribe}: ${unsubscribeUrl}`,
  };
}

function renderWithButtons(opts: {
  copy: EmailCopy;
  firstName: string | null;
  buttonLabel: string;
  links: TemplateLinks;
  catchUpLine?: string | null;
}): RenderedEmail {
  const { baseUrl, deepLinkToken, unsubscribeToken } = opts.links;
  const deckBody = personalize(opts.copy, opts.firstName);
  const body = opts.catchUpLine
    ? `${opts.catchUpLine}\n\n${deckBody}`
    : deckBody;
  const buttonUrl = `${baseUrl}/ritual?token=${deepLinkToken}`;
  const unsubscribeUrl = `${baseUrl}/api/unsubscribe?token=${unsubscribeToken}`;
  return {
    subject: opts.copy.subject,
    html: renderHtml({
      body,
      buttonLabel: opts.buttonLabel,
      buttonUrl,
      unsubscribeUrl,
    }),
    text: `${body}\n\n${opts.buttonLabel}: ${buttonUrl}\n\n${EMAIL_FOOTER.why}\n${EMAIL_FOOTER.unsubscribe}: ${unsubscribeUrl}`,
  };
}

/**
 * The beginning email (deck surface 7a) — the one template whose body
 * carries participant content: her own wishes, sent back to her once, at
 * the seal. Each wish line is routed through escapeHtml individually and
 * wrapped one bullet (<li>) per wish, in ordinal order (the order she
 * wrote them — never the burn order); the copy blocks are constants and
 * the greeting rides the deck's with-name variant. No button: the email
 * is a keepsake, not a call to action, so only the footer rides.
 */
export function renderBeginningEmail(opts: {
  firstName: string | null;
  /**
   * Raw participant text, ordinal order — NEVER pre-escaped. This
   * function is the single escape point for wish content.
   */
  wishes: readonly string[];
  unsubscribeUrl: string;
}): RenderedEmail {
  const greeting = opts.firstName
    ? BEGINNING_EMAIL_COPY.namedGreeting.replaceAll(
        "{first name}",
        opts.firstName,
      )
    : BEGINNING_EMAIL_COPY.greeting;
  // Escape each wish line first, then wrap: the list is participant input.
  const wishListHtml = opts.wishes.length
    ? `<ul style="margin:0 0 24px;padding:0 0 0 22px;">${opts.wishes
        .map((w) => `<li style="margin:0 0 8px;">${escapeHtml(w)}</li>`)
        .join("")}</ul>`
    : "";
  const bodyHtml = [
    beginningParagraph(greeting),
    // Her rewrite is two paragraphs; the break lands exactly where she
    // put it — after "begin their journey soon." — with the wish list
    // between the second paragraph and the ritual paragraph.
    ...BEGINNING_EMAIL_COPY.opening
      .split("\n\n")
      .map(beginningParagraph),
    wishListHtml,
    `<p style="margin:0;">${escapeHtml(BEGINNING_EMAIL_COPY.closing)}</p>`,
  ].join("\n");
  const text = [
    greeting,
    BEGINNING_EMAIL_COPY.opening,
    opts.wishes.join("\n"),
    BEGINNING_EMAIL_COPY.closing,
  ].join("\n\n");
  return {
    subject: BEGINNING_EMAIL_COPY.subject,
    html: renderLayout({ bodyHtml, button: null, unsubscribeUrl: opts.unsubscribeUrl }),
    text: `${text}\n\n${EMAIL_FOOTER.why}\n${EMAIL_FOOTER.unsubscribe}: ${opts.unsubscribeUrl}`,
  };
}

/** A beginning-email paragraph: escaped once, spaced for the next block. */
function beginningParagraph(text: string): string {
  return `<p style="margin:0 0 24px;">${escapeHtml(text)}</p>`;
}

