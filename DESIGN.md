---
name: GammaLibre (landing)
description: The photocopied tournament flyer taped to the cibercafé door; public download landing in site/.
colors:
  fluoro-lime-paper: "#d8ff3a"
  lime-paper-shade: "#c6ec2a"
  toner-black: "#121310"
  typewriter-olive: "#2c3121"
  highlighter-magenta: "#c4004e"
  painted-door: "#2a2e29"
  door-lamp-glow: "#3a4038"
  masking-tape: "rgba(236, 228, 196, 0.78)"
typography:
  display:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "clamp(64px, 10.4vw, 146px)"
    fontWeight: 900
    lineHeight: 0.86
    letterSpacing: "-0.035em"
    fontVariation: "'wdth' 70"
  display-wide:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "clamp(44px, 6.2vw, 84px)"
    fontWeight: 900
    lineHeight: 0.86
    letterSpacing: "-0.035em"
    fontVariation: "'wdth' 125"
  headline:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "clamp(34px, 4.6vw, 58px)"
    fontWeight: 900
    lineHeight: 0.95
    letterSpacing: "-0.03em"
    fontVariation: "'wdth' 125"
  numeral:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "clamp(110px, 12vw, 170px)"
    fontWeight: 900
    lineHeight: 0.78
    letterSpacing: "-0.04em"
    fontVariation: "'wdth' 62"
  readout:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "clamp(52px, 6vw, 78px)"
    fontWeight: 900
    lineHeight: 0.9
    letterSpacing: "-0.02em"
    fontFeature: "'tnum' 1"
    fontVariation: "'wdth' 62"
  title:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "clamp(18px, 1.8vw, 22px)"
    fontWeight: 700
    lineHeight: 1.5
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
  typed:
    fontFamily: "Courier Prime, monospace"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Courier Prime, monospace"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.5
  marker:
    fontFamily: "Permanent Marker, cursive"
    fontSize: "clamp(20px, 2vw, 25px)"
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "clamp(20px, 2.2vw, 27px)"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "0.01em"
    fontVariation: "'wdth' 85"
rounded:
  none: "0px"
  staple: "2px"
  stamp: "4px"
  marker-loop: "40% 46% 42% 48% / 60% 50% 56% 48%"
spacing:
  tight: "12px"
  item: "14px"
  block: "22px"
  gutter: "clamp(24px, 4vw, 56px)"
  section: "clamp(36px, 5vw, 64px)"
  sheet-inline: "clamp(18px, 4.4vw, 64px)"
  door: "clamp(28px, 5vw, 72px)"
components:
  button-download:
    backgroundColor: "{colors.toner-black}"
    textColor: "{colors.fluoro-lime-paper}"
    typography: "{typography.button}"
    rounded: "{rounded.none}"
    padding: "20px 28px 20px 24px"
  lang-switch:
    backgroundColor: "transparent"
    textColor: "{colors.toner-black}"
    rounded: "{rounded.none}"
    padding: "6px 11px"
  lang-switch-active:
    backgroundColor: "{colors.toner-black}"
    textColor: "{colors.fluoro-lime-paper}"
  tick-box:
    backgroundColor: "transparent"
    textColor: "{colors.toner-black}"
    typography: "{typography.label}"
    size: "22px"
  tape-slider:
    backgroundColor: "{colors.masking-tape}"
    height: "30px"
  tear-tab:
    backgroundColor: "{colors.fluoro-lime-paper}"
    textColor: "{colors.toner-black}"
    typography: "{typography.label}"
    padding: "18px 4px"
    height: "200px"
  tear-tab-hover:
    backgroundColor: "{colors.lime-paper-shade}"
  rubber-stamp:
    backgroundColor: "transparent"
    textColor: "{colors.highlighter-magenta}"
    rounded: "{rounded.stamp}"
    padding: "4px 12px"
  marker-link:
    backgroundColor: "transparent"
    textColor: "{colors.highlighter-magenta}"
    typography: "{typography.marker}"
    rounded: "{rounded.marker-loop}"
    padding: "2px 6px"
---

# Design System: GammaLibre (landing)

Scope: this file documents the public download landing only (`site/index.html`, `site/flyer.css`, `site/flyer.js`, self-hosted fonts in `site/fonts/`). The desktop Tauri app in `app/` runs a separate monochrome system and is not governed by this file.

## Overview

**Creative North Star: "The Cibercafé Door Flyer"**

The whole landing is one physical object: a sheet of fluorescent-lime copy paper, photocopied in toner black, stapled and masking-taped to a dark painted door. Every element is either printed on the sheet (xeroxed grotesk, typewritten details, ruled lines), written on it by hand (highlighter-magenta marker notes, circles, ticks), or stuck onto it (tape, staple, a pinned photocopy of the app). Nothing floats in an abstract UI layer; controls are drawn on paper and behave like paper.

Density is high and confident, like a flyer that has to be read from across the room: giant condensed/expanded headlines, huge numerals, heavy 3–6px ink rules, and short typed paragraphs. The sheet sits slightly rotated (-0.6deg) with photocopier grain and a toner-ghost misregistration on large print. It refuses the dark gaming landing: no near-black page, no neon glow, no cards, no screenshot hero. Darkness only appears where it is the subject: the door behind the sheet and the too-dark photocopied scene the gamma slider lifts.

**Key Characteristics:**
- One drenched lime sheet over a dark door; the sheet is the page.
- Three hands: xeroxed Archivo (print), Courier Prime (typed), Permanent Marker (handwritten).
- Magenta is the marker pen; it only annotates, circles, ticks and stamps.
- Controls are drawn objects: tick-boxes, a tape-strip slider, tear-off tabs.
- Physical motion: the sheet lands, marker strokes draw themselves, tabs tear off.

## Colors

A two-ink print job on fluorescent paper: toner black and a magenta highlighter on lime, set against a dark painted door.

### Primary
- **Fluoro Lime Paper** (`fluoro-lime-paper`): the sheet itself, drenched edge to edge; also the reversed text inside black ink blocks (download button, active language).
- **Lime Paper Shade** (`lime-paper-shade`): the only tonal step of the paper; used for a tear-off tab under hover, as if lifted.

### Secondary
- **Highlighter Magenta** (`highlighter-magenta`): marker ink. Handwritten notes, the ring around $0, the circles that find hidden players, tick marks, the rubber stamp, the Ko-fi loop, link hovers, and the focus outline. At 28% alpha it becomes the highlighter swipe under a key rule line.

### Neutral
- **Toner Black** (`toner-black`): all printed ink: headlines, body, rules, borders, the download block, the slider thumb, the scene frame. Selection inverts to lime on toner.
- **Typewriter Olive** (`typewriter-olive`): typed secondary text (Courier details, captions, readout labels), a faded ribbon rather than a grey.
- **Painted Door** (`painted-door`) with **Door Lamp Glow** (`door-lamp-glow`): the surface behind the sheet, with a vertical brush-grain noise and an overhead lamp gradient. Also the browser `theme-color`.
- **Masking Tape** (`masking-tape`): translucent cream tape strips and the slider track.

### Named Rules
**The Two-Ink Rule.** The sheet carries only toner black and marker magenta. Any new color must be a physical material stuck onto the sheet (tape, staple, a photocopy), never a new ink.

**The Marker Only Annotates Rule.** Magenta never fills a block or carries body copy. It circles, ticks, underlines, stamps or scribbles a short note. The primary action is toner black, not magenta.

**The Darkness Is The Subject Rule.** Dark surfaces exist only as the door behind the sheet and the photocopied scene that demonstrates the product. The page itself is never dark.

## Typography

**Display Font:** Archivo variable (weight 100–900, width 62–125%), self-hosted, falling back to system-ui
**Body Font:** Archivo (400/600/700/800 in running text)
**Label/Mono Font:** Courier Prime 400/700 (typed), with Permanent Marker as the handwritten voice

**Character:** Archivo at weight 900 is stretched to its extremes: ultra-expanded for lines that read across the sheet, ultra-condensed for lines and numerals that must be tall. Courier Prime makes details look typed onto the master before copying; Permanent Marker is the person who taped it up.

### Hierarchy
- **Display** (900, width 70%, `clamp(64px, 10.4vw, 146px)`, line-height 0.86, uppercase): the promise line ("Gratis." / "Free.") plus the circled $0.
- **Display Wide** (900, width 125%, `clamp(44px, 6.2vw, 84px)`, uppercase): the line above it ("Ver en lo oscuro."). Drops to width 100% under 760px.
- **Headline** (900, width 125%, `clamp(34px, 4.6vw, 58px)`, line-height 0.95, uppercase): section heads. Width 100% and `clamp(30px, 9vw, 44px)` on mobile.
- **Numeral** (900, width 62%, `clamp(110px, 12vw, 170px)`, line-height 0.78): install step numbers; the **Readout** variant (`clamp(52px, 6vw, 78px)`, tabular) prints live gamma and "found" counts.
- **Title** (700, `clamp(18px, 1.8vw, 22px)`): rule lines in the house-rules list.
- **Body** (400, 17px / 1.5; 16px under 760px): checklist items, max 60ch, with an 800-weight lead phrase.
- **Typed** (Courier Prime 400, 16–17px / 1.55, typewriter olive, max 58–60ch): subhead, captions, errata, version/size line, legal (14px).
- **Label** (Courier Prime 700, 14–16px): nav links, preset names, tear-tab text, readout captions (uppercase 14px).
- **Marker** (Permanent Marker, `clamp(20px, 2vw, 25px)`, up to 30px): rotated handwritten notes in magenta.

### Named Rules
**The Stretch Axis Rule.** Hierarchy is set by Archivo's width axis as much as by size: expanded (125%) for horizontal heads, condensed (62–85%) for tall numerals, the promise line and buttons. Don't build hierarchy with mid weights; large print is always 900.

**The Three Hands Rule.** Every piece of text is print (Archivo), typed (Courier Prime) or handwritten (Permanent Marker). Handwriting stays short (a phrase, never a paragraph) and always in magenta, always slightly rotated (-4deg to +4deg).

**The Toner Ghost Rule.** Large print (h1, h2, step numerals, readouts) carries a faint misregistered toner shadow and the `#rough` displacement filter so edges look photocopied. Small text stays crisp.

## Layout

One centered sheet, max 1180px, on a full-height door with `clamp(28px, 5vw, 72px)` top padding and 120px below. The sheet's inline padding is `clamp(18px, 4.4vw, 64px)`; full-bleed elements (cut lines, tear-off tabs) cancel it with negative margins to reach the paper edge.

Sections stack vertically as zones of the flyer, separated by either a 3px dashed "cut here" line or a 6px roughened ink rule. Each zone uses `clamp(36px, 5vw, 64px)` vertical padding. Two-column zones (hero 1.02fr / 1fr; features 1.1fr / 1fr) use a `clamp(24px, 4vw, 56px)` gutter and collapse to one column at 960px. The install steps run three across, the errata two across, both collapsing at 760px. The tear-off strip is a 10-column grid of vertical tabs (5 under 760px).

Breakpoints are 960px (two-column zones collapse), 760px (type re-scales, sheet stops rotating, tabs halve) and 720px (text nav hides, leaving brand and language stamp). Grid children get `min-width: 0` so huge type never forces overflow.

## Elevation & Depth

Depth is literal and physical: the only things that cast shadows are objects with real thickness on a real door. The sheet casts a layered drop onto the door; tape, staple, the scene frame and the download block cast small contact shadows. Within the sheet everything is flat print, with grain (multiply noise at 32% opacity) and a photocopier edge shading darker toward the top-left.

### Shadow Vocabulary
- **Sheet on door** (`box-shadow: 0 2px 2px rgba(0,0,0,0.25), 0 26px 60px -18px rgba(0,0,0,0.65), 0 60px 120px -40px rgba(0,0,0,0.5)`): only on the sheet.
- **Ink block lift** (`box-shadow: 0 14px 26px -12px rgba(0,0,0,0.55)`; hover `0 20px 30px -12px rgba(0,0,0,0.55)`): the download block.
- **Pasted photocopy** (`box-shadow: 0 10px 24px -12px rgba(0,0,0,0.55)`): the demo scene frame.
- **Tape contact** (`box-shadow: 0 1px 2px rgba(0,0,0,0.18)`): tape strips and the slider track.
- **Toner ghost** (`text-shadow: 1.5px 1px 0 rgba(18,19,16,0.22), -0.5px 0 0 rgba(18,19,16,0.12)`): misregistration on large print only.

### Named Rules
**The Real Objects Rule.** A drop shadow means the thing is physically on top of the paper. Printed elements (rules, checklists, type, boxes) never get drop shadows; the only shadow on print is the toner ghost on large type.

## Shapes

Square paper geometry: every printed form has 0 radius and thick toner strokes (3–4px borders, 2–6px rules, 3px dashed cut lines). Roundness exists only where a hand or object made it: the marker loop around the Ko-fi link (irregular blob radius), the drawn rings and circles (SVG strokes with round caps), the rubber stamp's 4px corners, the staple's 2px ends. Rotation is part of the shape language: the sheet at -0.6deg, the scene frame at +0.8deg, the language stamp at +2deg, the pinned photocopy at +1.6deg, tape at -24 to -38deg, stamps at -7deg. The slider track is torn tape (`clip-path` with ragged ends).

## Components

### Buttons
Heavy, printed, unmistakable.
- **Shape:** sharp rectangle (0 radius).
- **Download (primary):** a toner-black block with lime reversed type, Archivo 900 condensed to 85%, uppercase, with a stroked down-arrow SVG. `20px 28px 20px 24px` padding (18px all round on mobile).
- **Hover / Focus:** lifts 2px and tilts -0.6deg with a deeper shadow; the arrow drops 3px; press nudges down 1px. Easing is the shared landing curve over 0.45s. Focus is the global 3px magenta outline at 3px offset.
- **Secondary:** text links in Courier Prime 700 with a 2px underline at 4px offset, turning magenta on hover.

### Chips (preset tick-boxes)
- **Style:** a 22px empty square with a 3px toner border, followed by the preset name in Courier Prime 700 16px; no background.
- **State:** selected draws a magenta marker tick (5px stroke, rotated 40deg) that scales in over 0.35s; hover underlines the label. They form a radiogroup (`role="radio"`, `aria-checked`).

### Inputs / Fields (tape slider)
- **Style:** a range input whose track is a 30px masking-tape strip with torn ends and whose thumb is an 18 x 44px toner bar tilted 4deg.
- **Focus / Active:** dragging straightens the thumb to -2deg and stretches it 8%; focus uses the global magenta outline.

### Navigation
- **Style:** brand (logo + Archivo 900 at 112% width, 21px) then Courier Prime 700 underlined links, all above a 4px toner rule. The language switch is a rotated stamp: a 3px toner-bordered pair of ES/EN buttons where the active one is filled toner with lime text.
- **Mobile:** under 720px the text links hide; brand and language stamp sit at either end.

### Tear-off tabs (signature)
The footer is the classic flyer fringe: ten vertical tabs separated by 3px dashed cuts, each reading the brand (Archivo 900, 16px) and "Download" (Courier Prime 700, 14px) rotated vertically. Each tab is a real download link. Hover shades the paper and drops it 4px; clicking tears it away (rotates to 206deg, flies up 240px, fades) and leaves its gap. Reduced motion disables the tear.

### Photocopied demo scene (signature)
A black SVG scene inside a 4px toner frame, desaturated and run through a real SVG gamma filter driven by the tape slider (1.00–2.40). As gamma crosses each threshold, a magenta marker circle draws itself around a hidden figure; a readout below prints gamma and "n/3 in sight" in huge condensed numerals over a 3px rule. A white speckle layer (screen blend) keeps it looking xeroxed.

### Rubber stamp and marker loop
- **Stamp:** Archivo 900 18px at 85% width, 0.08em tracking, uppercase, magenta 3px border, 4px corners, -7deg, 88% opacity, roughened edge. Used beside a heading to flag "read first".
- **Marker loop:** Permanent Marker link wrapped in a hand-drawn magenta oval, -3deg; on hover it tilts to -6deg and grows 6%.

### Lists, rules and notes
- **Checklist:** pre-ticked 22px boxes with magenta marker ticks, Archivo body with a bold lead.
- **House rules:** numbered lines (condensed 900 numerals, 28px) between 2px toner rules; one line carries a 28% magenta highlighter swipe.
- **Errata:** typed Courier paragraphs hanging off a 2px toner left rule.
- **Pinned photocopy:** a cropped app screenshot printed as a grayscale negative, multiplied onto the paper, in a 4px toner frame with a tape strip and a marker caption.

## Do's and Don'ts

### Do:
- **Do** keep the page a single fluoro-lime sheet (#d8ff3a) on the painted door (#2a2e29); new sections are new zones of the same sheet, divided by a dashed cut or a roughened 6px rule.
- **Do** set large type in Archivo 900 and move hierarchy along the width axis (125% for heads, 62–85% for numerals, the promise line and buttons).
- **Do** use magenta (#c4004e) only as marker: circles, ticks, short rotated handwritten notes, stamps, hover and focus.
- **Do** make controls physical: tick-boxes for choices, tape for ranges, tabs for repeated calls to download.
- **Do** use the landing easing `cubic-bezier(0.16, 1, 0.3, 1)` for every land, draw, tick and tear, and drop each to its end state under `prefers-reduced-motion`.
- **Do** straighten the sheet (no rotation, no landing animation) under 760px.

### Don't:
- **Don't** turn the page dark, add neon glow, or use a screenshot as the hero; darkness lives only in the door and the demo scene.
- **Don't** introduce rounded cards, pills or soft UI containers; printed forms are square with toner borders.
- **Don't** fill a button or block with magenta, or set body copy in marker.
- **Don't** add drop shadows to printed elements; only objects stuck on the paper (sheet, tape, staple, pasted frames, the ink block) cast them. The toner ghost on large print is misregistration, not elevation.
- **Don't** load fonts from a CDN; Archivo, Courier Prime and Permanent Marker are self-hosted in `site/fonts/`.
- **Don't** apply this system to the desktop app in `app/`, which has its own monochrome system.
