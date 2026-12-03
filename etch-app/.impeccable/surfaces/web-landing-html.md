---
version: 1
slug: "web-landing-html"
primary_target: "web/landing.html"
related_targets: ["web/studio.html","web/passport.html","web/claim.html"]
---

# Surface brief: Etch landing (shared world for studio, passport, claim)

Mode: Persuade (landing). Studio/Radar is Operate, Passport and Claim are Operate on mobile; all four share this world.
Audience: hackathon judges (X Layer TapeOut Accelerate) deciding in seconds whether this is a credible, modern X Layer product. Action: open Issuer Studio / watch the clone trap. Proof: the live board and circuit verdicts, tx-linked. Constraint: passport stays < 150 KB gzip, single file.

## Direction contract

THESIS: Every passport is a live row on a passport-control departure board; copying the QR doesn't copy ownership, it flips the row to CLONE ALERT in public. Refuses the category default of a dark gradient hero with glass feature cards, and the previous cream archival dossier.

OWN-WORLD: Contemporary airport signage, not retro: near-black blue glass ground (#0B0F1A), signage yellow (#FFD400) as the one wayfinding colour for actions and highlights, flap white text, alert red and cleared green only as verdict states with their own glyphs. One heavy grotesk family from display to caption; mono only for codes, serials and tx hashes. Split-flap character cells for headline words, verdict codes and counters; rows separated by thin seams like board modules; gate-sign buttons (yellow plate, black type, arrow glyph).

STORY: Judges see a board of real-looking passports, watch one row get claimed and then a copied QR flip it to CLONE ALERT; they understand zero wallet, one-time PIN, on-chain evidence, TapeOut circuit verdicts; they open Issuer Studio or scroll to see the circuit.

FIRST VIEWPORT: Top bar like a terminal sign (ETCH wordmark, links, yellow "Open Issuer Studio" gate sign). Headline in large flap cells across the top ("Fakes copy the QR." / "Etch catches the copy.") at ~clamp(48px,7vw,104px). Below, full-width live board: columns Time, Serial, Item, Owner, Verdict; 5-6 rows; one row cycles UNCLAIMED → CLAIMED → CLONE ALERT with flap transitions and a red row wash. Primary action under headline on the left; secondary "Watch the clone trap".

FORM: Departure board fused with airport passport control, candidate 6 of my grounded list (assigned). seed: seed:cc80b2fba6f1cbee. Raises: leader line from verdict to tx (tensegrity); verdict expands into six lit input bits E N C P A W (jacquard); state carried by glyph + code, never colour alone (jackfield); Radar totals as flap counters that tick (nixie); one grotesk family throughout (design annual).

Signature interaction: split-flap character flips on state change (CSS 3D, reduced-motion = instant swap). Motion grammar: flip ticks, row wash on alert; nothing else animates, except the demo's step timer bar, which is functional (it shows when the board will flip next while autoplay runs, and is absent under reduced motion). The yellow band is a static sign strip.

Cited deviations (finish review round 1): the flap headline ships at clamp(24px, 4.5vw, 68px), not clamp(48px, 7vw, 104px): at the contracted scale the two headline lines wrap to four or more rows and push the live board out of the first viewport at both 1440 and 390, and the board is the thesis. The leader line runs from each verdict to its tx hash on the status cell (sample hashes), permanently on rows that have a tx, rather than on hover.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
