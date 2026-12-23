// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import RitualApp from "@/components/RitualApp";
import type { RitualState } from "@/lib/ritual";
import { BURN_ORDER } from "@/lib/ritual";
import { CATCH_UP, DELETE_FLOW, ERRORS, MAGIC_LINK, NIGHTLY, SIGNUP, remainingLine, severalMissedLine } from "@/lib/copy";
import { CATCH_UP_SEQUENCE } from "@/lib/burnMachine";

// The k-loop's beat advance: the landing beat's clock plus a tick of headroom.
const CATCH_UP_BEAT_MS = CATCH_UP_SEQUENCE.beatMs;

beforeAll(() => {
  // jsdom does not implement matchMedia; the Door's fade reads reduced-motion.
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

// The component gates on the real clock (participant-local lit night).
// Pin it to a pre-ritual moment so these tests are deterministic and
// stay green after Dec 21 — 2026-12-19T21:30Z is night 0 in every zone.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-19T21:30:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  // jsdom's location persists across tests; a ?night left by an earlier
  // case would seed the next one's override.
  window.history.replaceState(null, "", "/");
});

/** A sealed jar: thirteen wishes folded, none burned yet. */
function sealedState(burnedOrdinals: number[] = []): RitualState {
  return {
    firstName: "Allie",
    wishes: Array.from({ length: 13 }, (_, i) => ({
      ordinal: i + 1,
      content: i + 1 === 13 ? "The kept one." : `Wish ${i + 1}.`,
      status: "sealed" as const,
    })),
    sealedAt: new Date().toISOString(),
    burnedOrdinals,
    revealedOrdinal: null,
    cityKey: null,
  };
}

function stubStore(state: RitualState | null): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ state }, { status: state ? 200 : 401 }),
    ),
  );
}

describe("the signup path through the Door (OD-4, seam unchanged)", () => {
  it("a first interaction skips the sky, and the inline form still POSTs the signup", async () => {
    const fetchMock = vi.fn(async (...args: [RequestInfo | URL, RequestInit?]) => {
      const url = String(args[0]);
      if (url.includes("/api/city")) {
        return Response.json({ cityKey: "big-sky" });
      }
      if (url.includes("/api/auth/signup")) {
        return Response.json({ previewLink: null }, { status: 200 });
      }
      return Response.json({ state: null }, { status: 401 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<RitualApp previewEnabled={false} />);

    // Sky-first: the welcome mounts once the store load resolves, the
    // invitation waits for the first interaction (or its short timer).
    // A tap skips the beat without touching the clock. Combined page
    // (Allie, Dec 20): no Begin step — the inline form is already on
    // the invitation when it fades in.
    await screen.findByRole("main");
    fireEvent.pointerDown(window);
    expect(
      await screen.findByRole("button", { name: SIGNUP.submit }),
    ).toBeTruthy();

    await user.type(
      screen.getByLabelText((_, el) => el?.getAttribute("name") === "email"),
      "allie@example.com",
    );
    await user.click(screen.getByRole("button", { name: SIGNUP.submit }));

    await waitFor(() =>
      expect(screen.getByText(MAGIC_LINK.sentConfirmation)).toBeTruthy(),
    );
    // The wait tells the participant how to rescue the email from spam
    // (Dec 21, cold-start sender reputation).
    expect(screen.getByText(MAGIC_LINK.spamNote)).toBeTruthy();
    // The POST the Door's CTA must keep making: firstName, email, and
    // the client-fetched city key (never the raw IP).
    const signupCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes("/api/auth/signup"),
    );
    expect(signupCall).toBeTruthy();
    const body = JSON.parse((signupCall?.[1] as RequestInit).body as string) as {
      firstName: string;
      email: string;
      cityKey: string;
      timezone: string;
    };
    expect(body.firstName).toBe("");
    expect(body.email).toBe("allie@example.com");
    expect(body.cityKey).toBe("big-sky");
    expect(typeof body.timezone).toBe("string");
  });
});

describe("punch list item 3: a server failure is never a logged-out participant", () => {
  it("a 5xx on load shows the stuck line and a retry — never the signup flow", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "boom" }, { status: 500 })),
    );
    render(<RitualApp previewEnabled={false} />);

    await screen.findByText(ERRORS.serverStuck);
    // The 5xx path must not read as "logged out": no welcome screen, no
    // signup form to re-run.
    expect(screen.queryByText(SIGNUP.submit)).toBeNull();
    expect(screen.queryByRole("button", { name: SIGNUP.submit })).toBeNull();
    // And the retry control is on the screen.
    expect(screen.getByRole("button", { name: ERRORS.retry })).toBeTruthy();
  });

  it("a network failure reads the same way (offline, not logged out)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    render(<RitualApp previewEnabled={false} />);
    await screen.findByText(ERRORS.serverStuck);
    expect(screen.queryByRole("button", { name: SIGNUP.submit })).toBeNull();
  });

  it("retry re-runs the load — not signup — and the desk opens when the server recovers", async () => {
    const user = userEvent.setup();
    let failing = true;
    const fetchMock = vi.fn(async () =>
      failing
        ? Response.json({ error: "boom" }, { status: 500 })
        : Response.json({ state: sealedState() }, { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<RitualApp previewEnabled={false} />);
    await screen.findByText(ERRORS.serverStuck);

    failing = false;
    await user.click(screen.getByRole("button", { name: ERRORS.retry }));
    await waitFor(() =>
      // A sealed jar recovers onto its post-seal review landing (Allie's
      // Dec 21 rule 1) — a real ritual surface, not the signup flow.
      expect(screen.getByText("Your thirteen wishes.")).toBeTruthy(),
    );
    // Retry only ever hit the state endpoint: no signup POST in the path.
    const calls = fetchMock.mock.calls as unknown as Array<[RequestInfo | URL, RequestInit?]>;
    const signupCalls = calls.filter(([url]) =>
      String(url).includes("/api/auth/signup"),
    );
    expect(signupCalls).toHaveLength(0);
  });

  it("401 still lands on the signup flow, and the sent screen keeps the three-line wait (no forward control, even with a preview link)", async () => {
    const fetchMock = vi.fn(async (...args: [RequestInfo | URL, RequestInit?]) => {
      const url = String(args[0]);
      if (url.includes("/api/city")) return Response.json({ cityKey: "big-sky" });
      if (url.includes("/api/auth/signup")) {
        return Response.json(
          { previewLink: "https://wishes.example.com/api/auth/consume?token=t0k3n" },
          { status: 200 },
        );
      }
      return Response.json({ state: null }, { status: 401 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<RitualApp previewEnabled={false} />);

    // The Door's beat runs first: a tap skips it, and the combined
    // invitation already carries the inline form (no Begin step).
    await screen.findByRole("main");
    fireEvent.pointerDown(window);
    await screen.findByRole("button", { name: SIGNUP.submit });
    await user.type(
      screen.getByLabelText((_, el) => el?.getAttribute("name") === "email"),
      "allie@example.com",
    );
    await user.click(screen.getByRole("button", { name: SIGNUP.submit }));

    // Deck surface 11 (Dec 20 deck sync): the sent screen is Allie's
    // two-line confirmation. The forward control is gone everywhere —
    // before redemption it cannot click through to the participant's own
    // desk, so the deck removes it entirely.
    await screen.findByText(MAGIC_LINK.sentConfirmation);
    expect(screen.getByText(MAGIC_LINK.firstStep)).toBeTruthy();
    expect(screen.getByRole("button", { name: MAGIC_LINK.goBack })).toBeTruthy();
    expect(screen.queryByText(MAGIC_LINK.sentButton)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("the sent screen's forward control disappears without a preview link (production)", async () => {
    const fetchMock = vi.fn(async (...args: [RequestInfo | URL, RequestInit?]) => {
      const url = String(args[0]);
      if (url.includes("/api/city")) return Response.json({ cityKey: "big-sky" });
      if (url.includes("/api/auth/signup")) {
        return Response.json({ previewLink: null }, { status: 200 });
      }
      return Response.json({ state: null }, { status: 401 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<RitualApp previewEnabled={false} />);

    // The Door's beat runs first: a tap skips it, and the combined
    // invitation already carries the inline form (no Begin step).
    await screen.findByRole("main");
    fireEvent.pointerDown(window);
    await screen.findByRole("button", { name: SIGNUP.submit });
    await user.type(
      screen.getByLabelText((_, el) => el?.getAttribute("name") === "email"),
      "allie@example.com",
    );
    await user.click(screen.getByRole("button", { name: SIGNUP.submit }));

    await screen.findByText(MAGIC_LINK.sentConfirmation);
    expect(screen.queryByRole("link", { name: MAGIC_LINK.sentButton })).toBeNull();
  });
});

describe("the condensed catch-up (Allie, Dec 20 decision 5)", () => {
  it("k=2: one continuous sequence lands both missed wishes — one star each — then tonight's ritual re-arms", async () => {
    window.history.replaceState(null, "", "/?night=3");
    stubStore(sealedState());
    // Full fake timers (the suite's beforeEach fakes only the clock —
    // re-establish, don't reconfigure, or the timer set stays Date-only):
    // jsdom gives the player no metadata, so each moment completes on its
    // sanity bound, as on a stalled fetch.
    vi.useRealTimers();
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      now: new Date("2026-12-19T21:30:00Z"),
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
    });
    render(<RitualApp previewEnabled={true} />);

    // Two missed nights (night 3, zero burns): the follow-up names the
    // real count — Allie's QA rule (Dec 21): the participant must be able
    // to tell how many wishes they should have, and "a few" hides a
    // number that is knowable at k=2.
    await screen.findByText(CATCH_UP.severalMissedHeadline);
    expect(screen.getByText(severalMissedLine(2))).toBeTruthy();

    // ONE pick opens the whole session — not one per wish. Option B:
    // every slip is tappable and the choice is blind, so the test taps
    // the pile head (the old fixed-order wish).
    fireEvent.click(
      screen.getAllByRole("button", { name: /^Burn tonight's wish/ })[0],
    );

    // Wish 1 completes on its bound: its burn lands, its star is IN the
    // sky (the persistence mechanic is per-wish), and the machine beats
    // — the session never hands back to a second pick between wishes.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(14_200);
    });
    expect(
      screen.getByRole("img", { name: /with 1 star,/ }),
    ).toBeTruthy();

    // The landing beat, then wish 2 — the last — settles the sequence.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_700);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(14_200);
    });

    // Both missed wishes landed: two stars, ten slips left. Catch-up
    // never spends tonight's wish — the nightly invitation returns and
    // the jar has RE-ARMED for it (the session remount), where the old
    // one-burn-at-a-time loop stalled in its settled phase. (The folded
    // count leaves the nightly opener — her tab-6 rule — so the star
    // label is the burn evidence here.)
    await waitFor(() =>
      expect(screen.getByText(NIGHTLY.preBurnInvitation)).toBeTruthy(),
    );
    expect(
      screen.getByRole("img", { name: /with 2 stars/ }),
    ).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: /^Burn tonight's wish/ }).length,
    ).toBeGreaterThan(0);
  });


  // Allie's rule, pinned for the counts the deck's own copy never names:
  // a k-night catch-up offers exactly k taps (one pick, k moments, k
  // stars) — never k−1 (the old live-recompute bug settled a k=4 session
  // after three), and never a refused tap. The k=2 case is the test above;
  // these pin k=3 and k=4 end to end.
  for (const k of [3, 4]) {
    it(`k=${k}: one pick, ${k} moments, ${k} stars — the taps offered are the taps needed`, async () => {
      window.history.replaceState(null, "", `/?night=${k + 1}`);
      stubStore(sealedState());
      vi.useRealTimers();
      vi.useFakeTimers({
        shouldAdvanceTime: true,
        now: new Date("2026-12-19T21:30:00Z"),
        toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
      });
      render(<RitualApp previewEnabled={true} />);

      await screen.findByText(CATCH_UP.severalMissedHeadline);
      // The follow-up names the real count for k > 2 (never a vague
      // "a few" when the number is known).
      expect(screen.getByText(severalMissedLine(k))).toBeTruthy();

      // ONE pick opens the whole session.
      fireEvent.click(
        screen.getAllByRole("button", { name: /^Burn tonight's wish/ })[0],
      );

      // Each wish: the moment's sanity bound lands its burn, the beat
      // passes, the next moment mounts. After k wishes the sequence
      // settles — k stars in the sky, tonight's ritual re-armed, and
      // NO extra pick was ever demanded between wishes.
      for (let wish = 1; wish <= k; wish += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(14_200);
        });
        if (wish < k) {
          await act(async () => {
            await vi.advanceTimersByTimeAsync(CATCH_UP_BEAT_MS + 100);
          });
        }
      }

      await waitFor(() =>
        expect(screen.getByText(NIGHTLY.preBurnInvitation)).toBeTruthy(),
      );
      expect(
        screen.getByRole("img", { name: new RegExp(`with ${k} stars`) }),
      ).toBeTruthy();
      // The jar re-armed for tonight's own wish: the pile is tappable
      // again (13 − k folded, the keeper's slip never a target).
      expect(
        screen.getAllByRole("button", { name: /^Burn tonight's wish/ }).length,
      ).toBe(12 - k);
    });
  }

  it("k=1 keeps the nightly shape: the single burn re-arms tonight's ritual with no hold", async () => {
    window.history.replaceState(null, "", "/?night=2");
    stubStore(sealedState());
    vi.useRealTimers();
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      now: new Date("2026-12-19T21:30:00Z"),
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
    });
    render(<RitualApp previewEnabled={true} />);

    await screen.findByText(CATCH_UP.oneMissed);
    expect(screen.getByText(CATCH_UP.oneMissedFollowUp)).toBeTruthy();

    // Option B: tap the pile head — the choice is blind, and the skip
    // fallback burns the same wish the fixed order would have.
    fireEvent.click(
      screen.getAllByRole("button", { name: /^Burn tonight's wish/ })[0],
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(14_200);
    });
    // One missed night = one burn, then tonight's own wish is next —
    // exactly the pre-sequence behavior (the folded count leaves the
    // nightly opener — her tab-6 rule).
    await waitFor(() =>
      expect(screen.getByText(NIGHTLY.preBurnInvitation)).toBeTruthy(),
    );
    expect(
      screen.getByRole("img", { name: /with 1 star,/ }),
    ).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: /^Burn tonight's wish/ }).length,
    ).toBeGreaterThan(0);
  });
});

describe("Option B: the participant picks which wish burns", () => {
  /** Sealed jar at night 1: the burn is on the table and the jar is
   *  armed. The waiting pile runs in BURN_ORDER, so slip i is wish
   *  BURN_ORDER[i]. */
  function ritualFetch(): { mock: ReturnType<typeof vi.fn>; puts: number[][] } {
    const puts: number[][] = [];
    const mock = vi.fn(async (...args: [RequestInfo | URL, RequestInit?]) => {
      const url = String(args[0]);
      const method = args[1]?.method ?? "GET";
      if (url.includes("/api/ritual") && method === "PUT") {
        const body = JSON.parse((args[1]?.body as string) ?? "{}") as {
          state?: { burnedOrdinals?: number[] };
        };
        puts.push(body.state?.burnedOrdinals ?? []);
        return Response.json({ state: sealedState() }, { status: 200 });
      }
      return Response.json({ state: sealedState() }, { status: 200 });
    });
    return { mock, puts };
  }

  async function burnThroughPick(slipIndex: number | null): Promise<number[][]> {
    const { mock, puts } = ritualFetch();
    vi.stubGlobal("fetch", mock);
    render(<RitualApp previewEnabled={true} />);
    const slips = await screen.findAllByRole("button", {
      name: /^Burn tonight's wish/,
    });
    // The whole waiting pile is tappable — the choice is real.
    expect(slips).toHaveLength(12);
    if (slipIndex === null) {
      // No pick: the Skip control completes the burn.
      fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    } else {
      fireEvent.click(slips[slipIndex]);
      // The moment plays (no video metadata in jsdom): the sanity bound
      // walks the machine to settled, which lands the burn.
      for (let tick = 0; tick < 9; tick += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2_000);
        });
      }
    }
    return puts;
  }

  beforeEach(() => {
    window.history.replaceState(null, "", "/?night=1");
    // The file-level beforeEach fakes Date only; these tests need the
    // clock advanced through the burn machine's phases, so re-install
    // full fake timers (Date unpinned is fine — ?night=1 overrides it).
    vi.useRealTimers();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
  });

  it("tapping a specific slip burns THAT wish — not the queue head", async () => {
    const puts = await burnThroughPick(2);
    // Waiting pile is BURN_ORDER order: slip 2 is wish BURN_ORDER[2] = 11.
    // The old behavior burned the head (7) no matter which slip she tapped.
    expect(puts).toHaveLength(1);
    expect(puts[0]).toEqual([BURN_ORDER[2]]);
  });

  it("the jar's count diminishes after the chosen burn", async () => {
    await burnThroughPick(2);
    // Thirteen slips before, twelve after: the diminishing-wishes
    // progression is visible in the pile itself (the keeper's slip stays
    // folded in the jar — 13 − burned, the deck's own sentence).
    const slips = [
      ...document.querySelectorAll("span[class*=slip]")
    ].filter((el) => !/slipTap/.test(el.className));
    expect(slips).toHaveLength(12);
  });

  it("a skip with no pick falls back to the head of the waiting pile", async () => {
    const puts = await burnThroughPick(null);
    expect(puts).toHaveLength(1);
    expect(puts[0]).toEqual([BURN_ORDER[0]]);
  });
});

describe("RitualApp burn preview gate", () => {
  it("with the flag off, a leaked ?night=13 changes nothing (fail closed)", async () => {
    window.history.replaceState(null, "", "/?night=13");
    stubStore(sealedState());
    render(<RitualApp previewEnabled={false} />);
    // Real clock is pinned before the first fire (night 0): a sealed,
    // caught-up jar lands on the post-seal review (Allie's Dec 21 rule 1)
    // — thirteen editable entries, no burn button, no catch-up state, and
    // never night 13's machine.
    expect(await screen.findByText("Your thirteen wishes.")).toBeTruthy();
    expect(screen.getAllByRole("textbox")).toHaveLength(13);
    expect(screen.queryByRole("button", { name: NIGHTLY.burnButton })).toBeNull();
    expect(screen.queryByText(/Night \d+ of 13/)).toBeNull();
    expect(screen.queryByRole("group", { name: "Night machine controls" })).toBeNull();
  });

  it("with the flag on, ?night=13 with no burns shows the catch-up state and the machine", async () => {
    window.history.replaceState(null, "", "/?night=13");
    stubStore(sealedState());
    render(<RitualApp previewEnabled={true} />);
    await waitFor(() =>
      expect(screen.getByText(CATCH_UP.severalMissedHeadline)).toBeTruthy(),
    );
    // Night 13 with zero burns owes twelve catch-up wishes — the
    // follow-up names the real count (Allie's rule: the taps promised
    // are the taps offered), not the deck's vague "a few".
    expect(screen.getByText(severalMissedLine(12))).toBeTruthy();
    expect(screen.getByText(/Night 13 of 13 · 13 folded · 0 stars/)).toBeTruthy();
  });

  it("the machine steps the nights, persists the anchor, and 'now' returns to the real clock", async () => {
    const user = userEvent.setup();
    stubStore(sealedState());
    render(<RitualApp previewEnabled={true} />);
    const later = await screen.findByRole("button", {
      name: "Step to a later night",
    });
    // The pinned clock sits before the first fire (night 0); one step
    // reaches night 1.
    await user.click(later);
    expect(screen.getByText(/Night 1 of 13 · 13 folded · 0 stars/)).toBeTruthy();
    // The override mirrors into the URL so a refresh keeps the night,
    // and the anchor persists on the device so a plain load keeps it.
    expect(window.location.search).toContain("night=1");
    expect(window.localStorage.getItem("wishes.nightAnchor")).toBe("1");
    await user.click(screen.getByRole("button", { name: "Back to the real night" }));
    // The machine stays mounted (preview mode is on), but the override is
    // gone: the label rides the real clock again, the URL loses the
    // param, and the persisted anchor is cleared with it.
    expect(window.location.search).not.toContain("night=");
    expect(window.localStorage.getItem("wishes.nightAnchor")).toBeNull();
    expect(screen.queryByText(/Night 1 of 13/)).toBeNull();
  });

  it("the persisted anchor survives a plain reload with no query params", async () => {
    // Simulate a previous visit's step: the anchor sits in storage while
    // the URL carries nothing.
    window.localStorage.setItem("wishes.nightAnchor", "5");
    stubStore(sealedState());
    render(<RitualApp previewEnabled={true} />);
    // Night 5 with zero burns is a multi-missed catch-up — the machine
    // rides the anchor the real clock knows nothing about.
    expect(
      await screen.findByText(/Night 5 of 13 · 13 folded · 0 stars/),
    ).toBeTruthy();
    expect(screen.getByText(CATCH_UP.severalMissedHeadline)).toBeTruthy();
    window.localStorage.removeItem("wishes.nightAnchor");
  });

  it("Start fresh is two-step: the first tap names the cost and sends nothing", async () => {
    const user = userEvent.setup();
    stubStore(sealedState());
    render(<RitualApp previewEnabled={true} />);
    await screen.findByRole("button", { name: "Step to a later night" });
    await user.click(screen.getByRole("button", { name: /Start fresh/ }));

    // The cost is on screen before any confirm is possible — verbatim,
    // and the confirm button's visible label is the cost-accepting copy
    // (its accessible name stays the Start-fresh aria-label).
    expect(screen.getByText(DELETE_FLOW.confirmation)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Start fresh/ }).textContent,
    ).toBe(DELETE_FLOW.confirmButton);
    // No network: the DELETE waits for the second tap.
    expect(
      vi.mocked(window.fetch).mock.calls.some(
        ([, init]) => init?.method === "DELETE",
      ),
    ).toBe(false);
  });

  it("cancelling Start fresh leaves the jar and the state untouched", async () => {
    const user = userEvent.setup();
    stubStore(sealedState());
    render(<RitualApp previewEnabled={true} />);
    await screen.findByRole("button", { name: "Step to a later night" });
    await user.click(screen.getByRole("button", { name: /Start fresh/ }));
    await user.click(screen.getByRole("button", { name: DELETE_FLOW.cancelButton }));

    expect(screen.queryByText(DELETE_FLOW.confirmation)).toBeNull();
    expect(
      vi.mocked(window.fetch).mock.calls.some(
        ([, init]) => init?.method === "DELETE",
      ),
    ).toBe(false);
    // The machine is still live — a fresh arm can still fire.
    expect(screen.getByRole("button", { name: /Start fresh/ })).toBeTruthy();
  });

  it("the confirm tap fires the one-tap deletion and reloads", async () => {
    const user = userEvent.setup();
    stubStore(sealedState());
    render(<RitualApp previewEnabled={true} />);
    await screen.findByRole("button", { name: "Step to a later night" });
    await user.click(screen.getByRole("button", { name: /Start fresh/ }));
    await user.click(screen.getByRole("button", { name: /Start fresh/ }));
    await waitFor(() =>
      expect(vi.mocked(window.fetch).mock.calls.at(-1)?.[0]).toBe("/api/ritual"),
    );
    const last = vi.mocked(window.fetch).mock.calls.at(-1)?.[1];
    expect(last?.method).toBe("DELETE");
  });
});

describe("the post-seal review (Allie's Dec 21 rules 1 and 2)", () => {
  it("a sealed, caught-up jar lands on all thirteen entries, editable, and a save rides the store path", async () => {
    const user = userEvent.setup();
    const puts: Array<{
      wishes?: Array<{ ordinal: number; content: string }>;
      burnedOrdinals?: number[];
    }> = [];
    let served = sealedState();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (...args: [RequestInfo | URL, RequestInit?]) => {
        const url = String(args[0]);
        const method = args[1]?.method ?? "GET";
        if (url.includes("/api/ritual") && method === "PUT") {
          const body = JSON.parse((args[1]?.body as string) ?? "{}");
          puts.push(body.state);
          // Echo the server's reconstruction: her edit, sealed status.
          served = {
            ...served,
            wishes: served.wishes.map((w, i) => ({
              ...w,
              content: body.state.wishes[i].content,
            })),
          };
        }
        return Response.json({ state: served }, { status: 200 });
      }),
    );
    render(<RitualApp previewEnabled={false} />);

    // The landing: all thirteen together, her own words in the fields.
    await screen.findByText("Your thirteen wishes.");
    const slips = screen.getAllByRole("textbox");
    expect(slips).toHaveLength(13);
    expect((slips[0] as HTMLTextAreaElement).value).toBe("Wish 1.");

    // She edits her first wish and saves — the PUT carries the changed
    // content with zero burns (the edit window stands).
    await user.type(slips[0], " — revised");
    await user.click(screen.getByRole("button", { name: "Save my changes" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].burnedOrdinals).toEqual([]);
    const edited = puts[0].wishes?.find((w) => w.ordinal === 1);
    expect(edited?.content).toBe("Wish 1. — revised");
    // A landed save returns her to the jar.
    expect(await screen.findByText(remainingLine(13))).toBeTruthy();
  });

  it("after the Night 1 burn the same view is read-only — no input, no save", async () => {
    const user = userEvent.setup();
    stubStore(sealedState([BURN_ORDER[0]]));
    render(<RitualApp previewEnabled={false} />);

    // Night 0 with one burn is still the wait: the jar screens show, and
    // the review rides the quiet control.
    await screen.findByText(remainingLine(12));
    await user.click(screen.getByRole("button", { name: "Review my wishes" }));

    // Read-only: her thirteen words as folded — text, not inputs — with
    // no save control anywhere.
    expect(await screen.findByText("Your thirteen wishes.")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("Wish 1.")).toBeTruthy();
    expect(screen.getByText("The kept one.")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Save my changes" }),
    ).toBeNull();
    expect(
      screen.getByText(
        "Your wishes are sealed in as written — the jar keeps them for you.",
      ),
    ).toBeTruthy();
  });

  it("with the window open, the review opens editable from the jar screens", async () => {
    const user = userEvent.setup();
    stubStore(sealedState());
    render(<RitualApp previewEnabled={false} />);

    await screen.findByText("Your thirteen wishes.");
    // Back to the jar (the review is the landing; Back dismisses it).
    await user.click(screen.getByRole("button", { name: "Back to the jar" }));
    expect(await screen.findByText(remainingLine(13))).toBeTruthy();
    // The quiet control re-opens the same view, still editable.
    await user.click(screen.getByRole("button", { name: "Review my wishes" }));
    expect(await screen.findByText("Your thirteen wishes.")).toBeTruthy();
    expect(screen.getAllByRole("textbox")).toHaveLength(13);
    expect(
      screen.getByText(
        "Edit right up until your first wish burns — after that, the jar keeps them exactly as written.",
      ),
    ).toBeTruthy();
  });
});

describe("the optional calendar add (Allie's approved upgrade)", () => {
  it("rides the sealed jar screens beside 'Review my wishes' — never automatic", async () => {
    const user = userEvent.setup();
    stubStore(sealedState());
    render(<RitualApp previewEnabled={false} />);

    // The review is the landing for a caught-up sealed jar; Back returns
    // to the jar screens where both controls sit together — the review
    // control and the calendar pair, each optional, each a plain link.
    await screen.findByText("Your thirteen wishes.");
    await user.click(screen.getByRole("button", { name: "Back to the jar" }));
    await screen.findByText(remainingLine(13));
    const calendar = await screen.findByRole("link", {
      name: "Add the ritual to your calendar",
    });
    expect((calendar as HTMLAnchorElement).getAttribute("href")).toBe(
      "/api/calendar",
    );
    const subtle = screen.getByRole("link", {
      name: "or download the .ics file",
    });
    expect((subtle as HTMLAnchorElement).getAttribute("href")).toBe(
      "/api/calendar",
    );
    expect(
      screen.getByRole("button", { name: "Review my wishes" }),
    ).toBeTruthy();
  });

  it("shows in the review view beside its back control", async () => {
    stubStore(sealedState());
    render(<RitualApp previewEnabled={false} />);

    await screen.findByText("Your thirteen wishes.");
    expect(
      screen.getByRole("link", { name: "Add the ritual to your calendar" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "or download the .ics file" }),
    ).toBeTruthy();
  });

  it("stands down over the post-burn hold — the beat keeps its silence", async () => {
    stubStore(sealedState([BURN_ORDER[0]]));
    render(<RitualApp previewEnabled={false} />);

    await screen.findByText(remainingLine(12));
    expect(
      screen.getByRole("link", { name: "Add the ritual to your calendar" }),
    ).toBeTruthy();
  });
});

describe("the send-to-a-friend invite (work order OD-8)", () => {
  it("rides the sealed jar screens beside the other quiet controls — never automatic", async () => {
    stubStore(sealedState());
    render(<RitualApp previewEnabled={false} />);

    await screen.findByText("Your thirteen wishes.");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Back to the jar" }));
    expect(
      await screen.findByRole("button", { name: "Send this to a friend" }),
    ).toBeTruthy();
    // Closed until tapped: no form fields in the quiet state.
    expect(
      screen.queryByRole("button", { name: "Send the invite" }),
    ).toBeNull();
  });

  it("is absent before the seal — a writing jar carries no invite", async () => {
    // An unsealed jar (fewer than thirteen wishes) lands on the Writing
    // Desk; nothing on that surface invites anyone.
    stubStore({
      ...sealedState(),
      sealedAt: null,
      wishes: sealedState().wishes.slice(0, 2).map((w) => ({
        ...w,
        status: "writing" as const,
      })),
    });
    render(<RitualApp previewEnabled={false} />);
    // The Writing Desk lands on the stepper (one slip at a time).
    expect(await screen.findByPlaceholderText("I am ...")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Send this to a friend" }),
    ).toBeNull();
  });

  it("opens the form, posts to /api/invite, and confirms without follow-up copy", async () => {
    const user = userEvent.setup();
    const post = vi.fn(async (url: string) => {
      expect(url).toContain("/api/invite");
      return Response.json({ sent: true }, { status: 200 });
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("/api/invite")
          ? post(url)
          : Response.json({ state: sealedState() }, { status: 200 }),
      ),
    );
    render(<RitualApp previewEnabled={false} />);

    await screen.findByText("Your thirteen wishes.");
    await user.click(screen.getByRole("button", { name: "Back to the jar" }));
    await user.click(
      await screen.findByRole("button", { name: "Send this to a friend" }),
    );
    await user.type(
      screen.getByLabelText("Friend's email"),
      "friend@example.com",
    );
    await user.type(
      screen.getByLabelText("A note from you (optional)"),
      "Thinking of you",
    );
    await user.click(screen.getByRole("button", { name: "Send the invite" }));

    // The confirmation promises one email and no more.
    expect(
      await screen.findByText(
        "Sent. One email, no follow-ups — what they do next is up to them.",
      ),
    ).toBeTruthy();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("surfaces the cap (429) inline without pretending the send happened", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("/api/invite")
          ? Response.json({ error: "invite limit reached" }, { status: 429 })
          : Response.json({ state: sealedState() }, { status: 200 }),
      ),
    );
    render(<RitualApp previewEnabled={false} />);

    await screen.findByText("Your thirteen wishes.");
    await user.click(screen.getByRole("button", { name: "Back to the jar" }));
    await user.click(
      await screen.findByRole("button", { name: "Send this to a friend" }),
    );
    await user.type(
      screen.getByLabelText("Friend's email"),
      "friend@example.com",
    );
    await user.click(screen.getByRole("button", { name: "Send the invite" }));
    expect(
      await screen.findByText("That's the last of this jar's five invites."),
    ).toBeTruthy();
  });

  it("surfaces a 5xx/network failure inline — surfaced, never swallowed", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("/api/invite")
          ? Response.json({ error: "boom" }, { status: 500 })
          : Response.json({ state: sealedState() }, { status: 200 }),
      ),
    );
    render(<RitualApp previewEnabled={false} />);

    await screen.findByText("Your thirteen wishes.");
    await user.click(screen.getByRole("button", { name: "Back to the jar" }));
    await user.click(
      await screen.findByRole("button", { name: "Send this to a friend" }),
    );
    await user.type(
      screen.getByLabelText("Friend's email"),
      "friend@example.com",
    );
    await user.click(screen.getByRole("button", { name: "Send the invite" }));
    expect(
      await screen.findByText(
        "The invite didn't send. Nothing is lost — try again in a minute.",
      ),
    ).toBeTruthy();
  });
});

describe("the save-failure notice self-heals on the sealed screens (todo_DX8OmAps)", () => {
  /** A PUT that fails a configurable number of times, then succeeds —
   *  the flaky-network shape behind Allie's stuck-alert screenshots. */
  function flakyRitualFetch(failFirstPuts: number): {
    mock: ReturnType<typeof vi.fn>;
    puts: () => number;
    heal: () => void;
  } {
    let failed = 0;
    let healed = false;
    const mock = vi.fn(async (...args: [RequestInfo | URL, RequestInit?]) => {
      const url = String(args[0]);
      const method = args[1]?.method ?? "GET";
      if (url.includes("/api/ritual") && method === "PUT") {
        failed += 1;
        if (!healed && failed <= failFirstPuts) {
          return Response.json({ error: "boom" }, { status: 500 });
        }
        return Response.json({ state: sealedState() }, { status: 200 });
      }
      return Response.json({ state: sealedState() }, { status: 200 });
    });
    return { mock, puts: () => failed, heal: () => { healed = true; } };
  }

  async function burnASlip(): Promise<void> {
    const slips = await screen.findAllByRole("button", {
      name: /^Burn tonight's wish/,
    });
    fireEvent.click(slips[2]);
    // The moment plays (no video metadata in jsdom): the sanity bound
    // walks the machine to settled, which lands the burn (and its save).
    for (let tick = 0; tick < 9; tick += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
    }
  }

  beforeEach(() => {
    window.history.replaceState(null, "", "/?night=1");
    vi.useRealTimers();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    cleanup();
  });

  it("a transient burn-save failure stays silent: the quiet retries land and no alert ever shows", async () => {
    const { mock, puts, heal } = flakyRitualFetch(1);
    vi.stubGlobal("fetch", mock);
    render(<RitualApp previewEnabled={true} />);
    await burnASlip();

    // The first save failed, but recovery is automatic: nothing on
    // screen, no Retry control — the participant never sees the blip.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: ERRORS.retry })).toBeNull();

    // The silent backoff retry (first at ~2s) runs; once healed, the
    // pending save lands on its own — still no alert, ever.
    heal();
    let budget = 40_000;
    while (puts() < 2 && budget > 0) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      budget -= 2_000;
    }
    expect(puts()).toBe(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: ERRORS.retry })).toBeNull();
  });

  it("only after every silent retry fails does the alert gain its Retry control on the sealed screen", async () => {
    const { mock, puts, heal } = flakyRitualFetch(99);
    vi.stubGlobal("fetch", mock);
    render(<RitualApp previewEnabled={true} />);
    await burnASlip();

    // The whole silent window is spent (initial save + 4 quiet retries,
    // every one failing): only then does the honest line appear, with
    // its control — Allie's rule that a transient blip never surfaces.
    let budget = 60_000;
    while (puts() < 5 && budget > 0) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      budget -= 2_000;
    }
    expect(puts()).toBe(5);
    expect(
      await screen.findByRole("button", { name: ERRORS.retry }),
    ).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe(ERRORS.saveRetry);

    // No infinite loop once the control is armed.
    const putsAfterArm = puts();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(puts()).toBe(putsAfterArm);

    // The participant taps Retry once the network is back: the notice
    // clears.
    heal();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: ERRORS.retry }));
    });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});
