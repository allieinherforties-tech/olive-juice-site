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
  ) {}

  async send(payload: EmailPayload): Promise<SentEmail> {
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
 * The one transport factory. RESEND_API_KEY present → Resend; absent →
 * dry-run. Every send path in the app goes through here, so the cutover
 * really is an env var.
 */
export function transportFromEnv(): EmailTransport {
  const key = process.env.RESEND_API_KEY;
  if (key) return new ResendTransport(key);
  return new DryRunTransport();
}
