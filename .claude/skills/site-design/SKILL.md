---
name: site-design
description: The design contract for this personal site — card pattern, gradient active state, theme variables, motion and accessibility rules, and the layout decisions already made and why. Read BEFORE writing or editing any CSS or markup in index.html or projects/smv/index.html, so a new element matches the system instead of inventing a parallel one.
---

# Site design contract

Hand-written CSS, no framework, no build. One inline `<style>` block per page, plus
[projects/project.css](../../../projects/project.css), which the project pages share:
the landing page ([index.html](../../../index.html)), the SMV viewer
([projects/smv/index.html](../../../projects/smv/index.html)), the SpDef project page
([projects/spdef/index.html](../../../projects/spdef/index.html)), the camera-noise
playground ([projects/grain/index.html](../../../projects/grain/index.html)), and the
sliding-block machine ([projects/tempformer/index.html](../../../projects/tempformer/index.html)).
They
**share one layout and keep separate palettes**: do not share colour tokens between them. The landing
page is theme-aware dark/light on warm paper; the viewer is a fixed warm-paper palette; SpDef
is its deliberately cool counterpart; Grain is neutral graphite with one darkroom-amber accent;
TempFormer is a pale bench-top green with a deep pine one. The last two are both **hue-poor on
purpose** — on those pages the saturated colour is the data, so an opinionated accent competes
with the thing the reader is comparing.
A new project page picks its own palette the same way and takes everything else from
*Project pages* below. `misc/` and what is under it is a different family (Fraunces, rounded).

Run [verify-site](../verify-site/SKILL.md) after any change here.

## Page chrome — the one thing every page must share

The three pages have independent palettes, but **every page, including any future project
page, declares the same three things.** `verify.py` FAILs without them.

```html
<meta name="theme-color" content="#f4f2ec">              <!-- or one per scheme, with media= -->
```
```css
:root{ color-scheme: light }        /* `light dark` if the page is themed */
html { background: var(--bg) }      /* not just body */
```

Why, since the page CSS alone looked correct in isolation: these three cover the surfaces the
page's own background does **not** reach, and the browsers disagree about all of them. Chrome
infers the UA canvas from the body background; Safari leaves it white. That gap is the canvas,
scrollbars, form controls, the iOS toolbars, and the overscroll area Safari rubber-bands into.
It is invisible on a near-white page and glaring on this site's warm paper — the landing page
rendered warm in Chrome and pure white in Safari with byte-identical CSS.

`theme-color` is markup and `--bg` is CSS, so nothing links them; `verify.py` WARNs when a
theme-color hex appears nowhere in the page's CSS, which is the retune-the-palette-and-forget
failure. Pointing it at a header colour instead is legitimate — hence WARN, not FAIL.

**Keep off-whites off white.** The light `--bg` was `#fbfaf8`, 3/255 from `#ffffff`. That is
inside the noise floor of sRGB → display-profile conversion on a wide-gamut screen, so the
warmth survived in one browser and not the other. It is now `#f4f2ec`, the same warm paper as
the viewer. A tint that is meant to be seen needs to be a colour, not a rounding error.

## Landing page

One column field of 12, one gutter (`--gut`), one radius (`--r`, 0), Inter only. The masthead is a
poster - painting, glass, the name in caps - and everything under it is a document: opaque cards on
flat paper. The stylesheet's own comments carry the detail; this section is what must not drift.

### Tokens
Every colour is a `:root` var with a `prefers-color-scheme: light` counterpart. **Add both or
neither** - a var defined in only one theme fails silently in the other. **Keep that query alone in its
`@media`** (nest it inside a width query, never `and` the two): the theme switch works by rewriting
those rules and skips any it does not recognise.

**`--surface` is what a card sits on; `--bg` is what the page sits on.** `--surface` is always a step
from `--bg` *toward the light* (`#fffefb` over `#f4f2ec`, `#191d24` over `#0e1014`), so one token means
"raised" in both themes. `--grad` (periwinkle to amber) is theme-independent and is the only accent
gradient: the painting's bottom edge, the hover rule, the hovered numeral, the one `.flag`.

### The grid
Three spans, and a fourth is how this turns back into a stack of cards: `1/3` the margin (section
labels, plain type on the paper), `3/13` the field, `1/13` the masthead. Inside a project, a 52px
numeral column, then `.bfield`'s 1.55 : 1 split. **Two vertical axes run through every project on the
page** - where titles start and where metadata or an upright figure starts. Do not give a row a
content-sized right column; it is the first thing to break them.

### Cards
- `.card` - opaque `--surface`, hairline, square, near-flat shadow. The only raised thing on the paper.
- `.band` (`.banner` / `.split`, chosen by the teaser's shape) - one project, and the whole card is
  one target.
- `.group` - several projects under one numeral, or the notes of one year under the year. The card is not a
  link; each `.grow` row is. Grouping is done by the numeral column staying empty and by hairlines that never
  cross it. No nested boxes.
- `.art` - picture edge to edge with its own light-on-dark text on a scrim.

**The whole tile is the click target.** A project card (`.band`, `.grow`) is a `<div>` whose title holds
the link, `a.cover`; its `::before` covers the card. That is what lets `.code` be a second link, since an
`<a>` cannot hold another. Write a card's active state against the cover, never the card:
`:has(.cover:is(:hover,:focus-visible))`. The card's own `:hover` is also true over the badge, which goes
somewhere else. `.art` and `.crow` have one destination, so they are still plain `<a>` tiles. Add
`:focus-visible` beside every `:hover`.

**Hover is a rule that draws itself across the project's top edge** (on a `.grow`, exactly over its
hairline), plus the numeral taking the gradient. No lift, no bloom, no gradient border. Gradient text
needs `background-clip:text` + `color:transparent` **and** `-webkit-text-fill-color:transparent`
(Safari ignores `color` alone, and the failure is invisible text).

**One accent focal point per project**: the CTA. Tags are `--dim`.

**`.code` says the source is public**, and it is the only way the page says so: do not also write
"Code" in the `.tag`. Solid `--fg` ink, in `.bmeta` between the tag and the CTA; it takes `--grad` under
the pointer. It links straight to the GitHub repo, with an `aria-label` that names the project, because
several links called "Code" cannot be told apart in a screen reader's list.

### The painting (`.hero::before`) and the glass (`.pane`)
**A picture is not a ground.** Fixed behind the whole page, the painting held the lightest and the
darkest tone on screen and more detail than any card, and the glass that kept text readable tinted
every card with it. That is true of any picture, so it is bounded to the masthead rather than swapped
or faded. Do not put one back behind the projects.

- **To replace it, change `--art-img` in both places and re-run `tools/contrast.py`.** `--art-pos` is
  the crop. The tall frame is picked by width (600px), because the masthead's shape decides the crop.
- **In the masthead, text only ever sits on glass.** Unveiled, `--fg` is 1.18:1 over the purple city.
- **The veil (`--sheet`) is the legibility, the blur (`--sheet-glass`) is the look**, which is why the
  `@supports` fallback raises the veil rather than only dropping the filter.
- **In light, the filter flattens luminance and then restores chroma, in that order**: contrast
  depends on luminance alone, colour is what makes the painting legible as one. In dark, `saturate()`
  is held at 1.9 because 3.6 turned the name panel into an orange plate.
- Measured over six widths from 1920 to 390: worst run in the masthead 5.88:1 light, 7.35:1 dark; the
  lowest on the page is `.flag`'s own ink at 5.65:1.
- **A mid-tone secondary colour cannot work on glass**: contrast collapses whenever the ground's
  luminance range straddles the text's, and no veil rescues it.
- Do not add `backdrop-filter:url(#...)` refraction. Safari and Firefox reject it, and an unsupported
  function drops the whole declaration, taking the contrast floor with it.

**The shipped JPEGs are derived; the masters are not in the repo** (`.gitignore` names them). There is
no bake script because the transform is a plain resize and encode, 200-350 KB each:

```bash
ffmpeg -y -i <landscape master>.png -vf "scale=1920:1080:flags=lanczos" -q:v 4 assets/<name>.jpg
ffmpeg -y -i <portrait master>.png  -vf "scale=1170:2080:flags=lanczos" -q:v 4 assets/bg_portrait.jpg
```

### Motion
Every transition and animation must be switched off in the existing
`@media (prefers-reduced-motion: reduce)` block. Add new ones to it in the same edit —
retrofitting is always forgotten.

### Images
Set `width`/`height` attributes to the file's real pixel dimensions so the box is reserved
and the page does not jump on load — `verify.py` does not check this, so check it yourself.
Give real `alt` text for content images; decorative backgrounds belong in CSS.
Prefer a transparent PNG for figures: a baked-in white background forces an ugly choice
between a glaring band in dark mode and a fake plate to hide it.

## Project pages

[projects/project.css](../../../projects/project.css) holds what the four pages and `triplanes.html` share:
grid, masthead, section, card, button, citation, footer. It is linked **before** the page's inline `<style>`,
which holds the palette and what only that page has.

- **It names no colours.** It uses `--bg --surface --ink --muted --line --accent`, and each page defines all
  six. `--h1` (default `7.4vw`) sizes the title on a phone: raise it when the title is short or breaks well.
- **The homepage's axes, exactly**: section labels in `1/3`, text in `3/13`, figures `1/13` (`.wide`). At 1440
  the left edges are 160 and 351 px on every page. Inside a `.card.pad`, `.chead` and `.halves` split across
  the gutter, so the right half starts on the page's seventh column (732 px). Use those before a new split.
- **The masthead**: `.back`, the homepage numeral `.pnum` (not `.num`, which is Grain's step list), `h1` in its
  own capitals, `.subtitle`, `.byline`, then a 3px rule in the accent, where the homepage has `--grad`.
- **Square, flat, hairlines.** Round is for what is round: spinners, dots, the movement pad.
- **One filled button per view**, `.btn.go`, on the thing to do first. The rest are `.btn`.
- **Use `padding-inline` on `.wrap`, never `padding`.** It sits on the same element as `main`, whose vertical
  padding it would reset; every page once had no space under its header because of that.
- Equations are the one serif: Grain's `--math`, a system stack, not a webfont.
- **Panels inside iframes are not part of this.** Nor is any script: this is a stylesheet and markup.
- Section order: work, citation, datasets, footer.
- **Notes (`notes/`) link this stylesheet too, with the homepage's palette in both themes** and its switch: the
  one exception to a palette of one's own. Text there is 33em wide, about 65 characters.

## Viewer

Different constraints: **one 96 KB `index.html`**, deliberately dense single-line helpers,
GLSL as template strings. Match that terseness; do not reformat wholesale. See
[CLAUDE.md](../../../CLAUDE.md) for the decode-path parity rules and the merge provenance —
both matter more than the styling.

The one hard UI rule: **the panel is the source of truth for view options.** Any new control
goes into `syncViewOptions()` and, if a scene may not support it, gets `_gate(id, ok, why)`.
`CLAUDE.md` explains why re-reading beats resetting.

## Deploy constraint that shapes markup

This repo is served from a **project-site subpath**
(`miya9756.github.io/mingyang-song.github.io/`), not a domain root. **Never write a
root-absolute path** (`/assets/…`, `/projects/…`) — it resolves locally and 404s in
production. The viewer's back button is `../../` for exactly this reason. `verify.py`
fails the build on root-absolute paths.

## Decisions already made — don't silently undo

- **Scene picker is split** dataset × scene; `loadBtn` resolves via `_selected()` on
  `sceneSel.value`, never `selectedIndex`.
- **Native camera res control was removed**; its render path is intentionally still there.
- **GitHub link was removed** — source cannot be published. Don't re-add it.
- **Blend is `n/a` on all shipped scenes** (`overlap_frames = 0`); an overlapped scene is
  planned, which will light it up on its own.
- **Every page ends `© 2026 Mingyang Song · All rights reserved.`** (Grain names Martín Rodríguez Muñoz
  too, as the pgnm repo does) — landing, SMV, SpDef,
  Grain and TempFormer, using each page's own `footer{…}` rule. Nothing on this site is offered
  under an open licence, and a public repo that says nothing is routinely read as an invitation;
  `/LICENSE` at the repo root carries the scope. **The claim covers Mingyang's own text, artwork
  and code only**, so the pages that ship third-party material add "Third-party code and datasets
  remain under their own licences" and keep their *Built with* (ffmpeg.wasm, fflate,
  antimatter15's `splat`) and
  *Datasets* / *Datasets & credits* (D-NeRF / HyperNeRF / NeRF-DS / SIDD / Kodak) blocks. Those
  attributions are load-bearing — the reserved-rights line is only honest next to them.
  (The SMV viewer page had no copyright line at all until 2026-07-29, despite this note
  previously claiming otherwise. It has one now.)
