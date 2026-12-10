import { profile, type SectionId } from "@/content";
import { SectionContent } from "@/components/SectionContent";

// Reading order for the page version: the work first, because that is what a reader hiring has come for
const order: SectionId[] = ["work", "projects", "personal", "hobby", "contact"];
const headings: Record<SectionId, string> = {
  personal: "About me",
  work: "Work",
  projects: "Projects",
  hobby: "Hobbies",
  contact: "Contact",
};

const link = "underline decoration-2 underline-offset-4 hover:decoration-sign";

/**
 * The whole résumé as one document. Used by /resume and by the overlay on the home page,
 * where the walk already has the page's one top heading (over: true).
 */
export function ResumeContent({ footer, over }: { footer?: React.ReactNode; over?: boolean }) {
  const Name = over ? "h2" : "h1";
  return (
    <div className="resume-doc mx-auto w-full max-w-2xl px-5 pb-24 pt-20 sm:pt-24">
      <header>
        <Name className="text-4xl font-black leading-none tracking-tight sm:text-5xl">{profile.name}</Name>
        <p className="mt-4 text-lg text-ink-dim">
          {profile.title} at {profile.company}, {profile.location}
        </p>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-semibold">
          <a className={link} href={`mailto:${profile.email}`}>
            {profile.email}
          </a>
          <a className={link} href={profile.links.github} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a className={link} href={profile.links.linkedin} target="_blank" rel="noreferrer">
            LinkedIn
          </a>
          <a className={link} href={profile.links.tiktok} target="_blank" rel="noreferrer">
            TikTok
          </a>
        </p>
      </header>

      <div className="mt-12 space-y-14">
        {order.map((id) => (
          <section key={id} id={id} className="scroll-mt-8">
            <h2 className="mb-5 text-2xl font-black tracking-tight">{headings[id]}</h2>
            <SectionContent id={id} />
          </section>
        ))}
      </div>

      {footer && <footer className="mt-20 border-t-2 border-ink pt-6 font-semibold">{footer}</footer>}
    </div>
  );
}
