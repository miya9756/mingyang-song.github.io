# Project pages on the homepage's grid

Agreed with Mingyang on 2026-12-30. A working note: when all four pages are done, what must last moves to
`.claude/skills/site-design/SKILL.md` and `CLAUDE.md`, and this file goes.

**Why.** The homepage is a Swiss grid; the four project pages are rounded, serif and start 18 px further
right. A reader who follows a card should not land on what looks like another site.

**Goals.** `projects/{smv,spdef,grain,tempformer}/index.html` take the homepage's 12 columns, 24 px gutter,
square corners, Inter, hairlines and marginal section labels. Each keeps its own tint and accent.

**Not goals.** `misc/` and everything under it, dark mode on project pages, any change to a viewer, demo,
decoder or shader. Panels inside iframes (`viewer.html` and its siblings) are not restyled.

**Approaches.** (1) CSS-only reskin: least work, but nothing lines up with the homepage. (2) Grid plus reskin,
one shared stylesheet: picked. (3) The same, copied into each page: no new file, but copies drift, which is
how the pages came to differ. Colour: per page (picked) over the homepage's palette everywhere.

**Design**
- `projects/project.css` holds the grid, masthead, section, card, button, citation and footer rules. A page's
  inline `<style>` keeps its palette and what only it has, and comes after the link so it can override.
- Spans: `1/3` label, `3/13` text, `1/13` (`.wide`) figures. Below 900 px, one column.
- Masthead: back link, homepage numeral in the margin, title in bold Inter in its own capitals, a 3 px rule
  in the page's accent where the homepage has its gradient.
- PGNM's equations stay in a serif.

**Order.** TempFormer, then Mingyang looks at it; then PGNM, SpDef, SMV; then the documentation. Each page:
`verify.py`, screenshots at 1440, 1000 and 390 px, no horizontal scroll, no console errors, left edges equal
to the homepage's (160 and 351 px at 1440), and its controls still work.
