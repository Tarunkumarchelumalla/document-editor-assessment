import type { Metadata } from "next";
import { Instrument_Sans, Literata } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const sans = Instrument_Sans({ subsets: ["latin"], variable: "--sans" });
const serif = Literata({ subsets: ["latin"], style: ["normal", "italic"], variable: "--serif" });

export const metadata: Metadata = { title: "Folio", description: "Write, import and share documents" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
