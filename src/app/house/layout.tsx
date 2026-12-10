import type { Metadata } from "next";
import { IBM_Plex_Sans, Pixelify_Sans, Press_Start_2P } from "next/font/google";
import { profile } from "@/content";

const pressStart = Press_Start_2P({
  variable: "--font-press-start",
  weight: "400",
  subsets: ["latin"],
});

const pixelify = Pixelify_Sans({
  variable: "--font-pixelify",
  subsets: ["latin"],
});

const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  weight: ["400", "500", "600"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: `${profile.name}'s house`,
  description: "The earlier version of this site: a pixel-art house you can walk around.",
  robots: { index: false },
};

// The earlier home page. Everything pixel-art lives under .theme-house (see globals.css).
export default function HouseLayout({ children }: LayoutProps<"/house">) {
  return (
    <div className={`theme-house ${pressStart.variable} ${pixelify.variable} ${plex.variable}`}>
      <div className="starfield" aria-hidden />
      {children}
    </div>
  );
}
