# Source evidence

## The take-home brief

[`raw/take-home-brief.md`](raw/take-home-brief.md) is the assignment LendLoop is built against.

- **Source:** the Remotive job posting "Full-Stack Developer @Fluence International, Inc.", <https://remotive.com/remote-jobs/software-development/full-stack-developer-2091165>, posted on 2026-10-29.
- **Retrieved:** 2026-10-30, by an automated web fetch that converted the page's HTML to Markdown.
- **Extent:** only the take-home section, from its heading to the end of "We evaluate". The rest of the posting (company, role, requirements, interview process, how to apply) is left out on purpose.
- **Fidelity:** wording and punctuation are as fetched, curly quotes included. The list markup is the converter's Markdown. The file has not been compared against the HTML by hand.
- **Uncertainty:** the posting can change or be taken down. This copy is the reference if it does.

The checksum in [manifest](manifest.json) is checked by `node scripts/check-docs.ts`.

## Coverage

The README's [tour](../../README.md#five-minute-tour) maps each part of the brief to where it is and the rule that enforces it. [Rules](../rules.md) hold the exact behavior, including the gaps the brief leaves open, decided in [decision 0007](../decisions/0007-rules-for-gaps-in-the-brief.md).
