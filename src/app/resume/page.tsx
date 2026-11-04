import type { Metadata } from "next";
import Link from "next/link";
import { profile } from "@/content";
import { ResumeContent } from "@/components/ResumeContent";

export const metadata: Metadata = {
  title: `Résumé · ${profile.name}`,
  description: `${profile.name}: ${profile.title} at ${profile.company}, ${profile.location}. Work, projects, education and contact.`,
};

// Opened directly (shared link or refresh): a normal full page.
// Opened from the home page: @modal/(.)resume shows the same content as an overlay instead.
export default function ResumePage() {
  return (
    <div className="min-h-dvh bg-night/90 backdrop-blur-[2px]">
      <Link
        href="/"
        aria-label="Back to the house"
        className="pixel-btn fixed right-4 top-4 z-10 bg-ink px-3 py-2 font-pixel text-[10px] text-night"
      >
        ✕
      </Link>
      <main>
        <ResumeContent
          footer={
            <Link href="/" className="underline decoration-2 underline-offset-4 hover:text-ink">
              ← back to the house
            </Link>
          }
        />
      </main>
    </div>
  );
}
