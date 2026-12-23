/**
 * The email transport seam (spec D6). The engine depends on this
 * interface, never on Resend directly: tests run against the dry-run
 * transport (no key, no network), and production cutover is the
 * RESEND_API_KEY env var — config only, never a code change.
 */

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SentEmail extends EmailPayload {
  /** Resend message id, or a synthetic id in dry-run mode. */
  id: string;
  transport: "resend" | "dry-run";
  /**
   * Central Reply-To, stamped by the transport — never supplied by a
   * send site, so no surface can forget it (todo_7wDSF9XR).
   */
  replyTo: string;
}

export interface EmailTransport {
  send(payload: EmailPayload): Promise<SentEmail>;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Send pacing (todo_7hJOtHbW): Resend allows 10 requests per second, and
 * the nightly sweep's sequential await loop fires faster than that. Five
 * sends per second sits well under the limit with headroom for retries.
 */
export const SEND_MIN_INTERVAL_MS = 200;

/** Backoff for a 429 with no usable Retry-After header. */
export const RATE_LIMIT_BACKOFF_MS = 1_000;

/**
 * Pure parse of Resend's Retry-After hint (seconds). Anything absent or
 * unparseable falls back to the default backoff.
 */
export function retryAfterMsFromHeader(header: string | null): number {
  const seconds = header === null ? NaN : Number(header);
  return Number.isFinite(seconds) && seconds >= 0
    ? Math.ceil(seconds * 1000)
    : RATE_LIMIT_BACKOFF_MS;
}

/**
 * A 429 from Resend. Carries the parsed Retry-After hint so the one retry
 * waits exactly as long as the API asked, never longer.
 */
class RateLimitError extends Error {
  constructor(readonly retryAfterMs: number) {
    super(`resend rate limited (429, retry after ${retryAfterMs}ms)`);
    this.name = "RateLimitError";
  }
}

/**
 * Logs the payload and resolves. Used whenever RESEND_API_KEY is absent —
 * tests, local dev, and any pre-cutover deploy. Nothing leaves the box.
 */
export class DryRunTransport implements EmailTransport {
  readonly transport = "dry-run" as const;

  private readonly log: SentEmail[] = [];

  async send(payload: EmailPayload): Promise<SentEmail> {
    const sent: SentEmail = {
      ...payload,
      replyTo: EMAIL_REPLY_TO,
      id: `dry-${this.log.length + 1}`,
      transport: "dry-run",
    };
    this.log.push(sent);
    console.info(
      `[email:dry-run] to=${payload.to} subject="${payload.subject}"`,
    );
    return sent;
  }

  /** Everything sent this process lifetime — test assertions read this. */
  sent(): readonly SentEmail[] {
    return this.log;
  }
}

/**
 * Real Resend transport (spec Architecture §4). Built only when
 * RESEND_API_KEY is set; the key arrives from the environment and is
 * never committed or logged.
 */
export class ResendTransport implements EmailTransport {
  readonly transport = "resend" as const;

  constructor(
    private readonly apiKey: string,
    private readonly from: string = EMAIL_FROM,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = defaultSleep,
  ) {}

  async send(payload: EmailPayload): Promise<SentEmail> {
    try {
      return await this.attempt(payload);
    } catch (error) {
      // One 429 retry with the API's own backoff hint (todo_7hJOtHbW);
      // pacing above makes a second 429 rare. A second failure
      // propagates: the engine records it and moves on to the next
      // participant — the run never stops for one address.
      if (!(error instanceof RateLimitError)) throw error;
      await this.sleep(error.retryAfterMs);
      return this.attempt(payload);
    }
  }

  private async attempt(payload: EmailPayload): Promise<SentEmail> {
    const response = await this.fetchImpl(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: this.from,
          to: payload.to,
          subject: payload.subject,
          html: payload.html,
          text: payload.text,
          reply_to: EMAIL_REPLY_TO,
        }),
      },
    );
    if (!response.ok) {
      const detail = await response.text();
      if (response.status === 429) {
        throw new RateLimitError(
          retryAfterMsFromHeader(response.headers.get("retry-after")),
        );
      }
      throw new Error(
        `resend send failed (${response.status}): ${detail.slice(0, 200)}`,
      );
    }
    const body = (await response.json()) as { id?: string };
    return {
      ...payload,
      replyTo: EMAIL_REPLY_TO,
      id: body.id ?? "unknown",
      transport: "resend",
    };
  }
}

/**
 * Minimum-interval pacing wrapper (todo_7hJOtHbW). Guarantees a floor
 * between send starts on every path sharing the transport — the nightly
 * engine, the beginning-email safety net, magic links, invites — so no
 * caller has to know Resend's rate limit exists. The slot for the next
 * send is reserved before the current one completes, so a slow send
 * never erodes the floor for the one after it.
 */
export class PacedTransport implements EmailTransport {
  private nextSendAt: number | null = null;

  constructor(
    private readonly inner: EmailTransport,
    private readonly minIntervalMs: number = SEND_MIN_INTERVAL_MS,
    private readonly sleep: (ms: number) => Promise<void> = defaultSleep,
    private readonly clock: () => number = Date.now,
  ) {}

  async send(payload: EmailPayload): Promise<SentEmail> {
    if (this.nextSendAt !== null) {
      const wait = this.nextSendAt - this.clock();
      if (wait > 0) await this.sleep(wait);
    }
    this.nextSendAt =
      Math.max(this.clock(), this.nextSendAt ?? 0) + this.minIntervalMs;
    return this.inner.send(payload);
  }
}

/** Deck surface 14: the from-name Allie chose for the nightly emails. */
export const EMAIL_FROM = "13 Wishes, a gift from Allie <wishes@send.olivejuice.digital>";

/**
 * Replies must reach Allie's real inbox (todo_7wDSF9XR): the sending
 * subdomain has no MX records yet, so without a Reply-To every
 * participant reply bounces silently. Stamped by both transports in
 * send() — the single chokepoint every send path shares.
 */
export const EMAIL_REPLY_TO = "Allie Esslinger <allie.esslinger@gmail.com>";

/**
 * The one transport factory. RESEND_API_KEY present → Resend (paced);
 * absent → dry-run. Every send path in the app goes through here, so the
 * cutover really is an env var.
 */
export function transportFromEnv(): EmailTransport {
  const key = process.env.RESEND_API_KEY;
  if (key) return new PacedTransport(new ResendTransport(key));
  return new DryRunTransport();
}
