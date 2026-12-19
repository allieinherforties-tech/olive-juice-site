import { NextResponse } from "next/server";
import { cityKeyFromGeo, type GeoHeaders } from "@/lib/skyline";

/**
 * Coarse city key from IP-derived geo headers (spec D5). Vercel's edge
 * resolves the requester's IP into `x-vercel-ip-*` headers before the request
 * reaches this handler: the raw IP never enters the app, is never logged, and
 * is never stored. The only value that leaves this endpoint is the coarse
 * city key; persistence happens at signup in the participant's `city_key`.
 */
export function GET(request: Request) {
  const geo: GeoHeaders = {
    city: request.headers.get("x-vercel-ip-city"),
    country: request.headers.get("x-vercel-ip-country"),
  };
  return NextResponse.json(
    { cityKey: cityKeyFromGeo(geo) },
    { headers: { "cache-control": "no-store" } },
  );
}
