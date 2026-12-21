import { NextResponse } from "next/server";
import { getSessionUser, newStore } from "@/lib/auth/service";
import { sendFriendInviteEmail } from "@/lib/email/invite";
import { transportFromEnv } from "@/lib/email/transport";

/**
 * The send-to-a-friend invite endpoint (work order OD-8): the sealed
 * jar's invite control POSTs the friend's email and an optional note.
 *
 * Session-gated like /api/ritual — the cookie names the sender, never
 * the request body. The email carries the plain site URL only (never a
 * magic link, token, or wish content), rides the shared Resend
 * transport, and is gated by SENDING_ENABLED like every send path. The
 * lifetime cap (FRIEND_INVITE_CAP per jar) is enforced by the store's
 * atomic ledger; this route answers 429 when it refuses.
 */

/** The note's ceiling: a P.S., not a letter. */
const NOTE_MAX_LENGTH = 500;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface InviteBody {
  friendEmail?: string;
  note?: string;
}

export async function POST(request: Request): Promise<NextResponse> {
  const store = newStore();
  try {
    const session = await getSessionUser(store);
    if (!session) {
      return NextResponse.json({ error: "no session" }, { status: 401 });
    }
    let body: InviteBody;
    try {
      body = (await request.json()) as InviteBody;
    } catch {
      return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
    }
    const friendEmail =
      typeof body.friendEmail === "string" ? body.friendEmail.trim() : "";
    if (!friendEmail || !EMAIL_PATTERN.test(friendEmail)) {
      return NextResponse.json(
        { error: "a friend's email is required" },
        { status: 400 },
      );
    }
    const note =
      typeof body.note === "string" && body.note.trim()
        ? body.note.trim().slice(0, NOTE_MAX_LENGTH)
        : null;

    const result = await sendFriendInviteEmail({
      store,
      transport: transportFromEnv(),
      participantId: session.participantId,
      friendEmail,
      note,
    });
    switch (result.reason) {
      case "disabled":
        // The gate: staging and pre-cutover deploys resolve "off" without
        // sending — and without telling the caller why sends are off.
        return NextResponse.json({ sent: false });
      case "capped":
        return NextResponse.json(
          { error: "invite limit reached" },
          { status: 429 },
        );
      case "no-participant":
        return NextResponse.json({ error: "no session" }, { status: 401 });
      default:
        break;
    }
    return NextResponse.json({ sent: true });
  } finally {
    await store.close();
  }
}
