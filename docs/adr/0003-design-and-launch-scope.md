# ADR 0003: Paper design, beginner-first pages and the launch scope

- Status: accepted
- Date: 2026-12-05

## Context

After the vector and hash set pages went live (days 7 and 8), the pages were judged hard to use: the
picture was drawn at its natural size, about 240 px wide, and sat below two metadata tables. The code
pane showed the model's internals instead of the reader's program, and the page read like a reference
card rather than an explanation. The blueprint asked for exactly this ("dense, like cppreference",
14 to 15 px text, tables instead of cards, no shadows), written for programmers who already know the
structure. The goal is now a site that someone who has never seen a hash set understands in a minute,
and that looks markedly better than the tools that exist today.

The first public release was planned as v0.1 with four topics. The goal is now a full release: polished,
tested, and covering what a learner looks for in nearly every case.

Two mockups (player first, guided story) and four visual styles were compared in a working prototype
of the hash set page: Studio (Geist, white, blue), Paper (serif headings, cream, ink), Blueprint
(navy, cyan, square) and Hyperlegible (Atkinson Hyperlegible, violet).

## Decision

- **Audience.** Beginners first, with the depth one click away: the story explains, the player lets
  you explore, the details and sources stay for experts.
- **Page structure.** A guided story on top (short chapters, the picture pinned beside them and
  playing each chapter as it scrolls into view), the full player below, then the details. Blueprint,
  _Anatomy of a topic page_.
- **Design: Paper.** A well-printed textbook that moves: Newsreader, Schibsted Grotesk and IBM Plex Mono
  on a warm paper palette, with a signature picture style (ink outlines, printed shadows, pen arrows,
  margin notes, a faint dot grid, motion with a slight arc). Blueprint, _Look and feel_. The reference
  is `docs/design/prototype/hash-set.html`, which runs on its own: open it in a browser.
- **The reader types calls.** The launch ships a call editor (`s.insert(17); s.erase(7);`) run by the
  same WebAssembly module. Arbitrary C++ compiled in the browser comes after launch.
- **Launch scope.** The topic catalogue in the blueprint, about 70 pages. The two-week plan is replaced
  by phases that end in the launch.

Studio was rejected because it looks like most AI-built sites today; Blueprint was too opinionated to
read for long; Hyperlegible was the friendliest but the least distinctive. Its accessibility goal is
kept as a requirement instead (contrast checked by axe, reduced motion, transcripts).

## Consequences

- Every component and the vector and hash set pages are rebuilt on the new design before new topics.
  `docs/visual-style.md` and the screenshot baselines change with them.
- Motion gets longer (about 500 ms instead of 150 to 250 ms) and the picture's camera may zoom to fit
  a new allocation. Blueprint rule 3 is reworded; the same element is still the same box.
- Fonts are self-hosted (SIL Open Font License), so the site makes no third-party requests. The
  prototype loads them from Google Fonts only because it is a single file.
- About 70 topics is months of work, not weeks. Each family gets one shared renderer, so that the
  later topics in a family cost far less than the first.
- Hover tooltips, sound and the story add JavaScript; the prose, tables and transcripts stay readable
  without it.
