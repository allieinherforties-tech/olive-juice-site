import type { ParticipantRecord, WishStore } from "@/lib/db/store";
import { sendBeginningEmail } from "./beginning";
import { catchUpEmail } from "./copy";
import { currentRitualNight, inSendWindow, isRitualNight } from "./scheduler";
import {
  createDeepLinkToken,
  createUnsubscribeToken,
} from "./tokens";
import { isQaEmail } from "./qa";
import {
  renderNightlyEmail,
  renderRevealEmail,
  type TemplateLinks,
} from "./templates";
import type { EmailTransport } from "./transport";

/**
 * The nightly email engine (spec D6). The Vercel cron route calls
 * runNightlySends once an hour; every participant whose local clock says
 * 8pm gets their night's email — or the catch-up nudge when they've
 * fallen behind.
 *
 * The SENDING_ENABLED gate is checked here (the one engine entry point)
 * AND again in the cron route — defense in depth for the invariant that
 * nothing sends while the flag is false. It ships false.
 */

export interface SendOutcome {
  participantId: string;
  /** What happened: sent, already-sent (idempotent skip), skipped, failed. */
  outcome: "sent" | "already-sent" | "skipped" | "failed";
  detail?: string;
}

export interface NightlyRunResult {
  /** The gate state this run saw. */
  sendingEnabled: boolean;
  considered: number;
  sent: number;
  alreadySent: number;
  skipped: number;
  failed: number;
  /** Beginning emails sent by the safety-net clause, not the nightly path. */
  beginningEmailSafetyNet: number;
  outcomes: SendOutcome[];
}

export interface EngineDeps {
  store: WishStore;
  transport: EmailTransport;
  baseUrl: string;
  /** Injectable clock — tests pin time; production uses the real one. */
  now?: () => Date;
}

/**
 * The catch-up decision (spec D6): a participant n nights behind gets the
 * right nudge. `lastSentNight` is the last night the send_log shows as
 * sent for this participant; null means never emailed.
 */
export function decideCatchUp(
  currentNight: number,
  lastSentNight: number | null,
): { night: number; nightsBehind: number } | null {
  if (lastSentNight === null) {
    // Never emailed: they should be caught up to tonight's night.
    return currentNight >= 1
      ? { night: currentNight, nightsBehind: 0 }
      : null;
  }
  if (lastSentNight >= currentNight) return null; // up to date
  return {
    night: currentNight,
    nightsBehind: currentNight - lastSentNight - 1,
  };
}

export async function runNightlySends(
  deps: EngineDeps,
): Promise<NightlyRunResult> {
  const now = deps.now?.() ?? new Date();
  const sendingEnabled = process.env.SENDING_ENABLED === "true";
  const result: NightlyRunResult = {
    sendingEnabled,
    considered: 0,
    sent: 0,
    alreadySent: 0,
    skipped: 0,
    failed: 0,
    beginningEmailSafetyNet: 0,
    outcomes: [],
  };

  // THE GATE. Ships false; nothing below this line runs while it is false.
  if (!sendingEnabled) {
    return result;
  }

  const participants = await deps.store.listParticipants();
  for (const participant of participants) {
    result.considered += 1;
    // The beginning email's safety net (spec OD-5): a seal-path send that
    // failed or crashed self-heals within the hour. Sealed + marker
    // absent + inside the ritual → send once and stamp; the marker is
    // the lock, so the next hour's run skips. Outside the ritual the
    // inline send was the only chance, and it already happened or didn't.
    const night = currentRitualNight(now, participant.timezone);
    if (isRitualNight(night) && (await runBeginningEmailSafetyNet(deps, participant, now))) {
      result.beginningEmailSafetyNet += 1;
    }
    const outcome = await sendToParticipant(deps, participant, now);
    result.outcomes.push({ participantId: participant.id, ...outcome });
    if (outcome.outcome === "sent") result.sent += 1;
    else if (outcome.outcome === "already-sent") result.alreadySent += 1;
    else if (outcome.outcome === "skipped") result.skipped += 1;
    else result.failed += 1;
  }
  return result;
}

/**
 * One clause of the safety net: true when a beginning email actually
 * went out. A burn that already took a wish's text leaves a shorter
 * list — the net sends what remains and does not fail loudly when it
 * does. A net failure never stops the nightly run for the others.
 */
async function runBeginningEmailSafetyNet(
  deps: EngineDeps,
  participant: ParticipantRecord,
  now: Date,
): Promise<boolean> {
  try {
    const result = await sendBeginningEmail({
      store: deps.store,
      participantId: participant.id,
      baseUrl: deps.baseUrl,
      transport: deps.transport,
      now,
    });
    return result.sent;
  } catch (error) {
    console.error(
      `[beginning-email:safety-net] participant=${participant.id} failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return false;
  }
}

type ParticipantOutcome = Omit<SendOutcome, "participantId">;

async function sendToParticipant(
  deps: EngineDeps,
  participant: ParticipantRecord,
  now: Date,
): Promise<ParticipantOutcome> {
  try {
    // Unsubscribed: pause the bell, touch nothing else. The
    // unsubscribed_at column is itself the record; wishes, stars, and
    // send history stay exactly as they are.
    if (participant.unsubscribedAt) {
      return { outcome: "skipped", detail: "unsubscribed" };
    }

    // QA and staging accounts are fixtures, not participants (same
    // prefix list the manual rescue script filters by). Skipping here
    // means no send attempt, no bounce, no log row — the sweep's own
    // door, not Resend's suppression list, is the filter.
    if (isQaEmail(participant.email)) {
      return { outcome: "skipped", detail: "qa-email" };
    }

    const night = currentRitualNight(now, participant.timezone);
    if (!isRitualNight(night)) {
      return { outcome: "skipped", detail: `night ${night} outside ritual` };
    }
    if (!inSendWindow(now, participant.timezone)) {
      return { outcome: "skipped", detail: "not 8pm locally" };
    }

    // Idempotency: the send_log's unique (night, participant) row is the
    // lock. A cron retry, a second concurrent run, or a redeploy mid-hour
    // all land here and skip.
    const log = await deps.store.getSendLog(participant.id);
    const tonightEntry = log.find((e) => e.night === night);
    if (tonightEntry && tonightEntry.status === "sent") {
      return { outcome: "already-sent" };
    }

    const lastSentNight = log
      .filter((e) => e.status === "sent")
      .map((e) => e.night)
      .sort((a, b) => b - a)[0] ?? null;
    const catchUp = decideCatchUp(night, lastSentNight);
    if (!catchUp) {
      return { outcome: "skipped", detail: "no catch-up due" };
    }

    const links: TemplateLinks = {
      baseUrl: deps.baseUrl,
      deepLinkToken: createDeepLinkToken(
        { participantId: participant.id, night: catchUp.night },
        now,
      ),
      unsubscribeToken: createUnsubscribeToken(participant.id),
    };

    let rendered;
    const catchUpLine =
      catchUp.nightsBehind > 0 ? catchUpEmail(catchUp.nightsBehind) : null;
    if (catchUp.night === 13) {
      // Allie's Jan 1 rule (corrected later that day): the Night 13
      // email is a closing intention for every UNVIEWED participant —
      // keepsake viewers are still skipped (the reveal_viewed_at
      // marker, stamped when the reveal screen served the keeper's
      // text). Burn count filters nobody: someone who sealed but never
      // burned a single wish catches straight up to tonight's night
      // (or rides their send_log up to 13) and receives it too. The
      // copy makes sense from zero burns to twelve.
      const meta = await deps.store.getRitualMeta(participant.id);
      if (meta.revealViewedAt) {
        return { outcome: "skipped", detail: "keepsake already accessed" };
      }
      rendered = renderRevealEmail({
        firstName: participant.firstName,
        links,
        catchUpLine,
      });
    } else {
      rendered = renderNightlyEmail({
        night: catchUp.night,
        firstName: participant.firstName,
        links,
        catchUpLine,
      });
    }

    const sentEmail = await deps.transport.send({
      to: participant.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    await deps.store.logSend({
      night: catchUp.night,
      participantId: participant.id,
      sentAt: now,
      status: "sent",
    });
    return { outcome: "sent", detail: sentEmail.id };
  } catch (error) {
    // One participant's failure never stops the run for the others.
    return {
      outcome: "failed",
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
