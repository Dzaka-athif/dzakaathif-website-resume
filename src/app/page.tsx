import { profile, sections } from "@/content";
import { RoomLauncher } from "@/components/RoomLauncher";
import { SectionContent } from "@/components/SectionContent";

export default function Home() {
  const [first, ...rest] = profile.name.toUpperCase().split(" ");
  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-24 pt-16 sm:pt-24">
      <header className="text-center">
        <h1 className="font-pixel text-[40px] leading-[1.15] text-ink drop-shadow-[4px_4px_0_#05070f] sm:text-7xl">
          {first}
          <br />
          {rest.join(" ")}
        </h1>
        <p className="mt-8 text-xl text-ink sm:text-2xl">
          {profile.title} · {profile.company} · {profile.location}
        </p>
      </header>

      <div className="mt-12">
        <RoomLauncher />
      </div>

      <div className="mt-24 space-y-20">
        {sections.map((s) => (
          <section key={s.id} id={s.id} className="scroll-mt-8">
            <p className="font-pixel text-[10px] tracking-[0.25em]" style={{ color: s.color }}>
              {s.key} · {s.object.toUpperCase()}
            </p>
            <h2 className="mt-3 mb-6 font-pixel text-xl leading-relaxed sm:text-2xl">{s.title}</h2>
            <SectionContent id={s.id} />
          </section>
        ))}
      </div>

      <footer className="mt-24 border-t-2 border-panel-edge pt-6 text-center text-ink-dim">
        <p>
          Built with Next.js and three.js · Furniture by{" "}
          <a href="https://kenney.nl" target="_blank" rel="noreferrer" className="underline underline-offset-4">
            Kenney
          </a>{" "}
          (CC0)
        </p>
      </footer>
    </main>
  );
}
