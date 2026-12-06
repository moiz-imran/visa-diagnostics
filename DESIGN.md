---
name: Visa Diagnostics
description: The applicant's own visa file. White sheets on a grey board, ruled edges, printed marks, one cobalt action ink.
colors:
  board: "#e3e6ea"
  sheet: "#ffffff"
  sheet-2: "#f4f5f7"
  ink: "#16191d"
  ink-2: "#4a525c"
  rule: "#cdd2d8"
  rule-strong: "#8a929c"
  action: "#2340c4"
  action-ink: "#ffffff"
  action-soft: "#e7ebfb"
  good: "#17703a"
  ok: "#7a5c00"
  warn: "#a5450b"
  bad: "#b0261c"
  board-dark: "#111316"
  sheet-dark: "#1b1e22"
  sheet-2-dark: "#212529"
  ink-dark: "#e8eaed"
  ink-2-dark: "#a6aeb8"
  rule-dark: "#363b42"
  rule-strong-dark: "#646c77"
  action-dark: "#9aaeff"
  action-ink-dark: "#0d1230"
  action-soft-dark: "#232a4a"
  good-dark: "#66c98e"
  ok-dark: "#d9b752"
  warn-dark: "#f2a467"
  bad-dark: "#ff8f85"
typography:
  display:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "32px"
    fontWeight: 750
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  brand:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    letterSpacing: "-0.01em"
  title:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title-sm:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 650
    lineHeight: 1.2
  body:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.5
  data:
    fontFamily: "ui-monospace, SF Mono, Cascadia Mono, Menlo, Consolas, monospace"
    fontSize: "12px"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  sheet: "2px"
  control: "3px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
    height: "32px"
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
    height: "32px"
  button-link:
    textColor: "{colors.action}"
    padding: "0"
  input:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "6px 8px"
    height: "34px"
  card:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "16px 18px"
  sleeve:
    backgroundColor: "{colors.sheet}"
    padding: "18px 16px 16px"
  slot:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.sheet}"
    padding: "14px"
  slot-over:
    backgroundColor: "{colors.action-soft}"
  notice:
    backgroundColor: "{colors.sheet-2}"
    rounded: "{rounded.sheet}"
    padding: "10px 12px"
  pill:
    rounded: "{rounded.sheet}"
    padding: "0 6px"
    height: "18px"
  index-tab:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    padding: "5px 10px 5px 12px"
  index-tab-empty:
    backgroundColor: "{colors.sheet-2}"
    textColor: "{colors.ink-2}"
---

# Design System: Visa Diagnostics

## Overview

**Creative North Star: "The Clear-Sleeve File"**

The dashboard is the applicant's own visa file. Each document has a numbered clear sleeve in checklist order, and an empty sleeve is a missing paper you can see at a glance. The readiness band is printed on the file's cover label, next to the fix that matters most. The side panel on a visa website is the same file in compact form: the cover label, then index tabs, then the sleeves with Open and Save.

The world is paper and print. White sheets sit on a cool grey board. Edges are 1px ruled lines with square or near-square corners. State is a printed mark: a drawn check, a dashed empty frame, a tick on a four-step scale, three impact bars. Colour is spent in one place for action (cobalt ink on things you can press) and in four tone inks that always travel with words. Density is high and calm: a long checklist reads like a filled form, not a feed of cards.

Dark mode keeps the same file under low light: a near-black board, graphite sheets, light ink and a lighter cobalt. It follows the system setting (`prefers-color-scheme`) unless the page sets `data-theme="light"`.

**Key Characteristics:**

- White sheets on a grey board, 1px ruled edges, no drop shadows.
- Numbered sleeves in checklist order. Empty sleeves stay visible as dashed slots.
- Printed marks for state, always beside a word.
- One action colour, cobalt, only on pressables and drop targets.
- Data (dates, amounts, sizes, sleeve numbers) in tabular mono. Everything else in the system sans.
- A 3px ink head rule marks the cover label as the top of the file.
- The icon is a white sheet with one index tab on a cobalt tile (`static/icons/`), shown at 28px in the dashboard masthead and 22px in the panel.

## Colors

A restrained palette: neutral paper and graphite ink, one cobalt action ink, and four tone inks for readiness and impact.

### Primary

- **Cobalt Ink** (`action`): fill of the primary button, text of links and link buttons, hover border of every button and index tab, focus outline, the readiness meter fill, and the border of a drop target. In dark mode it lifts to a periwinkle (`action-dark`) with near-black text on fills (`action-ink-dark`).
- **Cobalt Wash** (`action-soft`): the background of a slot or front pocket while files are dragged over it, and the text selection colour. Never a resting surface.

### Neutral

- **Board Grey** (`board`): the page background behind every sheet.
- **Sheet White** (`sheet`): cards, sleeves, inputs, buttons and filled index tabs.
- **Underlay** (`sheet-2`): the recessed tone for paper rows inside a sleeve, the front pocket, notices, empty index tabs, the sleeve lip and inactive panel tabs.
- **Graphite Ink** (`ink`): body text, headings and the 3px cover head rule.
- **Pencil** (`ink-2`): secondary text, hints, sleeve numbers, field labels and the band scale words.
- **Hairline** (`rule`): sheet borders, list dividers, the inactive impact bars and the meter track.
- **Strong Rule** (`rule-strong`): button and input borders, dashed slot frames, and the band scale baseline and ticks.

### Tone inks

- **Filed Green** (`good`): the Strong band, filed checks, impact that helps.
- **Ochre** (`ok`): the Fair band.
- **Rust** (`warn`): the Needs work band.
- **Stamp Red** (`bad`): the High risk band, impact that hurts, the "Check:" prefix and border of an error notice.

Each tone ink has a dark-mode partner with the `-dark` suffix.

### Named Rules

**The Pressable Ink Rule.** Cobalt appears only on things you can press, link text and live drop targets. Status, headings and decoration never use it.

**The Words Ride Along Rule.** A tone ink never carries meaning alone. Every band, impact level and status prints its word next to the mark.

## Typography

**Body Font:** system sans (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`)
**Label/Mono Font:** system mono (`ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace`) with tabular figures

**Character:** The system sans reads like the forms the user fills in on the visa site. The mono sets every figure in tidy columns, like a typed entry on a file.

### Hierarchy

- **Display** (750, 32px, 1.05): the readiness band on the cover label only. It drops to 28px in the panel and on phones.
- **Brand** (700, 14px, -0.01em): the "Visa Diagnostics" name beside the icon in the dashboard masthead and the panel header. The base stylesheet styles `h1` at 22px, but no shipped surface uses that size.
- **Title** (650, 16px, 1.2): section headings such as "Your file for Schengen area" and "Your details". The cover's "Fix first" and the index head drop to 13px and 12.5px. Sleeve titles use 15px at the same weight.
- **Title small** (650, 13px, 1.2): sub-headings inside a section, the cover's "Fix first" head, fieldset heads.
- **Body** (400, 14px, 1.5): running text, at most 72ch per line.
- **Label** (400, 12.5px): field labels, hints, group titles, index tabs and cover facts, mostly in Pencil. The band scale and the "Filed / Empty" sleeve kind use 11.5px.
- **Data** (mono 12px, tabular figures): sleeve numbers, dates, amounts, file sizes.

### Named Rules

**The Typed Entry Rule.** A number the user may compare (date, amount, size, sleeve number) is set in tabular mono. Labels and prose stay in the sans.

**The Weight Steps Rule.** Hierarchy comes from weight (400, 550, 650, 700, 750) and size, never from colour or uppercase.

## Layout

The dashboard is a single file column with an index rail on the right: a 1120px page, a `minmax(0, 1fr) 200px` grid, 20px top and 16px side padding. The main column stacks the cover label, the front pocket, notices, the sleeves and the forms, with 16px between blocks and 10px between sleeves. The index rail is sticky 16px from the top.

Below 860px the layout becomes one column. The order is cover, then index, then sleeves. The index tabs repack into a grid of whole cells (`minmax(150px, 1fr)`), and the cover's fix list moves under the band with a top rule. Below 560px the paper thumbnails shrink from 64×80 to 48×60, and paper actions move to their own row.

The side panel is a 12px-padded single column. Forms use an auto-fill grid of `minmax(210px, 1fr)` cells with 14px by 16px gaps. Spacing steps are 4, 8, 12, 16 and 24px.

## Elevation & Depth

The system is flat. No sheet casts a drop shadow. Depth comes from tone: the board is darker than the sheet, and the underlay (`sheet-2`) recesses rows, pockets and empty tabs into the sheet. The one inset shadow draws the sleeve lip, which is a printed edge and not elevation.

### Shadow Vocabulary

- **Sleeve lip** (`box-shadow: inset 0 4px 0 var(--sheet-2), inset 0 5px 0 var(--rule)`): a 4px underlay band and a 1px rule along the top inside edge of every sleeve.

### Named Rules

**The Flat File Rule.** Sheets lie flat on the board. Layering is a change of tone or a ruled line, never a shadow.

## Shapes

Corners are near-square: 2px on sheets, inputs, notices, slots and printed labels, 3px on buttons and index tabs. Thumbnails use 1px. Index tabs on the dashboard rail are square on the side that joins the file and rounded 3px on the free edge. Panel tabs round only their top corners. Borders are 1px. Solid lines mean a filed thing, and dashed lines mean an empty place waiting for a paper. The cover label carries a 3px ink head rule along its top.

The paper thumbnail is a drawn sheet: a folded top-right corner and ruled text lines made with gradients, with a mono file type in the corner.

## Components

### Buttons

Plain, firm and small.

- **Shape:** near-square (3px), 1px Strong Rule border, 32px minimum height, 13px text at weight 550.
- **Default:** Sheet White fill, Graphite Ink text.
- **Primary:** Cobalt Ink fill and border, white text (near-black in dark mode). One per task area: "Choose files or a zip", "Send to Claude", "Run review".
- **Hover / Focus:** the border turns Cobalt in 0.12s. The primary fill mixes 12% ink on hover. Focus shows a 2px Cobalt outline with a 2px offset.
- **Disabled:** 50% opacity, Hairline border.
- **Link button:** no border or fill, Cobalt text, 1px underline 3px below the text.
- **Compact (panel Open / Save):** 26px height, 12px text.

### Chips

Label choices for loose papers are buttons in the default style. The best guess has a Cobalt border and Cobalt text. "Not needed" has a dashed border and Pencil text.

### Cards / Containers

- **Corner Style:** 2px.
- **Background:** Sheet White on Board Grey.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px Hairline.
- **Internal Padding:** 16px by 18px.

### Inputs / Fields

- **Style:** Sheet White, 1px Strong Rule border, 2px corners, 34px minimum height, full width. The label sits above in 12.5px Pencil.
- **Focus:** 2px Cobalt outline. Caret and checkbox accent are Cobalt.
- **Checkbox rows:** a 16px box beside 14px ink text.

### Navigation

- **Index tabs (dashboard):** a vertical rail of tabs that join the right edge of the file. Each tab shows the mono sleeve number, the label and a filed check (green) or a dashed empty frame. An empty sleeve's tab uses the underlay and Pencil text. On hover the tab slides 3px toward the file (0.15s, `cubic-bezier(0.16, 1, 0.3, 1)`) and its border turns Cobalt.
- **Panel tabs:** four equal tabs (Documents, Why, Improve, AI review) on a ruled baseline. Inactive tabs are underlay with Pencil text. The selected tab is Sheet White, bold, and joins the sheet below.

### Cover Label (signature)

The top of the file: a card with a 3px Graphite head rule. The left half shows the destination, the readiness band in Display type and tone ink, and the four-step band scale. The right half, behind a Hairline divider, lists "Fix first" rows with impact marks. Below the band sit the next fix and the cover facts (required documents filed, confidence).

### Band Scale (signature)

Four printed steps (High risk, Needs work, Fair, Strong) on one Strong Rule line. Each step has a 1px by 7px tick. The current step has a 9px solid square in its tone ink and a bold word.

### Impact Mark (signature)

A 92px cell: an up or down arrow mark, three bars of 5, 8 and 11px height, and the word High, Medium or Low. High fills three bars, Medium two and Low one. Green means it helps and Stamp Red means it hurts. Unfilled bars are Hairline.

### Sleeve (signature)

A sheet with a lip along the top. The head line has the mono number, the 15px title and the kind on the right ("Filed" with a check, "Empty" with a dashed frame). A filed sleeve holds paper rows: a thumbnail, the name, mono facts and actions on an underlay. An empty sleeve holds a slot: a dashed Strong Rule frame with a hint. The slot turns Cobalt Wash with a Cobalt border while files are dragged over it.

### Front Pocket

A dashed, underlay drop area with an 18px bold title and a primary button. It turns Cobalt Wash while files are dragged over it and fades to 60% while busy.

### Printed Label and Notice

- **Printed label (`pill`):** a word in a 1px tone-ink box, 2px corners, 11.5px weight 650. Used for AI review statuses.
- **Notice:** underlay box, Hairline border, 13px text. An error notice keeps a Sheet White fill, takes a Stamp Red border and prints a bold red "Check:" before the text.

### Printed Marks

16px SVG marks drawn in one 1.6px stroke with round caps: filed (a check), empty (a 2px-dashed square), up, down and close. They inherit the text colour. A mark is decorative unless it carries a label.

## Do's and Don'ts

### Do:

- **Do** set every sheet on Board Grey with a 1px Hairline border and 2px corners.
- **Do** show an empty sleeve as a dashed slot, in checklist order, so a missing paper is visible.
- **Do** print the word beside every tone mark: band names, High / Medium / Low, Filed / Empty.
- **Do** keep Cobalt for buttons, links, focus, the meter and live drop targets.
- **Do** set dates, amounts, sizes and sleeve numbers in tabular mono.
- **Do** keep the 3px ink head rule on the cover label, on the dashboard and in the panel.
- **Do** keep motion short (0.12 to 0.3s) and drop all transitions under `prefers-reduced-motion`.
- **Do** repack the index tabs into whole grid cells at narrow widths.

### Don't:

- **Don't** add drop shadows to sheets. Depth is tone and rule.
- **Don't** use filled colour pills for state. Use a printed mark or a ruled label with its word.
- **Don't** use Cobalt for status, headings or decoration.
- **Don't** use rounded SaaS cards, cream with serif, neon on dark, gradient text or glass.
- **Don't** draw punched holes in the sleeve margin. They read as radio buttons.
- **Don't** use emoji flags. Windows renders them as letter pairs.
- **Don't** use glyph or font icons. Draw marks as inline SVG in the shared stroke.
- **Don't** present the band as a chance of approval. The scale shows four words, never a percentage.
