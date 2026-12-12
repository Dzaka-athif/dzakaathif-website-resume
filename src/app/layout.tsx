import type { Metadata, Viewport } from "next";
import { Overpass, Overpass_Mono } from "next/font/google";
import { profile } from "@/content";
import "./globals.css";

// Overpass is drawn from Highway Gothic, the lettering on road signs.
const overpass = Overpass({
  variable: "--font-overpass",
  subsets: ["latin"],
});

const overpassMono = Overpass_Mono({
  variable: "--font-overpass-mono",
  weight: "500",
  subsets: ["latin"],
});

const description = `${profile.name}: ${profile.title} at ${profile.company}, ${profile.location}. Walk down the street to see my work, with the days of my 15,000-steps-a-day challenge on the path beside it.`;

export const metadata: Metadata = {
  metadataBase: new URL("https://www.dzakaathif.com"),
  title: `${profile.name} · ${profile.title}`,
  description,
  openGraph: {
    title: `${profile.name} · Walk with me`,
    description,
    url: "https://www.dzakaathif.com",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#14171a",
};

export default function RootLayout({ children, modal }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${overpass.variable} ${overpassMono.variable} h-full`}>
      <body className="min-h-full">
        {children}
        {modal}
      </body>
    </html>
  );
}
