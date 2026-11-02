# Decision 0009: A warm marketplace redesign with shadcn/ui

Status: accepted (owner, 2026-11-02); built on 2026-11-02, on `claude/lucid-fermat-gwne6k`, and merged into `build` the same day
Date: 2026-11-02

## Context and evidence

The first pages were plain: Tailwind's default colours and the system font, no icons, no dark mode, every form opening inside its card, a header of text links that wrapped onto two lines on a phone, and a bare home page. On 2026-11-02 the owner asked for a UI and UX on a par with a modern SaaS product, and chose, from proposals with a mock of six screens:

- the look: a warm marketplace, with the tools as the visual focus;
- the components: shadcn/ui;
- the layout: a sidebar on wide screens and a tab bar on phones;
- the extras: dark mode, a date-range picker, a new landing page, and tool photos;
- photos shown to signed-out visitors too, which changes [RULE-005](../rules.md#rule-005). The brief asks for the public list to show "name and category only, no owner details". The owner was told so on 2026-11-02, after first choosing public photos without it being pointed out, and kept public photos: a deliberate departure from the brief;
- a page per tool, rather than a dialog over All tools.

The brief asks for a "nice, minimal layout", and the owner must be able to explain every part.

## Alternatives

- **Components.** shadcn/ui copies accessible components, built on Radix, into the repository, where they are read and changed like the app's own code. The alternative was to keep hand-built components and add icons only: fewer packages, but more code to write, and complex widgets such as a range calendar would get less care.
- **Dark mode.** `next-themes` is the usual choice with shadcn/ui, but it renders its script from a client component, which makes React 19 log an error in development. A theme script of a few lines in the root layout, with the request's nonce, and a small hook (`lib/theme.ts`) do the same with no package.
- **The font.** `next/font/google` downloads the font while building, which needs the network. `@fontsource-variable/plus-jakarta-sans` ships the files in the package, so the build works offline and the font is served from the app itself, which the Content-Security-Policy already allows.

## Decision

shadcn/ui components in `components/ui/`, with LendLoop's colours as tokens in `app/globals.css`, light and dark, used by name (`bg-primary`, `text-muted-foreground`). Plus Jakarta Sans. Pills for buttons, rounded cards, lucide icons.

New dependencies, each pinned to a release at least a week old: `radix-ui` (the components' accessible behaviour), `class-variance-authority`, `clsx` and `tailwind-merge` (component variants and class names), `lucide-react` (icons), `tw-animate-css` (the components' open and close animations), `sonner` (toasts), `react-day-picker` (the calendar) and `@fontsource-variable/plus-jakarta-sans` (the font).

## Consequences

- More packages to keep up to date; Dependabot proposes their updates with the rest.
- The theme is kept in the browser's storage only, and the dark class is set before the first paint, so no flash.
- Clerk's sign-in screens read the same colour tokens, so they follow the theme.
- The sidebar, the tab bar and the pages all read who is signed in from Convex in the browser, so the frame and the page can't disagree, the risk noted in [current state](../current-state.md) for the old header.
- Photos for everyone change RULE-005, a departure from the brief recorded in SPEC and the README too, and uploading them adds a rule to [RULE-006](../rules.md#rule-006); both were written with their tests before the code.
- Photos are sent by the browser to a Convex action, which checks the size and the first bytes before storing the file, and records who uploaded it; saving a listing claims it. Picks that are replaced, removed or left unsaved are deleted, and a daily job deletes any upload a day old that no listing claimed. This replaced, after a review on 2026-11-02, a first version where the browser uploaded straight to storage: that one trusted the type the browser gave, had no size limit until the listing was saved, and never deleted unsaved uploads. After a review of the work against the brief, on 2026-11-02, the form also redraws each photo, at most 1,600 pixels on its longest side, which drops its hidden details, and Convex refuses a photo with EXIF or XMP: a phone photo's GPS position would otherwise show anyone where its lender lives, against the brief's "no owner details".

## Supersession

None.
