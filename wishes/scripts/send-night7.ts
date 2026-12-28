/**
 * Night 7 manual send (todo_xCTdhfXI). The Dec 27 8pm ET sweep window was
 * missed to a GitHub scheduler outage, and decideCatchUp only ever sends
 * the CURRENT night — so without this script Night 7 never reaches the ET
 * cohort: the next sweep sends Night 8 with a catch-up line instead.
 *
 * Everything is read from the environment (platform secret injection is
 * unavailable). Required env vars:
 *
 *   DATABASE_URL         Supabase Postgres connection string — the
 *                        authoritative participants + send_log store.
 *   EMAIL_TOKEN_SECRET   The deep-link token signing secret (tokens.ts
 *                        reads this, falling back to WISH_ENCRYPTION_KEY).
 *                        Pull it with `npx vercel env pull` authenticated
 *                        by VERCEL_TOKEN — it lives in the Vercel project's
 *                        environment, not in this repo.
 *   RESEND_API_KEY       Only required for --send. The dry run needs no
 *                        key — nothing leaves the box.
 *   NEXT_PUBLIC_APP_URL  Optional; defaults to
 *                        https://wishes.olivejuice.digital (same fallback
 *                        order as the cron route).
 *
 * DRY RUN IS THE DEFAULT: it lists exactly who would be sent (rendering
 * each email through the app's own templates to prove the pipeline) and
 * performs no sends and no send_log writes. `--send` goes live: paced
 * Resend sends (transportFromEnv wires the PR #123 PacedTransport — a
 * 200ms floor plus one 429 retry) followed by a send_log row
 * (night=7, status=sent) per successful send, with the engine's
 * per-participant failure isolation.
 *
 * Usage:
 *   npm run send:night7             # dry run (default)
 *   npm run send:night7 -- --send   # live send
 */

import { PostgresWishStore } from "@/lib/db/postgres-store";
import type { ParticipantRecord, SendLogRecord } from "@/lib/db/store";
import { createDeepLinkToken, createUnsubscribeToken } from "@/lib/email/tokens";
import { renderNightlyEmail, type RenderedEmail, type TemplateLinks } from "@/lib/email/templates";
import { transportFromEnv } from "@/lib/email/transport";

export const NIGHT = 7;
export const ET_TIMEZONE = "America/New_York";
/** The ET roster as of the Dec 27 miss — drift is a warning, not a stop. */
export const EXPECTED_ET_COUNT = 15;

/**
 * QA/staging accounts that must never receive the manual send. Prefix
 * match on the full email (the markers live in the local part), so
 * anything carrying them is a test fixture, not a participant.
 */
const QA_EMAIL_PREFIXES = [
  "mae-qa2@",
  "staging-qa+burn48@",
  "qa-e2e-",
  "qa-coldload+",
] as const;

export function isQaEmail(email: string): boolean {
  const normalized = email.toLowerCase();
  return QA_EMAIL_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export type SkipReason =
  | "qa-email"
  | "unsubscribed"
  | "outside-et-cohort"
  | "night-7-already-sent";

export interface SelectionResult {
  recipients: ParticipantRecord[];
  /** Recipients who already received night 8 — included, but warned. */
  night8Ahead: ParticipantRecord[];
  skipped: Array<{ email: string; reason: SkipReason }>;
}

/**
 * The participant-selection filter (unit-tested in
 * tests/email/sendNight7.test.ts). Checks run cheapest-and-hardest
 * first: QA accounts are excluded before anything else, so a staging
 * fixture is never even considered for a send.
 */
export function selectNight7Recipients(
  participants: ParticipantRecord[],
  sendLogOf: (participantId: string) => SendLogRecord[],
): SelectionResult {
  const recipients: ParticipantRecord[] = [];
  const night8Ahead: ParticipantRecord[] = [];
  const skipped: SelectionResult["skipped"] = [];

  for (const participant of participants) {
    if (isQaEmail(participant.email)) {
      skipped.push({ email: participant.email, reason: "qa-email" });
      continue;
    }
    if (participant.unsubscribedAt) {
      skipped.push({ email: participant.email, reason: "unsubscribed" });
      continue;
    }
    if (participant.timezone !== ET_TIMEZONE) {
      skipped.push({ email: participant.email, reason: "outside-et-cohort" });
      continue;
    }
    // Idempotency lock: an existing sent row for night 7 means the email
    // went out (a partial manual run, or a recovery) — never resend.
    const log = sendLogOf(participant.id);
    if (log.some((e) => e.night === NIGHT && e.status === "sent")) {
      skipped.push({ email: participant.email, reason: "night-7-already-sent" });
      continue;
    }
    if (log.some((e) => e.night === NIGHT + 1 && e.status === "sent")) {
      // The sweep already moved them to night 8. Night 7 still goes out —
      // Allie asked for the whole cohort to receive it — but the operator
      // sees the anomaly before committing.
      night8Ahead.push(participant);
    }
    recipients.push(participant);
  }

  return { recipients, night8Ahead, skipped };
}

function appBaseUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "https://wishes.olivejuice.digital";
}

function tokenSecretConfigured(): boolean {
  return Boolean(process.env.EMAIL_TOKEN_SECRET ?? process.env.WISH_ENCRYPTION_KEY);
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required (see the header of scripts/send-night7.ts)`);
  }
  return value;
}

function parseFlags(argv: readonly string[]): { send: boolean } {
  for (const arg of argv) {
    if (arg !== "--send" && arg !== "--dry-run") {
      throw new Error(`unknown flag: ${arg} (supported: --send, --dry-run)`);
    }
  }
  return { send: argv.includes("--send") };
}

async function run(): Promise<number> {
  const { send } = parseFlags(process.argv.slice(2));

  // Env contract before anything touches the network or the database.
  const databaseUrl = requiredEnv("DATABASE_URL");
  if (!tokenSecretConfigured()) {
    throw new Error(
      "EMAIL_TOKEN_SECRET (or WISH_ENCRYPTION_KEY) is required to mint deep-link tokens — pull it from the Vercel project environment",
    );
  }
  if (send) requiredEnv("RESEND_API_KEY");

  const baseUrl = appBaseUrl();
  const now = new Date();
  const store = new PostgresWishStore(databaseUrl);

  try {
    const participants = await store.listParticipants();
    const logs = new Map<string, SendLogRecord[]>();
    for (const participant of participants) {
      logs.set(participant.id, await store.getSendLog(participant.id));
    }

    const result = selectNight7Recipients(participants, (id) => logs.get(id) ?? []);

    console.log(`participants considered: ${participants.length}`);
    console.log(`night ${NIGHT} recipients: ${result.recipients.length}`);
    if (result.recipients.length !== EXPECTED_ET_COUNT) {
      console.warn(
        `note: expected ~${EXPECTED_ET_COUNT} ET recipients, found ${result.recipients.length} — check the roster before --send`,
      );
    }
    for (const { email, reason } of result.skipped) {
      console.log(`  skip ${email}: ${reason}`);
    }
    for (const participant of result.night8Ahead) {
      console.warn(
        `  note: ${participant.email} already received night ${NIGHT + 1} (the sweep moved them on); night ${NIGHT} still goes out so the sequence stays complete`,
      );
    }

    if (result.recipients.length === 0) {
      if (send) {
        console.error("refusing to --send: no recipients selected");
        return 1;
      }
      console.log("dry run: nobody to send to");
      return 0;
    }

    // Live: PacedTransport(ResendTransport) — the PR #123 pacing floor and
    // 429 retry apply without this loop knowing the rate limit exists.
    // Dry: the unpaced dry-run transport (no key, no network), which the
    // render smoke-check below still exercises end to end.
    const transport = transportFromEnv();

    let sent = 0;
    let failed = 0;
    for (const participant of result.recipients) {
      try {
        const links: TemplateLinks = {
          baseUrl,
          deepLinkToken: createDeepLinkToken(
            { participantId: participant.id, night: NIGHT },
            now,
          ),
          unsubscribeToken: createUnsubscribeToken(participant.id),
        };
        const rendered: RenderedEmail = renderNightlyEmail({
          night: NIGHT,
          firstName: participant.firstName,
          links,
          catchUpLine: null,
        });

        if (!send) {
          console.log(
            `  would send to ${participant.email} — subject: "${rendered.subject}"`,
          );
          continue;
        }

        const sentEmail = await transport.send({
          to: participant.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        });
        await store.logSend({
          night: NIGHT,
          participantId: participant.id,
          sentAt: now,
          status: "sent",
        });
        console.log(`  sent to ${participant.email} (${sentEmail.id})`);
        sent += 1;
      } catch (error) {
        // One participant's failure never stops the run for the others —
        // the engine's isolation, mirrored here.
        failed += 1;
        console.error(
          `  FAILED ${participant.email}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    if (send) {
      console.log(`live run complete: ${sent} sent, ${failed} failed`);
      if (failed > 0) {
        console.error(
          "re-run this script (dry run first) to retry the failures — send_log idempotency protects the ones already sent",
        );
        return 1;
      }
    } else {
      console.log(
        `dry run: ${result.recipients.length} recipients rendered; nothing was sent and no send_log rows were written`,
      );
    }
    return 0;
  } finally {
    await store.close();
  }
}

// Script entry only — the test suite imports the pure functions above.
if (process.argv[1]?.endsWith("send-night7.ts")) {
  run()
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    });
}
