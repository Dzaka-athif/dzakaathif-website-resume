import type { Metadata } from "next";
import Link from "next/link";
import { profile } from "@/content";
import { ResumeContent } from "@/components/ResumeContent";
import { PrintButton } from "@/components/PrintButton";

export const metadata: Metadata = {
  title: `Résumé · ${profile.name}`,
  description: `${profile.name}: ${profile.title} at ${profile.company}, ${profile.location}. Work, projects, education and contact.`,
};

// Opened directly (shared link or refresh): a normal full page.
// Opened from the home page: @modal/(.)resume shows the same content as an overlay instead.
export default function ResumePage() {
  return (
    <div className="min-h-dvh">
      <div className="no-print fixed right-4 top-4 z-10 flex gap-2">
        <PrintButton />
        <Link href="/" className="plate-btn">
          Take the walk
        </Link>
      </div>
      <main>
        <ResumeContent
          footer={
            <Link href="/" className="underline decoration-2 underline-offset-4 hover:decoration-sign">
              Take the walk
            </Link>
          }
        />
      </main>
    </div>
  );
}
