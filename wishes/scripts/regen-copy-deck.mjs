/**
 * Regenerate tests/fixtures/copy-deck.json from the live Copy Deck
 * workbook (wb_pDW9VH6S / sh_uNhlflEW) via the `obvious` CLI.
 *
 * Preserves curated `resolvedFrom` provenance for rows whose
 * (surface, element) still exists in the sheet.
 *
 * Usage: node scripts/regen-copy-deck.mjs   (run from wishes/)
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const fileURL = path.resolve(process.argv[2] ?? "tests/fixtures/copy-deck.json");

const raw = execFileSync("obvious", [
  "workbooks",
  "query",
  "--workbookId=wb_pDW9VH6S",
  `--sql=SELECT rowid, Surface, Element, Copy, "With-name variant" AS withName, Notes FROM 'sh_uNhlflEW' ORDER BY rowid`,
  "--rowLimit=200",
]).toString();

const payload = JSON.parse(raw);
const rows = (payload.data ?? payload).rows;
if (!Array.isArray(rows) || rows.length === 0) {
  throw new Error(`unexpected query payload: ${raw.slice(0, 200)}`);
}

const previous = JSON.parse(readFileSync(fileURL, "utf8"));
const previousResolved = new Map(
  previous.map((r) => [`${r.surface}\u0000${r.element}`, r.resolvedFrom]),
);

const fixture = rows.map((r) => {
  const row = {
    surface: r.Surface,
    element: r.Element,
    copy: r.Copy,
    withName: r.withName ?? null,
    notes: r.Notes ?? null,
  };
  const resolved = previousResolved.get(`${r.Surface}\u0000${r.Element}`);
  if (resolved) row.resolvedFrom = resolved;
  return row;
});

writeFileSync(fileURL, JSON.stringify(fixture, null, 2) + "\n");
console.log(`wrote ${fixture.length} rows to ${fileURL}`);
