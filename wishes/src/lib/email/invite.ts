import type { WishStore } from "@/lib/db/store";
import { FRIEND_INVITE_CAP } from "@/lib/db/store";
import { renderFriendInviteEmail } from "./templates";
import type { EmailTransport } from "./transport";

/**
 * The send-to-a-friend invite's send path (work order OD-8). Gated by
 * SENDING_ENABLED like every send path; capped by the store's ledger
 * (FRIEND_INVITE_CAP per jar lifetime, enforced in the INSERT itself).
 *
 * The email carries the PLAIN site URL and the participant's optional
 * note — never a magic link, never a signed token, never wish content,
 * and never an unsubscribe token: the friend is added to no sweep, and
 * there are no follow-up sends to opt out of. One row in friend_invites
 * per email that actually goes out; the ledger feeds nothing else.
 */

export type FriendInviteSkipReason =
  | "disabled"
  | "no-participant"
  | "capped";

export interface FriendInviteResult {
  /** True only when the invite email actually went out. */
  sent: boolean;
  /** Why not, when sent is false. */
  reason?: FriendInviteSkipReason;
}

/**
 * The plain site URL the invite carries. A constant, not a computed
 * baseUrl: the email's one link is the same for every friend, and no
 * request-derived value ever reaches it — nothing token-bearing can
 * ride along by construction.
 */
export const FRIEND_INVITE_SITE_URL = "https://wishes.olivejuice.digital";

export async function sendFriendInviteEmail(deps: {
  store: WishStore;
  transport: EmailTransport;
  participantId: string;
  /** Already validated by the route; re-validated here only by shape. */
  friendEmail: string;
  /** The participant's optional note; rendered as plain text. */
  note?: string | null;
  now?: Date;
}): Promise<FriendInviteResult> {
  // THE GATE. Ships false; nothing sends while it is false.
  if (process.env.SENDING_ENABLED !== "true") {
    return { sent: false, reason: "disabled" };
  }
  // The participant must exist (a session names a live row, but the
  // store is the truth — and the cap ledger keys on the same id).
  const participant = await deps.store.getParticipant(deps.participantId);
  if (!participant) {
    return { sent: false, reason: "no-participant" };
  }
  // The cap, atomically: this insert is the lock. allowed=false means
  // the participant's ledger already holds FRIEND_INVITE_CAP rows and
  // nothing was written — no email, no row.
  const recorded = await deps.store.recordFriendInvite(
    deps.participantId,
    deps.friendEmail,
    deps.now ?? new Date(),
  );
  if (!recorded.allowed) {
    return { sent: false, reason: "capped" };
  }
  const rendered = renderFriendInviteEmail({
    siteUrl: FRIEND_INVITE_SITE_URL,
    note: deps.note,
  });
  await deps.transport.send({
    to: deps.friendEmail,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
  return { sent: true };
}

/** The cap the route surfaces in its 429 response — re-exported for tests. */
export { FRIEND_INVITE_CAP };
