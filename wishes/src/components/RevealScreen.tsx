"use client";

import { useEffect, useRef, useState } from "react";
import { KEEPSAKE, REVEAL, keepsakeCreditLine } from "@/lib/copy";
import styles from "./RevealScreen.module.css";

interface RevealScreenProps {
  wish: string;
  burnedCount: number;
  onEmailCopy: () => void;
  /** The participant's first name — fills the share image's made-for
   *  credit (Dec 20 copy pass). Null/empty drops the made-for segment. */
  firstName?: string | null;
}

const KEEPSAKE_CSS_WIDTH = 480;
const KEEPSAKE_CSS_HEIGHT = 600;
/** Canvas backing store renders at 2× for retina (spec D4 test). */
const KEEPSAKE_SCALE = 2;

/**
 * Draws the keepsake: the wish typeset over the twelve-star sky.
 * Pure over a 2D context so tests can assert the 2× backing store.
 */
export function drawKeepsake(
  ctx: CanvasRenderingContext2D,
  wish: string,
  burnedCount: number,
  firstName: string | null = null,
): void {
  ctx.save();
  ctx.scale(KEEPSAKE_SCALE, KEEPSAKE_SCALE);

  // Sky gradient: night deep → night → lapis (surface only).
  const grad = ctx.createLinearGradient(0, 0, 0, KEEPSAKE_CSS_HEIGHT);
  grad.addColorStop(0, "#12121F");
  grad.addColorStop(0.55, "#1A1A2E");
  grad.addColorStop(1, "#26619C");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, KEEPSAKE_CSS_WIDTH, KEEPSAKE_CSS_HEIGHT);

  // Twelve stars, deterministic spread.
  ctx.fillStyle = "#D4AF37";
  ctx.textAlign = "center";
  for (let i = 0; i < burnedCount; i++) {
    const x = 40 + ((i * 67) % (KEEPSAKE_CSS_WIDTH - 80));
    const y = 40 + ((i * 41) % 180);
    ctx.font = "16px Georgia, serif";
    ctx.fillText("✦", x, y);
  }

  // The wish, wrapped, typeset over the sky. Allie's Dec 20 decision: the
  // kept wish renders in VIOLET INK — it is the intention for the person,
  // not a star yet. The twelve burned wishes above stay gold stars
  // (sent into the ether); violet = intention not yet planted. Same
  // violet token the on-screen headline uses (--reveal-accent, #7b5aa6).
  ctx.fillStyle = "#7b5aa6";
  ctx.font = "italic bold 24px Georgia, serif";
  const words = wish.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > KEEPSAKE_CSS_WIDTH - 80 && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  const startY = KEEPSAKE_CSS_HEIGHT / 2 - ((lines.length - 1) * 36) / 2;
  lines.forEach((l, i) => ctx.fillText(l, KEEPSAKE_CSS_WIDTH / 2, startY + i * 36));

  // Date + credit lines (the made-for credit, Dec 20 copy pass).
  ctx.fillStyle = "#D8DCE0";
  ctx.font = "14px Georgia, serif";
  ctx.fillText(KEEPSAKE.dateLine, KEEPSAKE_CSS_WIDTH / 2, KEEPSAKE_CSS_HEIGHT - 56);
  ctx.font = "11px Georgia, serif";
  ctx.fillText(
    keepsakeCreditLine(firstName),
    KEEPSAKE_CSS_WIDTH / 2,
    KEEPSAKE_CSS_HEIGHT - 32,
  );
  ctx.restore();
}

/**
 * Surface 9 + 10: the kept wish, revealed once, plus the keepsake image —
 * the wish typeset over the twelve-star sky, rendered at 2× for retina.
 */
export default function RevealScreen({
  wish,
  burnedCount,
  onEmailCopy,
  firstName = null,
}: RevealScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    drawKeepsake(ctx, wish, burnedCount, firstName);
  }, [wish, burnedCount, firstName]);

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "my-13th-wish.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <main className={styles.reveal}>
      {/* Dec 20 sweep (punch item 9, Moreno 12): the headline greets and the
          keepsake holds the words — the wish text appeared twice in one
          viewport before this change, and the screen reader heard it twice. */}
      {/* Allie's vision doc opens the screen with this greeting; the
          violet-ink headline below stays per her Dec 20 decision. */}
      <p className={styles.greeting}>{REVEAL.greeting}</p>
      <h1 className={styles.headline}>{REVEAL.headline}</h1>
      <p className={styles.invitation}>{REVEAL.invitation}</p>
      <canvas
        ref={canvasRef}
        className={styles.keepsake}
        width={KEEPSAKE_CSS_WIDTH * KEEPSAKE_SCALE}
        height={KEEPSAKE_CSS_HEIGHT * KEEPSAKE_SCALE}
        role="img"
        // The wish renders only here now (punch item 9): the accessible
        // name carries the words so a screen reader still reads the wish
        // — the canvas is the single source, visual and spoken.
        aria-label={`Your wish, in violet ink over the twelve-star sky: ${wish}`}
      />
      <div className={styles.actions}>
        <button type="button" className="btn-gold" onClick={download}>
          {REVEAL.saveAsImage}
        </button>
        <button
          type="button"
          className="btn-quiet"
          onClick={() => {
            onEmailCopy();
            setSent(true);
          }}
        >
          {REVEAL.emailMeACopy}
        </button>
      </div>
      {sent ? <p className={styles.invitation}>{REVEAL.emailConfirmation}</p> : null}
    </main>
  );
}
