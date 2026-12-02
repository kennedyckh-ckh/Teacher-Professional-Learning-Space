import Link from "next/link";
import { AppHeader, Logo } from "@/components/ui";

/** Decorative sketch of a Video Analysis part, for the cover. Purely visual, so hidden from assistive technology. */
function ProductSketch() {
  const teachers = ["bg-[#2a4fb8]", "bg-[#6a2fc0]", "bg-[#d9822b]", "bg-[#1f8a8a]", "bg-[#c0359b]"];
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-[560px] select-none">
      <div className="absolute -inset-8 -z-10 rounded-[2.5rem] bg-gradient-to-br from-[#c9d6ff] via-[#e6dcff] to-[#f6d9ee] opacity-80 blur-3xl" />
      <div className="float-slow rounded-3xl border border-line bg-surface p-4 shadow-[0_30px_70px_-28px_rgba(23,42,110,0.45)] sm:p-5">
        {/* the video */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#172a6e] via-[#2c3a9a] to-[#4a2fb4] p-4 text-white">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]"><span className="h-1.5 w-1.5 rounded-full bg-[#ffb86b]" />Video Episode 1</span>
            <span className="text-[11px] font-medium text-white/70">Questioning in a Grade 5 maths lesson</span>
          </div>
          <div className="my-5 flex items-center justify-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-[#4a2fb4] shadow-lg"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg></span>
          </div>
          <div className="relative h-1.5 rounded-full bg-white/20">
            <div className="h-full w-[46%] rounded-full bg-gradient-to-r from-[#9db8ff] to-[#d3b4ff]" />
            <span className="absolute left-[46%] top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow" />
            {[18, 31, 62, 80].map((l) => <span key={l} className="absolute top-1/2 h-3 w-0.5 -translate-y-1/2 rounded bg-[#ffb86b]" style={{ left: `${l}%` }} />)}
          </div>
        </div>
        {/* notice and interpret */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#c6d0f0] bg-[#eef2ff] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand">Part 1 · Notice</p>
            <p className="mt-1.5 font-display text-[15px] font-semibold leading-snug text-ink">What did you notice?</p>
            <p className="mt-1.5 text-[12.5px] leading-snug text-muted">“The teacher paused, then asked Mei to explain why, not just what.”</p>
          </div>
          <div className="rounded-2xl border border-[#dccbf7] bg-[#f5eefe] p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">Part 2 · Interpret</p>
            <p className="mt-1.5 font-display text-[15px] font-semibold leading-snug text-ink">Interpret your evidence.</p>
            <p className="mt-1.5 text-[12.5px] leading-snug text-muted">“Students may be reasoning from a pattern they spotted, so…”</p>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex -space-x-2">
            {teachers.map((c, i) => <span key={i} className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white ${c}`}>{["A", "B", "C", "D", "E"][i]}</span>)}
          </div>
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">5 teachers sharing ideas</span>
        </div>
      </div>
      <div className="absolute -bottom-8 left-10 hidden rotate-[-3deg] rounded-xl bg-ink px-3.5 py-2.5 text-white shadow-xl sm:block">
        <p className="text-[10px] uppercase tracking-[0.16em] text-white/60">Join code</p>
        <p className="font-mono text-base font-bold tracking-[0.2em]">K7QM4R</p>
      </div>
    </div>
  );
}

function Icon({ name }: { name: "eye" | "spark" | "grow" | "share" | "lead" | "people" }) {
  const common = { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "eye": return <svg {...common}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>;
    case "spark": return <svg {...common}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /></svg>;
    case "grow": return <svg {...common}><path d="M4 20V10M10 20V6M16 20v-7M22 20H2" /><path d="m14 7 3-3 3 3" /></svg>;
    case "share": return <svg {...common}><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6" /></svg>;
    case "lead": return <svg {...common}><path d="M4 5h16v11H4zM8 21h8M12 16v5" /><path d="m10 9 4 2-4 2z" /></svg>;
    default: return <svg {...common}><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><circle cx="17" cy="9" r="2.4" /><path d="M16 14.2c2.8 0 5 2 5 4.8" /></svg>;
  }
}

const STEPS: { icon: "eye" | "spark" | "grow"; tone: string; title: string; text: string }[] = [
  { icon: "eye", tone: "from-[#2a4fb8] to-[#4a73e8]", title: "Notice together", text: "Watch a classroom video episode and record what you actually see and hear, before anyone jumps to judgement." },
  { icon: "spark", tone: "from-[#4a2fb4] to-[#8a4ee0]", title: "Interpret the evidence", text: "Explain what the evidence might mean, compare ideas across groups and keep alternative views visible." },
  { icon: "grow", tone: "from-[#6a2fc0] to-[#c0359b]", title: "Grow your practice", text: "Turn insight into next steps for your own classroom, with the whole professional learning team beside you." },
];

const FLOW: { icon: "share" | "lead" | "people"; title: string; text: string }[] = [
  { icon: "share", title: "Teacher Educators share a task", text: "Prepare a ready-made activity, such as a Video Analysis, and send it to the facilitators you choose." },
  { icon: "lead", title: "Facilitators run the session", text: "Start from the task, label the video episode, choose the noticing prompts and decide what is shared." },
  { icon: "people", title: "Teachers learn together", text: "Join with a code, write your own ideas, respond to colleagues and see how thinking develops." },
];

export default function Home() {
  const big = "inline-flex min-h-12 items-center justify-center rounded-xl px-6 py-3 text-base font-semibold transition";
  return (
    <>
      <AppHeader right={<>
        <Link href="/join" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-brand-strong hover:bg-brand-soft sm:inline-flex">Join a session</Link>
        <Link href="/facilitator" className="rounded-lg border border-line-strong bg-surface px-3.5 py-2 text-sm font-semibold text-brand-strong hover:border-brand hover:bg-brand-soft">Facilitator sign in</Link>
      </>} />
      <main id="main">
        {/* hero */}
        <section className="relative overflow-hidden bg-gradient-to-b from-white via-[#f3f5ff] to-[#f6f7fc]">
          <div aria-hidden="true" className="paper-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_30%_20%,black,transparent_70%)]" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#d9c8ff]/50 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-[#bfd0ff]/50 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-16 px-4 pb-24 pt-14 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-32 lg:pt-24">
            <div className="fade-up">
              <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface/90 px-3.5 py-1.5 text-sm font-medium text-brand-strong shadow-sm">
                <span className="h-2 w-2 rounded-full bg-accent" />For teachers, teacher educators and school teams
              </p>
              <h1 className="text-[2.6rem] font-semibold leading-[1.04] text-ink sm:text-6xl lg:text-[4.2rem]">
                Teacher Professional <span className="text-gradient italic">Learning Space</span>
              </h1>
              <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">
                A calm, collaborative place where teachers notice, interpret and learn together, from classroom video, real cases and each other&rsquo;s practice. Every voice is heard, and you choose what is shared.
              </p>
              <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                <Link href="/join" className={`${big} bg-brand-gradient text-white shadow-[0_14px_30px_-12px_rgba(74,47,180,0.85)] hover:brightness-110`}>Join a session</Link>
                <Link href="/facilitator" className={`${big} border border-line-strong bg-surface text-brand-strong hover:border-accent hover:bg-accent-soft`}>I am a facilitator</Link>
              </div>
              <p className="mt-5 text-sm text-muted">Already joined on another device? <Link href="/recover" className="font-semibold text-brand-strong underline">Use your recovery code</Link></p>
              <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-ink">
                {["Learn from classroom video", "Work alone or in groups", "You decide what is shared"].map((t) => (
                  <li key={t} className="flex items-center gap-2"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6a2fc0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>{t}</li>
                ))}
              </ul>
            </div>
            <ProductSketch />
          </div>
        </section>

        {/* what teachers do */}
        <section aria-labelledby="learn-heading" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-accent">How teachers learn here</p>
            <h2 id="learn-heading" className="text-3xl text-ink sm:text-4xl">Look closely. Think carefully. Act with confidence.</h2>
          </div>
          <ul className="grid gap-6 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-3xl border border-line bg-surface p-7 shadow-[0_1px_2px_rgba(23,42,110,0.04),0_18px_40px_-26px_rgba(23,42,110,0.3)]">
                <span className={`mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${s.tone}`}><Icon name={s.icon} /></span>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Step {i + 1}</p>
                <h3 className="mt-1 font-display text-2xl font-semibold text-ink">{s.title}</h3>
                <p className="mt-3 leading-relaxed text-muted">{s.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* who does what */}
        <section aria-labelledby="flow-heading" className="border-y border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-accent">One space, three roles</p>
              <h2 id="flow-heading" className="text-3xl text-ink sm:text-4xl">From a shared task to shared understanding</h2>
            </div>
            <ol className="grid gap-8 md:grid-cols-3">
              {FLOW.map((f, i) => (
                <li key={f.title} className="relative">
                  <div className="flex items-center gap-4">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong ring-1 ring-[#c6d0f0]"><Icon name={f.icon} /></span>
                    {i < FLOW.length - 1 && <span aria-hidden="true" className="hidden h-px flex-1 bg-gradient-to-r from-[#c6d0f0] to-[#dccbf7] md:block" />}
                  </div>
                  <h3 className="mt-5 font-display text-xl font-semibold text-ink">{f.title}</h3>
                  <p className="mt-2 leading-relaxed text-muted">{f.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* call to action */}
        <section className="px-4 py-20 sm:px-6">
          <div className="bg-brand-gradient relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-6 py-14 text-center text-white shadow-[0_30px_70px_-30px_rgba(74,47,180,0.8)] sm:px-12">
            <div aria-hidden="true" className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-[#ffb86b]/20 blur-3xl" />
            <h2 className="relative text-3xl sm:text-4xl">Ready to learn alongside your colleagues?</h2>
            <p className="relative mx-auto mt-4 max-w-xl text-lg text-white/85">Enter the code from your facilitator, or sign in to prepare your next professional learning session.</p>
            <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/join" className={`${big} bg-white text-brand-strong hover:bg-[#f0e8fb]`}>Join a session</Link>
              <Link href="/facilitator" className={`${big} border border-white/50 text-white hover:bg-white/10`}>Facilitator or Teacher Educator sign in</Link>
            </div>
          </div>
        </section>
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
