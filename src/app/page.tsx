import { profile } from "@/content";
import { RoomLauncher } from "@/components/RoomLauncher";

export default function Home() {
  const [first, ...rest] = profile.name.toUpperCase().split(" ");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col justify-center px-5 py-5">
      <header className="text-center">
        <h1 className="font-pixel text-[clamp(34px,7vw,64px)] leading-[1.15] text-ink drop-shadow-[4px_4px_0_#05070f]">
          {first}
          <br />
          {rest.join(" ")}
        </h1>
        <p className="mt-[clamp(8px,2.5vh,28px)] text-lg text-ink sm:text-2xl">
          {profile.title} · {profile.company} · {profile.location}
        </p>
      </header>

      <div className="mt-[clamp(14px,4vh,48px)]">
        <RoomLauncher />
      </div>
    </main>
  );
}
