---
name: Etch
description: Passport-control departure board for physical-item passports on X Layer; copying the QR flips the row to CLONE ALERT in public.
colors:
  ground: "#0B0F1A"
  panel: "#111726"
  panel-2: "#182033"
  cell: "#1B2234"
  seam: "#263049"
  seam-2: "#34405C"
  text: "#F2F2EE"
  text-2: "#A9B2C6"
  text-3: "#8690A6"
  sign: "#FFD400"
  sign-hi: "#FFE14D"
  sign-ink: "#0B0F1A"
  ok: "#1FD17A"
  ok-bg: "#0F2A1E"
  ok-ink: "#062012"
  alert: "#FF453A"
  alert-bg: "#2E1216"
  alert-ink: "#FFFFFF"
  warn: "#FF9F0A"
  warn-bg: "#2D2110"
  warn-ink: "#1A1000"
  card-stock: "#FFFFFF"
  card-muted: "#4A5368"
typography:
  display:
    fontFamily: "Barlow Condensed, Barlow, Arial Narrow, sans-serif"
    fontSize: "clamp(24px, 4.5vw, 68px)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "0em"
  headline:
    fontFamily: "Barlow Condensed, Barlow, Arial Narrow, sans-serif"
    fontSize: "clamp(32px, 4vw, 56px)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.005em"
  title:
    fontFamily: "Barlow Condensed, Barlow, Arial Narrow, sans-serif"
    fontSize: "24px"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "0.01em"
  body:
    fontFamily: "Barlow, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.5
    fontFeature: "tnum"
  lead:
    fontFamily: "Barlow, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif"
    fontSize: "19px"
    fontWeight: 500
    lineHeight: 1.55
  label:
    fontFamily: "Barlow Condensed, Barlow, Arial Narrow, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.08em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "13px"
    fontWeight: 500
    letterSpacing: "0em"
    fontFeature: "tnum"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  panel: "14px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
  band: "112px"
components:
  button-primary:
    backgroundColor: "{colors.sign}"
    textColor: "{colors.sign-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0 22px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.sign-hi}"
    textColor: "{colors.sign-ink}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "0 22px"
    height: "48px"
  button-ghost-hover:
    backgroundColor: "{colors.panel-2}"
  button-danger:
    backgroundColor: "{colors.alert}"
    textColor: "{colors.alert-ink}"
    rounded: "{rounded.md}"
    padding: "0 22px"
    height: "48px"
  input:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: "11px 14px"
    height: "48px"
  tag-ok:
    backgroundColor: "{colors.ok}"
    textColor: "{colors.ok-ink}"
    rounded: "{rounded.sm}"
    padding: "4px 9px 4px 7px"
  tag-crit:
    backgroundColor: "{colors.alert}"
    textColor: "{colors.alert-ink}"
    rounded: "{rounded.sm}"
    padding: "4px 9px 4px 7px"
  tag-warn:
    backgroundColor: "{colors.warn}"
    textColor: "{colors.warn-ink}"
    rounded: "{rounded.sm}"
    padding: "4px 9px 4px 7px"
  flap-cell:
    backgroundColor: "{colors.cell}"
    textColor: "{colors.text}"
    typography: "{typography.display}"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.panel}"
    padding: "26px"
  nav-tab-active:
    textColor: "{colors.sign}"
    typography: "{typography.label}"
---

# Design System: Etch

## Overview

**Creative North Star: "The Passport Control Board"**

Etch is contemporary airport signage, not a retro pastiche: a near-black blue glass ground, white flap type, and one signage yellow that marks every way forward. Every passport is a row on a departure board. Rows sit in board modules separated by thin seams; headlines, verdict codes and counters are set on split-flap character cells that flip when state changes. The look is bold and dark by choice; restrained paper polish was rejected, and the earlier cream archival dossier is gone.

Density follows the surface. The landing page is wide and loud (flap headlines, a live board, a static yellow sign strip); Issuer Studio and Radar are dense operator screens of tables, KPI flap counters and form panels; Passport and Claim are single 480px columns built for one thumb outdoors. All four share one ground, one accent, one condensed grotesk for signage and one plain grotesk for reading.

The only colours besides yellow are verdict states (cleared green, alert red, warning amber), and each always arrives with its own glyph and code. The one light object in the system is the printed 85 × 120 mm card, which lives on white stock.

**Key Characteristics:**
- Near-black blue glass ground with tonal panels, seams instead of shadows inside a module.
- Signage yellow as the single wayfinding colour for actions, active states and highlights.
- Split-flap cells for headline words, verdict codes and counters; CSS 3D flip on change, instant swap under reduced motion.
- Barlow Condensed in uppercase for every sign, label and button; Barlow for reading; JetBrains Mono only for codes, hashes and PINs.
- Verdict state = glyph + code + colour, never colour alone.

## Colors

One wayfinding yellow on a cold near-black, with three verdict colours that only ever mean a verdict.

### Primary
- **Signage Yellow** (sign): every primary action (gate-sign buttons), the active tab, pressed segmented control, focus ring, text selection, the board title, fieldset legends, the sign strip, gate plates, the printed card's top band. **Bright Signage** (sign-hi) is its hover. Text on yellow is always **Sign Ink** (sign-ink), never white.

### Tertiary (verdict states)
- **Cleared Green** (ok, with ok-bg wash and ok-ink text): AUTHENTIC_CLAIMED, success notices, live dot, provenance checks.
- **Alert Red** (alert, with alert-bg wash and alert-ink text): CLONE ALERT rows, critical KPI, danger buttons, error notices. Red text on dark grounds uses the lighter #FF7A72 / #FF8A82 for legibility.
- **Warning Amber** (warn, with warn-bg wash and warn-ink text): expired warranty and cautions.

### Neutral
- **Board Black** (ground): page ground, board heads and footers, table headers.
- **Glass Panel** (panel) and **Raised Panel** (panel-2): modules, cards, inputs, ghost-button hover.
- **Flap Cell** (cell): split-flap characters, step numbers, idle input bits; its lower half is #20283B.
- **Seam** (seam) and **Strong Seam** (seam-2): 1px module dividers and control borders.
- **Flap White** (text), **Signage Grey** (text-2), **Dim Grey** (text-3): primary text, secondary text and labels, column heads and timestamps.
- **Card Stock** (card-stock) and **Card Muted** (card-muted): print-only, on the 85 × 120 mm card.

### Named Rules
**The One Sign Rule.** Yellow is the only non-verdict colour. If something is clickable-forward, active or selected, it is yellow; nothing else is.

**The Verdict-Only Rule.** Green, red and amber appear only to report a state. Each carries its glyph (check, triangle, clock, void, dot) and, where a code exists, its verdict code.

## Typography

**Display Font:** Barlow Condensed 600-800 (with Barlow, Arial Narrow)
**Body Font:** Barlow 400-700 (with system UI sans)
**Label/Mono Font:** JetBrains Mono 500 for codes only

**Character:** One heavy grotesk family from display to caption: the condensed cut is the sign, the regular cut is the fine print. Mono is a data type, not a costume.

### Hierarchy
- **Display** (800, clamp(24px, 4.5vw, 68px), 1): flap-cell headlines on the landing hero and close (the build ships smaller than the contract's planned clamp(48px, 7vw, 104px)); verdict flaps run 24-58px, KPI counters 40-54px.
- **Headline** (800, clamp(32px, 4vw, 56px), 1.02): landing band headings, max 20ch. Studio page titles use clamp(32px, 3.4vw, 46px).
- **Title** (800, 22-34px, 1.02-1.05): section heads, item titles on passport and claim, tour headings.
- **Body** (500, 15px, 1.5, tabular numerals): UI text. Long copy runs 15.5-17px at 1.55-1.6, capped at 44-58ch. **Lead** is 19px / 1.55 in Signage Grey.
- **Label** (600, 13px, 0.08em, uppercase): field labels, column heads (0.1em), board meta, spec keys. Buttons and tabs use the same family at 700, 15-19px, 0.05em.
- **Mono** (500, 12-13px): tx hashes (`tx 0x…`), addresses, serials in tables, proof values, the PIN (600, 30px, 0.22em).

### Named Rules
**The Signage Caps Rule.** Every label, button, tab and column head is Barlow Condensed in uppercase with positive tracking. Reading text is never uppercase.

**The Mono Is Data Rule.** JetBrains Mono appears only where a value is a code: hash, address, PIN, recovery code, chain metadata.

## Layout

Landing runs in a 1280px wrap with 32px gutters (18px below 820px); bands are 112px tall in padding (80px on mobile), separated by a 1px seam. Studio uses a 1400px container with 28px gutters (16px below 760px) and a sticky 64px top bar. Passport and Claim are a single 480px column, framed by seams and a darker #070A12 surround on wider screens.

The board is a grid: Time, Serial, Item, Owner, Verdict columns (64 / 176 / fluid / 128 / 116 / 168px); below 1080px Owner drops, below 820px each row folds to a two-line serial/verdict over item/status. Multi-column modules (KPI grid, sequence, spec grid) collapse 4 → 2 → 1 and swap left seams for top seams as they stack. Breakpoints observed: 1259, 1099, 1080, 820, 800, 760, 480, 420px.

Rhythm runs on 8 / 12 / 16 / 24 / 32 / 48px with a 112px band; internal module padding is 18-28px.

## Elevation & Depth

Flat inside, lifted outside. Within a module, depth is tonal: ground, panel, panel-2 and cell step up in lightness and are divided by 1px seams. Whole modules (the board, app screenshots, the studio gate, dialogs, the printed card) cast one long, soft drop below them, as if a sign hangs above the floor.

### Shadow Vocabulary
- **Hanging sign** (`box-shadow: 0 40px 80px -40px rgba(0, 0, 0, 0.8)`): the board, studio gate, screenshot frames.
- **Sign glow** (`box-shadow: 0 6px 22px -8px rgba(255, 212, 0, 0.55)`): primary button hover only; red variant for danger hover.
- **Flap seam** (`box-shadow: inset 0 -1px 0 rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.04)`): every flap cell, plus a 1px dark split line across its middle.
- **Card on desk** (`box-shadow: 0 18px 40px -18px rgba(0,0,0,0.7), 0 2px 6px rgba(0,0,0,0.35)`): the printed card preview; removed in print.

### Named Rules
**The Seam Not Shadow Rule.** Rows, cells and table lines are separated by 1px seams. Shadows belong to whole modules, never to rows or controls at rest.

**The State Wash Rule.** A state card announces itself with a 160deg gradient from its state wash into the panel (unclaimed yellow #262107, claimed ok-bg, alert #3A1418) plus a matching tinted border. Rows on the board use a flat alert-bg; a new alert fades in from rgba(255,69,58,0.55).

## Shapes

Small, firm radii, like enamel sign plates. Cells and tags 4px; buttons and inputs 6px; notices, steps and verdict rows 8-10px; modules and tables 12-14px. The PIN field is 10px with a 2px border. Pills appear only on toggle switches (15px) and live dots. The printed card is 3mm.

## Components

### Buttons
Gate signs: a yellow plate, black condensed caps, an arrow glyph that nudges 3px right on hover.
- **Shape:** gently squared (6px; 5px on small).
- **Primary:** sign on sign-ink, 48px tall, 0 22px, Barlow Condensed 700 17px 0.05em uppercase. Large 58px / 19px; small 36px / 14.5px.
- **Hover / Focus:** sign-hi with the sign glow; active drops 1px; focus is a 2px yellow outline offset 3px.
- **Ghost / Outline:** transparent, flap white text, seam-2 border; hover fills panel-2.
- **Danger:** alert plate with white type; outline-danger is transparent with #FF7A72 text.
- **Disabled:** 45% opacity, no shadow.

### Chips (Tags)
- **Style:** solid 4px plates, Barlow Condensed 700 13.5px uppercase, always led by a 13px masked glyph in currentColor.
- **State:** ok (check), crit (triangle), warn (ring with bar), info (dot on panel-2), void (slashed ring), clock.

### Cards / Containers
- **Corner Style:** 14px for modules, 12px for registers and spec grids.
- **Background:** panel on ground; heads and footers drop back to ground.
- **Shadow Strategy:** flat; only whole modules take the hanging sign shadow.
- **Border:** 1px seam (seam-2 for focal cards like the verdict display).
- **Internal Padding:** 18-28px.

### Inputs / Fields
- **Style:** panel fill, 1px seam-2 border, 6px radius, 48px min height, 16px text (15px / 44px on desktop studio), yellow caret.
- **Focus:** border turns yellow with a 3px rgba(255,212,0,0.22) ring.
- **Disabled:** ground fill, dim grey text, seam border.
- **Toggle:** 52 × 30 pill on cell; checked goes yellow with a sign-ink knob.

### Navigation
- **Landing:** sticky 68px strip at 96% ground with a seam below; condensed caps links in signage grey that turn yellow on hover; a small gate-sign button at right. Links hide below 1080px.
- **Studio tabs:** condensed caps 17px; active tab is yellow with a 3px yellow bar on the bottom edge; counts sit on red plates. On mobile the tabs wrap to a full-width 48px row.
- **Segmented control:** panel track, 34px buttons; pressed fills yellow.

### Split-flap Display (signature)
Each character is its own cell (cell over #20283B halves, 0.08em radius, dark split line) and words wrap as units. Variants: sign (yellow), alert (red), ok (green). On change, only the cells whose character changed flip in with `perspective(300px) rotateX(-88deg)` → flat over 260ms on the ease-out-expo curve, staggered 28ms left to right; the element exposes its text as an aria-label. Reduced motion swaps instantly.

### Verdict Display (signature)
The passport's lead block: a 34px glyph tile, the verdict name in condensed caps coloured by state, and the verdict code on flap cells, inside a state-washed card. The circuit verdict on the landing page uses the same flap code at 58px beside its name and plain-language note.

### Board Row
A 66px row on the board grid with a seam on top; the demo row lifts to #151D2F with a yellow serial; an alert row fills alert-bg and plays the red wash once. Every status tag sits on the row's vertical centre; when a verdict has a transaction, a mono `tx 0x…` line (12px, Signage Grey) hangs absolutely just below the tag so it never shifts the tag. A leader line links the two: a solid 1.5px ┐ in Dim Grey (text-3) with a 5px top-right corner, starting 74px into the verdict cell just past the four-cell flap code, running right into the status column and dropping down into the tx hash. On the demo row the line and hash turn yellow. Both hide below 820px.

### Gate Plate
A small 4px yellow plate (Barlow Condensed 800 14px, 0.08em, uppercase) reading "Gate n", set on the same h3 sign line as the step name. Numbered sequences use it instead of a separate label above the heading.

### Sign Strip
A full-width yellow band of condensed 800 caps (26px, 18px on mobile) separated by rotated sign-ink squares. It is static and wraps; it does not scroll.

## Do's and Don'ts

### Do:
- **Do** put every primary action on a yellow gate-sign button with sign-ink type and the arrow glyph.
- **Do** carry verdicts as glyph + code + colour, every time, on every surface.
- **Do** set codes, counters and headline words on split-flap cells, and flip only the cells that changed.
- **Do** separate rows and cells with 1px seams (#263049) and keep shadows for whole modules.
- **Do** keep the printed card light (white stock, yellow band, black footer, QR at least 38mm with its quiet zone) and the passport build to the Barlow Condensed face only.
- **Do** honour reduced motion: flips, washes and the step timer all stop.
- **Do** link every verdict to its evidence: a solid 1.5px Dim Grey leader line from the verdict flap to a mono `tx 0x…` line under the status tag.

### Don't:
- **Don't** introduce a second accent; yellow is the only wayfinding colour.
- **Don't** use green, red or amber for decoration, emphasis or category labels.
- **Don't** set white text on yellow.
- **Don't** use JetBrains Mono for labels or headings.
- **Don't** add motion beyond flap flips, the alert row wash, control feedback and the functional demo step timer bar; no marquees or tickers.
- **Don't** return to cream paper, serif archival type, or glass-card gradient heroes.
