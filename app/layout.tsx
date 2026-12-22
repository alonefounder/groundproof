import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GroundProof — the checker that refuses to guess",
  description:
    "GroundProof answers only from checked sources. Every verdict carries its source link; when the sources don't cover the claim it abstains and hands you a human route — never a confident guess.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
