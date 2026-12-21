import {
  BEGINNING_EMAIL_COPY,
  EMAIL_FOOTER,
  FRIEND_INVITE_COPY,
  MAGIC_LINK_COPY,
  type EmailCopy,
  type NamedCopy,
  beginningEditLine,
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
  /** Null renders no button at all — the friend invite (OD-8) has none. */
  button: { label: string; url: string } | null;
  /**
   * Null renders the footer WITHOUT the unsubscribe link — the one-shot
   * friend invite (OD-8) carries no token-bearing URL of any kind, and
   * there are no ongoing sends to opt out of.
   */
  unsubscribeUrl: string | null;
  /** Href for the body's «»-wrapped phrase; null/undefined links nothing. */
  linkUrl?: string | null;
}): string {
  return renderLayout({
    // Plain-text body → escape exactly once, then break the lines and
    // anchor the copy's «»-wrapped phrase (the markers survive escaping).
    bodyHtml: linkifyAnchors(
      escapeHtml(opts.body).replace(/\n/g, "<br />"),
      opts.linkUrl ?? null,
    ),
    button: opts.button,
    unsubscribeUrl: opts.unsubscribeUrl,
  });
}

/**
 * The linked phrase's anchor style. The template's only prior anchor
 * styling is the footer's gray (#8b93b8); on the card, under the cream
 * body text (#f5efe0), the linked phrase needs to read as a link — so it
 * takes the star gold and an underline, visible against both the card's
 * navy and the surrounding text.
 */
const BODY_LINK_STYLE = "color:#e8c46b;text-decoration:underline;";

/** A «»-wrapped phrase: Allie's copy marker for the night's one link. */
const MARKED_PHRASE = /«(.+?)»/g;
const MARKER_CHARS = /[«»]/g;

/**
 * Anchor the copy's «»-wrapped phrase (html path). Input is ALREADY
 * ESCAPED — the markers pass through escapeHtml untouched, so the
 * wrapped phrase can be lifted straight into the anchor. The href is
 * attribute-escaped here (ampersands become &amp;). A linkless body
 * never renders a marker: the guillemets are stripped.
 */
function linkifyAnchors(escapedBody: string, linkUrl: string | null): string {
  if (!linkUrl) return escapedBody.replace(MARKER_CHARS, "");
  const href = escapeHtml(linkUrl);
  return escapedBody.replaceAll(MARKED_PHRASE, (_match, phrase: string) =>
    `<a href="${href}" target="_blank" rel="noopener" style="${BODY_LINK_STYLE}">${phrase}</a>`,
  );
}

/**
 * The plain-text twin: the phrase stays in place, the URL rides after it
 * in parentheses — the standard text-email convention for a link.
 */
function linkifyPlainText(body: string, linkUrl: string | null): string {
  if (!linkUrl) return body.replace(MARKER_CHARS, "");
  return body.replaceAll(MARKED_PHRASE, (_match, phrase: string) =>
    `${phrase} (${linkUrl})`,
  );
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
  /** Null omits the footer's unsubscribe link (the OD-8 one-shot invite). */
  unsubscribeUrl: string | null;
}): string {
  const buttonRow = opts.button
    ? `          <tr><td style="padding-top:24px;" align="center">
            <a href="${opts.button.url}" style="display:inline-block;background:#e8a13a;color:#0b1026;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:bold;padding:12px 28px;border-radius:999px;text-decoration:none;">${escapeHtml(opts.button.label)}</a>
          </td></tr>
`
    : "";
  // The unsubscribe row rides only when an unsubscribe URL exists: the
  // one-shot friend invite (OD-8) ends the footer after the "why" line —
  // there is nothing to opt out of, and no token to embed. When present,
  // the row reproduces the original markup byte-for-byte (the templates'
  // snapshot tests pin it).
  const unsubscribeRow = opts.unsubscribeUrl
    ? `            <p style="margin:0 0 8px;"><a href="${opts.unsubscribeUrl}" style="color:#8b93b8;">${escapeHtml(EMAIL_FOOTER.unsubscribe)}</a></p>\n`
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
${unsubscribeRow}          </td></tr>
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
    return {
      subject: copy.base.subject,
      body: copy.named.body,
      // The linked phrase rides the body variant: same href by
      // construction, but it must survive the pick or the named render
      // silently loses its anchor.
      linkUrl: copy.named.linkUrl,
    };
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
      button: { label: MAGIC_LINK_COPY.button, url: buttonUrl },
      unsubscribeUrl,
    }),
    text: `${body}\n\n${MAGIC_LINK_COPY.button}: ${buttonUrl}\n\n${EMAIL_FOOTER.why}\n${EMAIL_FOOTER.unsubscribe}: ${unsubscribeUrl}`,
  };
}

/**
 * The friend-invite email (work order OD-8): a one-shot note from a
 * participant to a friend, carrying the PLAIN site URL and nothing else —
 * never a magic link, never a signed token, never wish content. The
 * parameter types admit no wish text, and the URL is the caller's
 * baseUrl: the token-minting functions never run on this path. No
 * unsubscribe control: there are no ongoing sends to opt out of — the
 * one-shot guarantee is the layout's null button AND null footer link.
 *
 * The optional note is participant input. It is escaped exactly once,
 * here — the single escape point, the same discipline as the beginning
 * email's wish list — so no HTML injection reaches the rendered body.
 */
export function renderFriendInviteEmail(opts: {
  /** The plain site URL, e.g. https://wishes.olivejuice.digital. */
  siteUrl: string;
  /** The participant's optional note; null/empty renders without it. */
  note?: string | null;
}): RenderedEmail {
  const note = opts.note?.trim() ? opts.note.trim() : null;
  const body = note
    ? FRIEND_INVITE_COPY.bodyWithNote.replaceAll("{note}", note)
    : FRIEND_INVITE_COPY.bodyWithoutNote;
  return {
    subject: FRIEND_INVITE_COPY.subject,
    html: renderHtml({
      body,
      button: null,
      unsubscribeUrl: null,
      // The body's plain URL rides the «»-anchored link treatment: one
      // linked phrase, the app's own convention for a linked body.
      linkUrl: opts.siteUrl,
    }),
    text: `${linkifyPlainText(body, opts.siteUrl)}\n\n${opts.siteUrl}\n\n${EMAIL_FOOTER.why}`,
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
  const linkUrl = opts.copy.linkUrl;
  const body = opts.catchUpLine
    ? `${opts.catchUpLine}\n\n${deckBody}`
    : deckBody;
  const buttonUrl = `${baseUrl}/ritual?token=${deepLinkToken}`;
  const unsubscribeUrl = `${baseUrl}/api/unsubscribe?token=${unsubscribeToken}`;
  return {
    subject: opts.copy.subject,
    html: renderHtml({
      body,
      button: { label: opts.buttonLabel, url: buttonUrl },
      unsubscribeUrl,
      linkUrl,
    }),
    text: `${linkifyPlainText(body, linkUrl)}\n\n${opts.buttonLabel}: ${buttonUrl}\n\n${EMAIL_FOOTER.why}\n${EMAIL_FOOTER.unsubscribe}: ${unsubscribeUrl}`,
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
  /** The magic-link entry to the review/edit view (night-0 deep link). */
  editUrl: string;
  unsubscribeUrl: string;
  /**
   * The participant's stored IANA zone — the edit invitation's first-fire
   * phrase rides it (the evergreen-date fix), never the server's clock.
   */
  timeZone: string;
  /** Render clock; defaults to now (tests and the send path pin it). */
  now?: Date;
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
  // The edit invitation (Allie's Dec 21 review): "edit every wish" rides
  // the magic-link entry; the rest of her sentence stays plain. The day
  // word is computed from the participant's stored timezone (the
  // evergreen-date fix): before 8pm on the Night-1 date her approved
  // sentence stands verbatim; a late joiner reads their own true moment.
  const editLine = beginningEditLine(opts.now ?? new Date(), opts.timeZone);
  // The link text is spliced in after escaping so a wish can never carry
  // markup, and the URL is app-minted (base64url token) — no quoting hazards.
  const editLineHtml = escapeHtml(editLine).replace(
    "edit every wish",
    `<a href="${opts.editUrl}" style="color:inherit;">edit every wish</a>`,
  );
  const bodyHtml = [
    beginningParagraph(greeting),
    // Her rewrite is two paragraphs; the break lands exactly where she
    // put it — after "begin their journey soon." — with the wish list
    // between the second paragraph and the ritual paragraph.
    ...BEGINNING_EMAIL_COPY.opening
      .split("\n\n")
      .map(beginningParagraph),
    wishListHtml,
    `<p style="margin:0 0 24px;">${editLineHtml}</p>`,
    `<p style="margin:0;">${escapeHtml(BEGINNING_EMAIL_COPY.closing)}</p>`,
  ].join("\n");
  const text = [
    greeting,
    BEGINNING_EMAIL_COPY.opening,
    opts.wishes.join("\n"),
    `${editLine}\n${opts.editUrl}`,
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

