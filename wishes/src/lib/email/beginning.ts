import type { WishStore } from "@/lib/db/store";
import {
  createDeepLinkToken,
  createUnsubscribeToken,
} from "./tokens";
import {
  renderBeginningEmail,
  type RenderedEmail,
} from "./templates";
import { transportFromEnv, type EmailTransport } from "./transport";

/**
 * The beginning email's send path (spec OD-5): one email, within minutes
 * of the seal, holding all thirteen wishes exactly as she wrote them.
 * Mirrors magic-link.ts — its own function, its own gate check, render
 * via templates, send via the transport factory — plus one idempotency
 * marker on ritual_state (never a send_log row, so decideCatchUp stays
 * untouched by construction).
 *
 * Logging discipline: the rendered body is wish content. It never
 * reaches console.* in any mode; the dry-run transport logs `to` and
 * subject only, and this module logs participant ids and reasons, never
 * rendered text.
 */

export type BeginningEmailSkipReason =
  | "disabled"
  | "no-participant"
  | "unsubscribed"
  | "not-sealed"
  | "already-sent"
  | "no-wishes";

export interface BeginningEmailResult {
  /** True only when the email actually went out. */
  sent: boolean;
  /** Why not, when sent is false. */
  reason?: BeginningEmailSkipReason;
}

/**
 * Fetch the participant's sealed wishes and render the beginning email —
 * the shared body of both the send path and the staging preview. The
 * wishes arrive decrypted at the store's existing toWish() point, in
 * ordinal order (the order she wrote them).
 */
export async function buildBeginningEmail(deps: {
  store: WishStore;
  participantId: string;
  baseUrl: string;
}): Promise<RenderedEmail | null> {
  const [participant, wishes] = await Promise.all([
    deps.store.getParticipant(deps.participantId),
    deps.store.getWishes(deps.participantId),
  ]);
  if (!participant) return null;
  const texts = wishes
    .map((w) => w.content)
    .filter((c): c is string => c !== null);
  return renderBeginningEmail({
    firstName: participant.firstName,
    wishes: texts,
    editUrl: editUrl(deps.baseUrl, deps.participantId),
    unsubscribeUrl: `${deps.baseUrl}/api/unsubscribe?token=${createUnsubscribeToken(deps.participantId)}`,
    // The first-fire phrase rides the participant's stored zone (the
    // evergreen-date fix), never the server's clock zone.
    timeZone: participant.timezone,
  });
}

/**
 * The edit invitation's href (Allie's Dec 21 review): the same magic-link
 * entry the fallback email's button rides — a night-0 deep-link token, not
 * single-use, 48-hour expiry — landing on the ritual with a session cookie.
 * A sealed, unburned participant arrives on the thirteen-together review;
 * the beginning email only ever sends at seal time, when the window is by
 * definition still open.
 */
function editUrl(baseUrl: string, participantId: string): string {
  const token = createDeepLinkToken({ participantId, night: 0 });
  return `${baseUrl}/ritual?token=${token}`;
}

export async function sendBeginningEmail(deps: {
  store: WishStore;
  participantId: string;
  baseUrl: string;
  /** Defaults to transportFromEnv(); tests inject their own. */
  transport?: EmailTransport;
  now?: Date;
}): Promise<BeginningEmailResult> {
  // THE GATE. Ships false; nothing sends while it is false.
  if (process.env.SENDING_ENABLED !== "true") {
    return { sent: false, reason: "disabled" };
  }

  const [participant, meta, wishes] = await Promise.all([
    deps.store.getParticipant(deps.participantId),
    deps.store.getRitualMeta(deps.participantId),
    deps.store.getWishes(deps.participantId),
  ]);
  if (!participant) {
    return { sent: false, reason: "no-participant" };
  }
  // One flag, one behavior: "Stop the nightly emails" pauses this email
  // too (spec recommendation, deck footer rides every email).
  if (participant.unsubscribedAt) {
    return { sent: false, reason: "unsubscribed" };
  }
  // The list is final only once the jar has sealed — before that the
  // email would send words she can still change.
  if (meta.sealedAt === null) {
    return { sent: false, reason: "not-sealed" };
  }
  // Idempotency: the marker, not the request, is the lock. A retried
  // seal PUT re-enters the sealed branch, lands here, and skips.
  if (meta.beginningEmailSentAt !== null) {
    return { sent: false, reason: "already-sent" };
  }
  const texts = wishes
    .map((w) => w.content)
    .filter((c): c is string => c !== null);
  if (texts.length === 0) {
    return { sent: false, reason: "no-wishes" };
  }

  const rendered = renderBeginningEmail({
    firstName: participant.firstName,
    wishes: texts,
    editUrl: editUrl(deps.baseUrl, deps.participantId),
    unsubscribeUrl: `${deps.baseUrl}/api/unsubscribe?token=${createUnsubscribeToken(deps.participantId)}`,
    // The first-fire phrase rides the participant's stored zone (the
    // evergreen-date fix), never the server's clock zone; the send's own
    // clock (deps.now) pins the render for the safety-net retry.
    timeZone: participant.timezone,
    now: deps.now,
  });
  await (deps.transport ?? transportFromEnv()).send({
    to: participant.email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
  await deps.store.saveRitualMeta(deps.participantId, {
    beginningEmailSentAt: (deps.now ?? new Date()).toISOString(),
  });
  return { sent: true };
}

/**
 * The seal-path hook (spec OD-5): best-effort with respect to the seal.
 * The jar is already durable when this runs, so an email failure logs
 * loudly and resolves normally — the seal response never carries the
 * failure, and the nightly safety net retries it within the hour.
 */
export async function sendBeginningEmailBestEffort(deps: {
  store: WishStore;
  participantId: string;
  baseUrl: string;
  /** Defaults to transportFromEnv(); tests inject their own. */
  transport?: EmailTransport;
  now?: Date;
}): Promise<void> {
  try {
    const result = await sendBeginningEmail(deps);
    if (!result.sent && result.reason !== "disabled") {
      // Legitimate skips stay quiet in the normal case; log them so a
      // staging dry-run run is legible in the logs.
      console.error(
        `[beginning-email] participant=${deps.participantId} not sent: ${result.reason}`,
      );
    }
  } catch (error) {
    console.error(
      `[beginning-email] participant=${deps.participantId} failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
