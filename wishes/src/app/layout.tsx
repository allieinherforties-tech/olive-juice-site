import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "13 Wishes",
  description: "A solstice ritual: write thirteen wishes, burn one each night, and reveal the thirteenth.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
