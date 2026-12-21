// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import CalendarAdd from "@/components/CalendarAdd";

/**
 * CalendarAdd tests (OD-9): the sealed screens' download pair carries the
 * participant's calendar token on BOTH links — the in-app webview that
 * broke the session-cookie link shares no cookies, so the href itself
 * must hold the key. Null keeps the session-cookie href (the route's
 * friendly fallback catches any failure either way).
 */

afterEach(cleanup);

describe("CalendarAdd", () => {
  it("tokenizes both download links", () => {
    render(<CalendarAdd token="cal-token-abc" />);
    const expected = `/api/calendar?token=${encodeURIComponent("cal-token-abc")}`;
    for (const link of screen.getAllByRole("link")) {
      expect(link.getAttribute("href")).toBe(expected);
      expect(link.getAttribute("download")).toBe("13-wishes.ics");
    }
  });

  it("encodes a token with URL-hostile characters", () => {
    render(<CalendarAdd token="a/b+c=d" />);
    for (const link of screen.getAllByRole("link")) {
      expect(link.getAttribute("href")).toBe(
        `/api/calendar?token=${encodeURIComponent("a/b+c=d")}`,
      );
    }
  });

  it("keeps the session-cookie href when no token exists", () => {
    render(<CalendarAdd token={null} />);
    for (const link of screen.getAllByRole("link")) {
      expect(link.getAttribute("href")).toBe("/api/calendar");
      expect(link.getAttribute("download")).toBe("13-wishes.ics");
    }
  });
});
