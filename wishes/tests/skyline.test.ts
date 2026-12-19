import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fetchCityKey } from "@/lib/cityClient";
import {
  BIG_SKY,
  SKYLINES,
  cityKeyForIp,
  cityKeyFromGeo,
  resolveSkyline,
  starSeed,
} from "@/lib/skyline";

/**
 * City resolution (spec D5): coarse city key from IP-derived geo headers,
 * Big Sky fallback for unknown or missing locations, city-keyed star field —
 * and the privacy invariant that the raw IP is never persisted or logged.
 */

describe("resolveSkyline", () => {
  it("resolves a known city key to its skyline", () => {
    const nyc = resolveSkyline("us-new-york");
    expect(nyc.label).toBe("New York City");
    // NYC is a landmark row now (OD-3): its view is the SVG layer, not bars.
    expect(nyc.landmarks).toBeDefined();
    expect(nyc.landmarks!.paths.length).toBeGreaterThan(0);
  });

  it("falls back to Big Sky for an unknown key, null, and undefined", () => {
    for (const key of ["us-nowhere", "us-nyc ", "", null, undefined]) {
      expect(resolveSkyline(key)).toBe(BIG_SKY);
    }
  });

  it("resolves the Catskills region's villages to the one mountain view (Allie, Dec 19)", () => {
    // The canonical key and every listed locale ride the same row.
    for (const key of [
      "us-catskills",
      "us-woodstock",
      "us-phoenicia",
      "us-margaretville",
      "us-hunter",
      "us-windham",
      "us-kingston",
      "us-new-paltz",
      "us-delhi",
      "us-cooperstown",
      "us-lake-placid",
    ]) {
      const view = resolveSkyline(key);
      expect(view.id).toBe("us-catskills");
      expect(view.label).toBe("The Catskills, New York");
      expect(view.landmarks).toBeDefined();
    }
  });

  it("resolves the San Francisco Bay Area's locales to the city view (Allie, Dec 19)", () => {
    for (const key of [
      "us-san-francisco",
      "us-oakland",
      "us-berkeley",
      "us-sausalito",
      "us-san-jose",
      "us-palo-alto",
    ]) {
      const view = resolveSkyline(key);
      expect(view.id).toBe("us-san-francisco");
      expect(view.landmarks).toBeDefined();
      // The city's key upgraded from the plain bars to the landmark view.
      expect(view.silhouette).toEqual([]);
    }
  });

  it("keeps unlisted cities on their own rows — region lists do not swallow them", () => {
    // A Bay Area-adjacent key that is NOT in the region list keeps the
    // fallback; the region match is an explicit list, not a prefix.
    expect(resolveSkyline("us-sacramento").id).toBe("us-sacramento");
    expect(resolveSkyline("us-santa-cruz")).toBe(BIG_SKY);
  });

  it("keeps Big Sky wide open — no silhouette", () => {
    expect(BIG_SKY.silhouette).toEqual([]);
  });
});

describe("cityKeyFromGeo (the shipped resolution path)", () => {
  it("derives a coarse city key from IP-derived geo headers", () => {
    expect(
      cityKeyFromGeo({ city: "New York", country: "US" }),
    ).toBe("us-new-york");
  });

  it("decodes the edge's URL-encoded city header", () => {
    expect(
      cityKeyFromGeo({ city: "San%20Francisco", country: "US" }),
    ).toBe("us-san-francisco");
  });

  it("strips diacritics so keys stay ASCII", () => {
    expect(cityKeyFromGeo({ city: "München", country: "DE" })).toBe(
      "de-munchen",
    );
  });

  it("resolves a missing header to Big Sky (the unknown-IP fallback)", () => {
    for (const geo of [{}, { city: "Denver" }, { country: "US" }]) {
      expect(cityKeyFromGeo(geo)).toBe(BIG_SKY.id);
    }
  });
});

describe("cityKeyForIp (the lookup-provider seam)", () => {
  it("maps a known IP through the lookup", () => {
    const lookup = (ip: string) => (ip === "203.0.113.7" ? "us-seattle" : null);
    expect(cityKeyForIp("203.0.113.7", lookup)).toBe("us-seattle");
  });

  it("resolves an unknown IP to Big Sky", () => {
    const lookup = () => null;
    expect(cityKeyForIp("198.51.100.42", lookup)).toBe(BIG_SKY.id);
  });

  it("resolves a missing IP to Big Sky without consulting the lookup", () => {
    const lookup = vi.fn(() => "us-boston");
    expect(cityKeyForIp(null, lookup)).toBe(BIG_SKY.id);
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe("star field seeding", () => {
  it("is deterministic per city key", () => {
    expect(starSeed("us-chicago")).toBe(starSeed("us-chicago"));
  });

  it("differs across cities", () => {
    const seeds = SKYLINES.map((s) => starSeed(s.id));
    expect(new Set(seeds).size).toBe(SKYLINES.length);
  });
});

describe("fetchCityKey client fallback", () => {
  it("falls back to Big Sky when the endpoint fails", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 500 }));
    try {
      await expect(fetchCityKey()).resolves.toBe(BIG_SKY.id);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("falls back to Big Sky when the response is malformed", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => new Response("not json"));
    try {
      await expect(fetchCityKey()).resolves.toBe(BIG_SKY.id);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("no raw IP persisted (spec D5 privacy invariant)", () => {
  const src = (rel: string) =>
    readFileSync(join(import.meta.dirname, "..", rel), "utf8");

  it("declares no IP column anywhere in the schema", () => {
    const dir = join(import.meta.dirname, "..", "supabase", "migrations");
    for (const file of readdirSync(dir)) {
      const sql = readFileSync(join(dir, file), "utf8");
      expect(sql, `${file} declares an ip column`).not.toMatch(
        /\bip(_address)?\s+text|\bip(_address)?\s+inet|\bip(_address)?\s+uuid/i,
      );
    }
  });

  it("keeps city_key as the participants table's only location data", () => {
    const sql = src("supabase/migrations/0002_schema.sql");
    expect(sql).toMatch(/city_key text not null/);
    expect(sql).not.toMatch(/\blat|\blong|coords|geo_point/i);
  });

  it("never reads a raw-IP header or logs one in the resolution path", () => {
    for (const file of [
      "src/app/api/city/route.ts",
      "src/lib/skyline.ts",
      "src/lib/cityClient.ts",
    ]) {
      const code = src(file);
      // The raw IP never enters the app: no forwarded-for reads, no logging
      // of anything ip-shaped, no persistence calls in the resolver.
      expect(code, `${file} reads a raw-IP header`).not.toMatch(
        /x-forwarded-for|remoteAddress|\bsocket\b/i,
      );
      expect(code, `${file} logs an ip`).not.toMatch(
        /console\.[a-z]+\([^)]*\bip\b/i,
      );
      expect(code, `${file} writes to storage`).not.toMatch(
        /insert|update\s|localStorage|\.save\(/i,
      );
    }
  });
});
