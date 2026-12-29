/**
 * Manual nightly send, any ritual night (generalizes PR #129's Night 7
 * rescue). The scheduled sweep only ever sends the CURRENT night, so a
 * missed window strands a night forever — this script re-sends any single
 * night on demand.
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
 * (night=N, status=sent) per successful send, with the engine's
 * per-participant failure isolation.
 *
 * Usage:
 *   npm run send:night -- --night=9                            # dry run (default)
 *   npm run send:night -- --night=9 --tz=America/New_York      # one cohort
 *   npm run send:night -- --night=9 --send                     # live send
 */

import { resolve } from "path";
import { fileURLToPath } from "url";

import { NIGHT_COUNT } from "@/lib/nights";
import { PostgresWishStore } from "@/lib/db/postgres-store";
import type { ParticipantRecord, SendLogRecord } from "@/lib/db/store";
import { createDeepLinkToken, createUnsubscribeToken } from "@/lib/email/tokens";
import { renderNightlyEmail, type RenderedEmail, type TemplateLinks } from "@/lib/email/templates";
import { transportFromEnv } from "@/lib/email/transport";

/**
 * QA/staging accounts that must never receive a manual send. Prefix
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

export interface NightSelection {
  /** The ritual night to send (1–NIGHT_COUNT). */
  night: number;
  /**
   * Optional IANA timezone filter. The scheduled sweep scopes every
   * decision to the participant's local 8pm window; a manual run derives
   * its cohort the same way — pass --tz to target one window, omit it to
   * reach every cohort.
   */
  timezone?: string;
}

export type SkipReason =
  | "qa-email"
  | "unsubscribed"
  | "outside-tz-filter"
  | "night-already-sent";

export interface SelectionResult {
  recipients: ParticipantRecord[];
  /** Recipients who already received the NEXT night — included, but warned. */
  nextNightAhead: ParticipantRecord[];
  skipped: Array<{ email: string; reason: SkipReason }>;
}

export class InvalidNightFlag extends Error {}

/**
 * Parse the --night flag's value. Requiring the flag (rather than deriving
 * tonight's night from the clock) keeps a manual send deliberate: the
 * operator states which night they are rescuing, and the range check
 * against NIGHT_COUNT keeps the ritual's own bounds authoritative.
 */
export function parseNight(value: string): number {
  const night = Number(value);
  if (!Number.isInteger(night) || night < 1 || night > NIGHT_COUNT) {
    throw new InvalidNightFlag(`--night must be an integer 1–${NIGHT_COUNT}, got "${value}"`);
  }
  return night;
}

export interface CliFlags extends NightSelection {
  send: boolean;
}

export function parseFlags(argv: readonly string[]): CliFlags {
  const selection = { night: undefined as number | undefined, timezone: undefined as string | undefined };
  let send = false;
  for (const arg of argv) {
    if (arg === "--send") {
      send = true;
      continue;
    }
    if (arg === "--dry-run") continue;
    if (arg.startsWith("--night=")) {
      selection.night = parseNight(arg.slice("--night=".length));
      continue;
    }
    if (arg.startsWith("--tz=")) {
      selection.timezone = arg.slice("--tz=".length);
      continue;
    }
    throw new Error(
      `unknown flag: ${arg} (supported: --night=N, --tz=IANA_ZONE, --send, --dry-run)`,
    );
  }
  if (selection.night === undefined) {
    throw new Error(`--night=N is required (1–${NIGHT_COUNT}) — state which night you are rescuing`);
  }
  return { night: selection.night, timezone: selection.timezone, send };
}

/**
 * The participant-selection filter (unit-tested in
 * tests/email/sendNight.test.ts). Checks run cheapest-and-hardest
 * first: QA accounts are excluded before anything else, so a staging
 * fixture is never even considered for a send.
 */
export function selectNightRecipients(
  participants: ParticipantRecord[],
  selection: NightSelection,
  sendLogOf: (participantId: string) => SendLogRecord[],
): SelectionResult {
  const { night, timezone } = selection;
  const recipients: ParticipantRecord[] = [];
  const nextNightAhead: ParticipantRecord[] = [];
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
    if (timezone && participant.timezone !== timezone) {
      skipped.push({ email: participant.email, reason: "outside-tz-filter" });
      continue;
    }
    // Idempotency lock: an existing sent row for this night means the
    // email went out (a partial manual run, or a recovery) — never resend.
    const log = sendLogOf(participant.id);
    if (log.some((e) => e.night === night && e.status === "sent")) {
      skipped.push({ email: participant.email, reason: "night-already-sent" });
      continue;
    }
    if (log.some((e) => e.night === night + 1 && e.status === "sent")) {
      // The sweep already moved them to the next night. This night still
      // goes out — the whole cohort receives it — but the operator sees
      // the anomaly before committing.
      nextNightAhead.push(participant);
    }
    recipients.push(participant);
  }

  return { recipients, nextNightAhead, skipped };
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
    throw new Error(`${name} is required (see the header of scripts/send-night.ts)`);
  }
  return value;
}

async function run(argv: readonly string[]): Promise<number> {
  const { send, night, timezone } = parseFlags(argv);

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

    const result = selectNightRecipients(
      participants,
      { night, timezone },
      (id) => logs.get(id) ?? [],
    );

    const cohortLabel = timezone ? ` (${timezone})` : " (all cohorts)";
    console.log(`participants considered: ${participants.length}`);
    console.log(`night ${night} recipients${cohortLabel}: ${result.recipients.length}`);
    for (const { email, reason } of result.skipped) {
      console.log(`  skip ${email}: ${reason}`);
    }
    for (const participant of result.nextNightAhead) {
      console.warn(
        `  note: ${participant.email} already received night ${night + 1} (the sweep moved them on); night ${night} still goes out so the sequence stays complete`,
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
            { participantId: participant.id, night },
            now,
          ),
          unsubscribeToken: createUnsubscribeToken(participant.id),
        };
        const rendered: RenderedEmail = renderNightlyEmail({
          night,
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
          night,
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
// Compare real paths, not the argv basename, so renamed copies of this
// script still execute (the Night 8 rescue needed a guard patch under the
// old endsWith check). Under the vitest runner argv[1] is vitest's own
// binary, so the guard stays silent during tests.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    });
}
