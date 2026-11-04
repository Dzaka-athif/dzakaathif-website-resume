import type { Metadata } from "next";
import Link from "next/link";
import { profile, sections, type SectionId } from "@/content";
import { SectionContent } from "@/components/SectionContent";

export const metadata: Metadata = {
  title: `Résumé · ${profile.name}`,
  description: `${profile.name}: ${profile.title} at ${profile.company}, ${profile.location}. Work, projects, education and contact.`,
};

// Reading order for the page version
const order: SectionId[] = ["personal", "work", "projects", "hobby", "contact"];
const headings: Record<SectionId, string> = {
  personal: "About me",
  work: "Work",
  projects: "Projects",
  hobby: "Hobbies",
  contact: "Contact",
};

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

      <main className="mx-auto w-full max-w-2xl px-5 pb-24 pt-14 sm:pt-20">
        <header>
          <h1 className="font-pixel text-2xl leading-relaxed sm:text-3xl">{profile.name}</h1>
          <p className="mt-2 text-xl text-ink-dim">
            {profile.title} · {profile.company} · {profile.location}
          </p>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-lg">
            <a className="underline decoration-2 underline-offset-4" href={`mailto:${profile.email}`}>
              {profile.email}
            </a>
            <a className="underline decoration-2 underline-offset-4" href={profile.links.github} target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a className="underline decoration-2 underline-offset-4" href={profile.links.linkedin} target="_blank" rel="noreferrer">
              LinkedIn
            </a>
          </p>
        </header>

        <div className="mt-14 space-y-14">
          {order.map((id) => {
            const s = sections.find((x) => x.id === id)!;
            return (
              <section key={id} id={id} className="scroll-mt-8">
                <h2 className="mb-5 font-pixel text-sm tracking-[0.15em]" style={{ color: s.color }}>
                  {headings[id].toUpperCase()}
                </h2>
                <SectionContent id={id} />
              </section>
            );
          })}
        </div>

        <footer className="mt-20 flex flex-wrap items-center justify-between gap-4 border-t-2 border-panel-edge pt-6 text-ink-dim">
          <Link href="/" className="underline decoration-2 underline-offset-4 hover:text-ink">
            ← back to the house
          </Link>
          <p>
            Furniture by{" "}
            <a href="https://kenney.nl" target="_blank" rel="noreferrer" className="underline underline-offset-4">
              Kenney
            </a>{" "}
            (CC0)
          </p>
        </footer>
      </main>
    </div>
  );
}
