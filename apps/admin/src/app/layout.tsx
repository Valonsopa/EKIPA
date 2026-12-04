import type { Metadata } from "next";
import { Fira_Sans_Extra_Condensed, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

// Brand fonts (docs/design/brand-and-ui.md section 11). next/font downloads them at build time and serves
// them from this site, so browsers never contact Google. Latin Extended covers ë/ç; Cyrillic covers mk.
const textFont = IBM_Plex_Sans({
  weight: ["400", "500", "600"],
  subsets: ["latin", "latin-ext", "cyrillic"],
  display: "swap",
  variable: "--ek-font-text",
});

const displayFont = Fira_Sans_Extra_Condensed({
  weight: ["600", "700"],
  subsets: ["latin", "latin-ext", "cyrillic"],
  display: "swap",
  variable: "--ek-font-display",
});

const monoFont = IBM_Plex_Mono({
  weight: "400",
  subsets: ["latin", "latin-ext", "cyrillic"],
  display: "swap",
  variable: "--ek-font-mono",
});

export const metadata: Metadata = {
  title: "EKIPA Admin",
  description: "EKIPA operations console",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sq" className={`${textFont.variable} ${displayFont.variable} ${monoFont.variable}`}>
      <body>{children}</body>
    </html>
  );
}
