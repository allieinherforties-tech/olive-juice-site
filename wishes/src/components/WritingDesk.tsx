"use client";

import { useState } from "react";
import { WRITING } from "@/lib/copy";
import { NIGHT_COUNT } from "@/lib/nights";
import styles from "./WritingDesk.module.css";

interface WritingDeskProps {
  initial: string[];
  onSave: (wishes: string[]) => void;
}

/**
 * Surface 4: thirteen numbered slips, journaling not form-filling. Editable
 * until the bowl seals at the first burn — the parent gates this screen on
 * `sealedAt`, so no edit path exists after sealing.
 */
export default function WritingDesk({ initial, onSave }: WritingDeskProps) {
  const [wishes, setWishes] = useState<string[]>(
    initial.length === NIGHT_COUNT ? initial : Array(NIGHT_COUNT).fill(""),
  );

  const complete = wishes.every((w) => w.trim().length > 0);

  return (
    <main className={styles.desk}>
      <h1 className={styles.title}>{WRITING.title}</h1>
      <p className={styles.guidance}>{WRITING.guidance}</p>
      <div className={styles.slips}>
        {wishes.map((wish, i) => (
          <div key={i} className={styles.slipRow}>
            <span className={styles.number} aria-hidden="true">
              {i + 1}
            </span>
            <textarea
              className={styles.textarea}
              aria-label={`Wish ${i + 1} of ${NIGHT_COUNT}`}
              placeholder={WRITING.slipPlaceholder}
              rows={2}
              value={wish}
              onChange={(e) =>
                setWishes((prev) =>
                  prev.map((w, j) => (j === i ? e.target.value : w)),
                )
              }
            />
          </div>
        ))}
      </div>
      <button
        type="button"
        className="btn-gold"
        disabled={!complete}
        onClick={() => onSave(wishes.map((w) => w.trim()))}
      >
        {WRITING.save}
      </button>
      <p className={styles.notice}>{WRITING.editNotice}</p>
    </main>
  );
}
