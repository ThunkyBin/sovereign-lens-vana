import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { env } from "@/lib/env";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(env.APP_URL),
  title: "Sovereign Lens — Your data, in focus",
  description:
    "Turn private, permissioned activity into a useful interest map—without giving up ownership.",
  applicationName: "Sovereign Lens",
  keywords: ["Vana", "data sovereignty", "Web3", "interest passport"],
  manifest: "/manifest.json",
  openGraph: {
    title: "Sovereign Lens",
    description: "A private interest passport powered by permissioned Vana data.",
    type: "website",
  },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0b0c10",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
