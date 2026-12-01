import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { INQUIRY_EVENT_ENDPOINT, SITE } from "@/content/site";
import "./globals.css";

// Self-hosted at build time by next/font — no runtime request to Google.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} · ${SITE.tagline}`,
    template: `%s · ${SITE.name}`,
  },
  description: SITE.description,
  openGraph: {
    type: "website",
    siteName: SITE.name,
    url: SITE.url,
    title: `${SITE.name} · ${SITE.tagline}`,
    description: SITE.description,
    // Brand share card, 1200x630 (technical audit, finding 5). Replace public/og-card.webp
    // to update every page's social-share image.
    images: [{ url: "/og-card.webp", width: 1200, height: 630, alt: `${SITE.name}: ${SITE.tagline}` }],
  },
  twitter: {
    card: "summary_large_image",
    // Per-page metadata overrides this; the brand card is the fallback.
    images: ["/og-card.webp"],
  },
  // Feed auto-discovery. Pages that set their own `alternates` (all of them do)
  // replace this object wholesale — Next merges segments shallowly — so they
  // also spread FEED_ALTERNATE_TYPES; this entry covers any future page that
  // doesn't set its own alternates.
  alternates: {
    types: { "application/rss+xml": "/feed.xml" },
  },
  icons: {
    icon: [
      { url: "/heart.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "48x48" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`}>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        {/* Count-only booking analytics (rework spec S6), matching the quiz
            endpoint's privacy posture: a POST of { event }, no PII, no
            third-party script. Delegated inline listener so every "Book a
            call" link is covered on static pages that ship zero React. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `document.addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest('a[href="${SITE.bookingUrl}"]'):null;if(a){try{fetch(${JSON.stringify(
              INQUIRY_EVENT_ENDPOINT,
            )},{method:"POST",headers:{"Content-Type":"application/json"},body:'{"event":"booking_click"}',keepalive:true})}catch(_){}}});`,
          }}
        />
      </body>
    </html>
  );
}
