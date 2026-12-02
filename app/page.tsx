import Link from "next/link";
import { AppHeader, Logo } from "@/components/ui";

/** Decorative sketch of a professional learning session, for the cover. Purely visual, so hidden from assistive technology. */
function ProductSketch() {
  const teachers = ["bg-[#2a4fb8]", "bg-[#6a2fc0]", "bg-[#d9822b]", "bg-[#1f8a8a]", "bg-[#c0359b]"];
  const notes = [
    { who: "Group A", tone: "border-[#c6d0f0] bg-[#eef2ff]", label: "text-brand", text: "“Wait time gave quieter students room to think.”" },
    { who: "Group B", tone: "border-[#dccbf7] bg-[#f5eefe]", label: "text-accent", text: "“We tried peer talk first, then whole-class sharing.”" },
    { who: "Group C", tone: "border-[#c9e6e0] bg-[#eefaf7]", label: "text-[#17766f]", text: "“Next week I will ask for evidence before answers.”" },
  ];
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-[540px] select-none">
      <div className="absolute -inset-8 -z-10 rounded-[2.5rem] bg-gradient-to-br from-[#c9d6ff] via-[#e6dcff] to-[#f6d9ee] opacity-80 blur-3xl" />
      <div className="float-slow rounded-3xl border border-line bg-surface p-5 shadow-[0_30px_70px_-28px_rgba(23,42,110,0.45)] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">Part 2 of 3 · Open</p>
            <p className="mt-1 font-display text-lg font-semibold leading-snug text-ink">What is one idea you will take back to your classroom?</p>
          </div>
          <span className="whitespace-nowrap rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-strong">3 groups sharing</span>
        </div>
        <div className="mt-5 space-y-3">
          {notes.map((n) => (
            <div key={n.who} className={`rounded-2xl border p-3.5 ${n.tone}`}>
              <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${n.label}`}>{n.who}</p>
              <p className="mt-1 text-[13.5px] leading-snug text-ink">{n.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <div className="flex -space-x-2">
            {teachers.map((c, i) => <span key={i} className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white ${c}`}>{["A", "B", "C", "D", "E"][i]}</span>)}
          </div>
          <span className="text-xs font-medium text-muted">5 teachers learning together</span>
        </div>
      </div>
      <div className="absolute -bottom-8 right-8 hidden rotate-[3deg] rounded-xl bg-ink px-3.5 py-2.5 text-white shadow-xl sm:block">
        <p className="text-[10px] uppercase tracking-[0.16em] text-white/60">Join code</p>
        <p className="font-mono text-base font-bold tracking-[0.2em]">K7QM4R</p>
      </div>
    </div>
  );
}

export default function Home() {
  const big = "inline-flex min-h-12 items-center justify-center rounded-xl px-6 py-3 text-base font-semibold transition";
  return (
    <>
      <AppHeader right={<>
        <Link href="/join" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-brand-strong hover:bg-brand-soft sm:inline-flex">Join a session</Link>
        <Link href="/facilitator" className="rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-sm font-semibold text-brand-strong hover:border-brand hover:bg-brand-soft">Facilitator sign in</Link>
      </>} />
      <main id="main" className="relative flex min-h-[calc(100vh-9.5rem)] items-center overflow-hidden bg-gradient-to-b from-white via-[#f3f5ff] to-[#f6f7fc]">
        <div aria-hidden="true" className="paper-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_30%_20%,black,transparent_70%)]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#d9c8ff]/50 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-[#bfd0ff]/50 blur-3xl" />
        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-16 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:py-24">
          <div className="fade-up">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface/90 px-3.5 py-1.5 text-sm font-medium text-brand-strong shadow-sm">
              <span className="h-2 w-2 rounded-full bg-accent" />For teachers, teacher educators and school teams
            </p>
            <h1 className="text-[2.6rem] font-semibold leading-[1.04] text-ink sm:text-6xl lg:text-[4.2rem]">
              Teacher Professional <span className="text-gradient italic">Learning Space</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">
              A calm, collaborative place where teachers think together, share their practice and learn from one another. Every voice is heard, and you choose what is shared.
            </p>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <Link href="/join" className={`${big} bg-brand-gradient text-white shadow-[0_14px_30px_-12px_rgba(74,47,180,0.85)] hover:brightness-110`}>Join a session</Link>
              <Link href="/facilitator" className={`${big} border border-line-strong bg-surface text-brand-strong hover:border-accent hover:bg-accent-soft`}>I am a facilitator</Link>
            </div>
            <p className="mt-5 text-sm text-muted">Already joined on another device? <Link href="/recover" className="font-semibold text-brand-strong underline">Use your recovery code</Link></p>
          </div>
          <ProductSketch />
        </div>
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:px-6">
          <span className="flex items-center gap-2"><Logo size={22} /> Teacher Professional Learning Space</span>
          <Link href="/notice" className="font-semibold text-brand-strong underline">How your information is used</Link>
        </div>
      </footer>
    </>
  );
}
