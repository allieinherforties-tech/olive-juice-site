import type { WishStore } from "@/lib/db/store";
import { renderMagicLinkEmail, type TemplateLinks } from "./templates";
import { createDeepLinkToken, createUnsubscribeToken } from "./tokens";
import type { EmailTransport } from "./transport";

/**
 * The magic-link fallback's send path (spec D6): the one-field screen's
 * "Send my key" button. Gated by SENDING_ENABLED like every send path —
 * a disabled deployment resolves without sending and without revealing
 * whether the email is registered.
 */

export interface MagicLinkResult {
  /** True only when a key email actually went out. */
  sent: boolean;
}

export async function sendMagicLinkEmail(deps: {
  store: WishStore;
  transport: EmailTransport;
  baseUrl: string;
  email: string;
  now?: Date;
}): Promise<MagicLinkResult> {
  // THE GATE. Ships false; nothing sends while it is false.
  if (process.env.SENDING_ENABLED !== "true") {
    return { sent: false };
  }

  const participant = await deps.store.getParticipantByEmail(deps.email);
  if (!participant) {
    // Unknown email: resolve identically so the endpoint can't be used to
    // probe which addresses are registered.
    return { sent: false };
  }

  const now = deps.now ?? new Date();
  const links: TemplateLinks = {
    baseUrl: deps.baseUrl,
    deepLinkToken: createDeepLinkToken(
      { participantId: participant.id, night: 0 },
      now,
    ),
    unsubscribeToken: createUnsubscribeToken(participant.id),
  };
  const rendered = renderMagicLinkEmail({ links });
  await deps.transport.send({
    to: participant.email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
  return { sent: true };
}
