import { hobbies, personal, profile, projects, work, type Entry, type SectionId } from "@/content";
import { WalkStreak } from "@/components/WalkStreak";

function Tags({ tags }: { tags?: string[] }) {
  if (!tags?.length) return null;
  return (
    <ul className="mt-2 flex flex-wrap gap-2">
      {tags.map((t) => (
        <li key={t} className="border-2 border-panel-edge px-2 py-0.5 text-[13px] text-ink-dim">
          {t}
        </li>
      ))}
    </ul>
  );
}

/** A web address as people say it: no https://, no www., no trailing slash. */
const siteName = (href: string) => href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/** An entry's link is written out under its role, not hidden in its title: on screen it reads as a link, and on paper it
 *  still says where it goes. */
function EntryCard({ entry }: { entry: Entry }) {
  return (
    <article className="pixel-box bg-night-2/80 p-4 font-read">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-[17px] font-semibold leading-snug text-ink">{entry.title}</h3>
        <span className="text-[13px] text-ink-dim">{entry.period}</span>
      </header>
      {entry.role && <p className="mt-0.5 text-[15px] font-medium text-gold">{entry.role}</p>}
      {[entry.link, entry.code].filter(Boolean).map((href) => (
        <p key={href} className="mt-1 text-[14px] font-semibold [overflow-wrap:anywhere]">
          <a className="underline decoration-2 underline-offset-4" href={href} target="_blank" rel="noreferrer">
            {siteName(href!)} ↗
          </a>
        </p>
      ))}
      {entry.streakSince && (
        <div className="mt-3 flex items-center gap-3 border-2 border-panel-edge bg-night/60 px-3 py-2">
          <span className="font-pixel text-2xl text-gold">
            <WalkStreak since={entry.streakSince} fallback={entry.streakFallback ?? 0} />
          </span>
          <span className="text-[13px] leading-snug text-ink-dim">{entry.streakLabel}</span>
        </div>
      )}
      <ul className="mt-3 space-y-1.5 text-[15px] leading-relaxed text-ink/90">
        {entry.points.map((p) => (
          <li key={p} className="flex gap-2">
            <span aria-hidden className="mt-[0.62em] h-1.5 w-1.5 shrink-0 bg-ink-dim" />
            <span className={p.includes("TODO") ? "text-ink-dim italic" : undefined}>{p}</span>
          </li>
        ))}
      </ul>
      <Tags tags={entry.tags} />
    </article>
  );
}

export function SectionContent({ id }: { id: SectionId }) {
  switch (id) {
    case "work":
      return (
        <div className="space-y-4">
          {work.map((e) => (
            <EntryCard key={e.title} entry={e} />
          ))}
        </div>
      );
    case "projects":
      return (
        <div className="space-y-4">
          {projects.map((e, i) => (
            <EntryCard key={`${e.title}-${i}`} entry={e} />
          ))}
        </div>
      );
    case "hobby":
      return (
        <div className="space-y-4">
          {hobbies.map((e) => (
            <EntryCard key={e.title} entry={e} />
          ))}
        </div>
      );
    case "personal":
      return (
        <div className="space-y-4">
          <div className="pixel-box space-y-3 bg-night-2/80 p-4 font-read text-[15px] leading-relaxed text-ink/90">
            {personal.about.map((p) => (
              <p key={p} className={p.includes("TODO") ? "text-ink-dim italic" : undefined}>
                {p}
              </p>
            ))}
          </div>
          <div className="pixel-box bg-night-2/80 p-4 font-read">
            <h3 className="text-[17px] font-semibold leading-snug">{personal.education.school}</h3>
            <p className="mt-0.5 text-[15px] font-medium text-gold">{personal.education.degree}</p>
            <p className="text-[13px] text-ink-dim">{personal.education.period}</p>
            <p className="mt-1.5 flex flex-wrap gap-x-4 text-[14px] font-semibold">
              {personal.education.proof.map((p) => (
                <a key={p.href} className="underline decoration-2 underline-offset-4" href={p.href} target="_blank" rel="noreferrer">
                  {p.label} ↗
                </a>
              ))}
              <span className="font-normal text-ink-dim">verified on My eQuals</span>
            </p>
            <p className="mt-2 text-[15px] leading-relaxed text-ink/90">
              {personal.education.thesis}{" "}
              <a className="font-semibold underline decoration-2 underline-offset-4" href={personal.education.thesisPdf} target="_blank" rel="noreferrer">
                Read it ↗
              </a>
            </p>
            <Tags tags={personal.education.notes} />
          </div>
          <div className="pixel-box bg-night-2/80 p-4 font-read">
            <h3 className="text-[17px] font-semibold">Skills</h3>
            <Tags tags={personal.skills} />
          </div>
        </div>
      );
    case "contact":
      return (
        <div className="pixel-box space-y-4 bg-night-2/80 p-4 font-read text-[15px]">
          <p>Hiring, building something, or just want to chat? My inbox is open.</p>
          <ul className="space-y-2">
            <li>
              <span className="text-ink-dim">Email · </span>
              <a className="underline decoration-2 underline-offset-4" href={`mailto:${profile.email}`}>
                {profile.email}
              </a>
            </li>
            <li>
              <span className="text-ink-dim">GitHub · </span>
              <a className="underline decoration-2 underline-offset-4" href={profile.links.github} target="_blank" rel="noreferrer">
                {profile.links.github.replace("https://", "")}
              </a>
            </li>
            <li>
              <span className="text-ink-dim">TikTok · </span>
              <a className="underline decoration-2 underline-offset-4" href={profile.links.tiktok} target="_blank" rel="noreferrer">
                {profile.tiktokName} (@walkingengineer354)
              </a>
              <span className="text-ink-dim">, my daily walks</span>
            </li>
            <li>
              <span className="text-ink-dim">LinkedIn · </span>
              <a className="underline decoration-2 underline-offset-4" href={profile.links.linkedin} target="_blank" rel="noreferrer">
                linkedin.com/in/dzaka-athif
              </a>
            </li>
          </ul>
        </div>
      );
  }
}
