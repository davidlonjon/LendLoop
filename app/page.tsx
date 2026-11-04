import { SignInButton } from "@clerk/nextjs";
import { CalendarRange, Handshake, PackagePlus, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { ClientShow } from "@/components/ClientShow";
import { Logo } from "@/components/Logo";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicToolList } from "@/components/PublicToolList";
import { ToolPhoto } from "@/components/ToolPhoto";
import { Button } from "@/components/ui/button";
import type { Category } from "@/convex/lib/model";

const steps = [
  {
    icon: PackagePlus,
    title: "List what you can spare",
    text: "Add a tool with its category, condition and a short description. Your neighbors see it right away.",
  },
  {
    icon: CalendarRange,
    title: "Ask for the days you need",
    text: "Pick your dates on a calendar. Days already booked are crossed out, so you only ask for what is free.",
  },
  {
    icon: Handshake,
    title: "Borrow, then bring it back",
    text: "The lender approves and you pick it up. If it is late, LendLoop emails a reminder every morning.",
  },
];

const promises = [
  {
    title: "First names only",
    text: "Neighbors see who lends what by first name. Emails stay private.",
  },
  {
    title: "Every step by email",
    text: "Each request and each answer is emailed to the other person, and late loans get a daily reminder.",
  },
  {
    title: "Moderated",
    text: "Admins can remove a listing or mark a Trusted Lender, and every admin action is logged.",
  },
];

// Example cards for the hero picture. Decorative: the real list is below.
const examples: { name: string; category: Category; tilt: string }[] = [
  { name: "Cordless drill", category: "Power tools", tilt: "-rotate-4 left-0 top-8" },
  { name: "Stand mixer", category: "Kitchen", tilt: "rotate-3 left-[42%] top-0" },
  { name: "Hedge trimmer", category: "Garden", tilt: "-rotate-1 left-[22%] top-[60%]" },
];

export default function Home() {
  return (
    <>
      <PublicHeader />
      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-16 lg:grid-cols-2 lg:px-6 lg:py-24">
          <div className="flex flex-col items-start gap-6">
            <span className="rounded-full bg-brand-soft px-3.5 py-1.5 text-sm font-semibold text-brand-soft-foreground">
              A tool-lending board for your neighborhood
            </span>
            <h1 className="text-5xl leading-[1.05] font-extrabold tracking-tight sm:text-6xl">
              Borrow what you need. Lend what you don&apos;t.
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
              List the tools you rarely use, borrow your neighbors&apos; for the weekend, and get a
              reminder when something is due back.
            </p>
            <div className="flex flex-wrap gap-3">
              <ClientShow when="signed-out">
                {/* The brief's own words for this button. */}
                <SignInButton mode="modal">
                  <Button size="lg">Sign in to lend or borrow</Button>
                </SignInButton>
              </ClientShow>
              <ClientShow when="signed-in">
                <Button size="lg" asChild>
                  <Link href="/tools">Browse all tools</Link>
                </Button>
              </ClientShow>
              <Button size="lg" variant="outline" asChild>
                <Link href="#available">See what&apos;s available</Link>
              </Button>
            </div>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-4.5 text-primary" aria-hidden />
              Neighbors see your first name, never your email.
            </p>
          </div>
          <div aria-hidden className="relative hidden h-[520px] lg:block">
            {examples.map(({ name, category, tilt }) => (
              <div
                key={name}
                className={`absolute w-64 overflow-hidden rounded-2xl border bg-card shadow-xl ${tilt}`}
              >
                <ToolPhoto category={category} className="h-40" />
                <div className="p-4">
                  <p className="font-bold">{name}</p>
                  <p className="text-sm text-muted-foreground">{category}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="how" className="border-y bg-card">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-20 lg:px-6">
            <div className="flex max-w-2xl flex-col gap-3">
              <h2 className="text-4xl font-extrabold tracking-tight">How it works</h2>
              <p className="text-lg text-muted-foreground">
                Three steps from &ldquo;I need a ladder&rdquo; to having one, without buying it.
              </p>
            </div>
            <ol className="grid gap-5 md:grid-cols-3">
              {steps.map(({ icon: Icon, title, text }, index) => (
                <li key={title} className="flex flex-col gap-4 rounded-3xl bg-background p-7">
                  <span className="flex items-center gap-3">
                    <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                      <Icon className="size-6" aria-hidden />
                    </span>
                    <span className="text-sm font-bold text-muted-foreground">
                      Step {index + 1}
                    </span>
                  </span>
                  <h3 className="text-xl font-bold">{title}</h3>
                  <p className="leading-relaxed text-muted-foreground">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="available"
          aria-labelledby="available-title"
          className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-20 lg:px-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-3">
              <h2 id="available-title" className="text-4xl font-extrabold tracking-tight">
                Available today
              </h2>
              <p className="text-lg text-muted-foreground">
                Sign in to see who&apos;s lending, and to ask for dates.
              </p>
            </div>
            <ClientShow when="signed-out">
              <SignInButton mode="modal">
                <Button variant="outline" size="lg">
                  Sign in to borrow
                </Button>
              </SignInButton>
            </ClientShow>
          </div>
          <PublicToolList />
        </section>

        <section className="bg-[#0b3b2c] text-[#f2f1ee] dark:bg-[#0c241b]">
          <ul className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-16 md:grid-cols-3 lg:px-6">
            {promises.map(({ title, text }) => (
              <li key={title} className="flex flex-col gap-2">
                <span className="text-lg font-bold text-white">{title}</span>
                <span className="leading-relaxed text-[#c9ded4]">{text}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground lg:px-6">
        <Logo />
        <span>Borrow what you need. Lend what you don&apos;t.</span>
      </footer>
    </>
  );
}
