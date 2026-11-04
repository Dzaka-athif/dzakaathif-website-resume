import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, Pixelify_Sans, Press_Start_2P } from "next/font/google";
import { profile } from "@/content";
import "./globals.css";

const pressStart = Press_Start_2P({
  variable: "--font-press-start",
  weight: "400",
  subsets: ["latin"],
});

const pixelify = Pixelify_Sans({
  variable: "--font-pixelify",
  subsets: ["latin"],
});

// Plain, readable text for the résumé itself
const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  weight: ["400", "500", "600"],
  subsets: ["latin"],
});

const description = `${profile.name}: ${profile.title} at ${profile.company}, ${profile.location}. Step into my room to see my work, side projects and more.`;

export const metadata: Metadata = {
  metadataBase: new URL("https://dzakaathif.com"),
  title: `${profile.name} · ${profile.title}`,
  description,
  openGraph: {
    title: `${profile.name}'s Room`,
    description,
    url: "https://dzakaathif.com",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1020",
};

export default function RootLayout({ children, modal }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${pressStart.variable} ${pixelify.variable} ${plex.variable} h-full`}>
      <body className="min-h-full">
        <div className="starfield" aria-hidden />
        {children}
        {modal}
      </body>
    </html>
  );
}
