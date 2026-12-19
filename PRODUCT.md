# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Competitive PC gamers on Windows 10/11 who play shooters (CS2, Valorant, Tarkov and similar) and want to see enemies hiding in dark areas. They currently pay for a gamma utility, fiddle with the NVIDIA control panel, or do without. Spanish- and English-speaking.

## Product Purpose

GammaLibre is a free, open-source Windows app that adjusts the screen's gamma, brightness, contrast, vibrance and color while gaming. Success: a player downloads it, applies a preset in one click and sees what they couldn't see before, without paying.

## Positioning

Everything paid gamma tools offer, free, with no Pro version and with the source code public. Presets are made and shared by other players, per game, with before/after captures. Donations are optional.

## Operating Context

- The player runs a game in the foreground; GammaLibre lives in the tray and switches preset when the game's .exe takes focus.
- Hotkeys, mouse side buttons and a Stream Deck plugin change presets in-game.
- Presets travel as `OG1-…` share codes on Discord/Reddit, and as `.cube` LUTs for OBS.
- Distribution: GitHub Releases (NSIS installer), auto-update from the app. Landing on GitHub Pages.

## Capabilities and Constraints

- Gamma ramp, exposure, gamma, brightness, contrast, shadows, highlights, black lift, temperature, tint, RGB, editable curves.
- NVIDIA vibrance via NVAPI; software saturation on AMD/Intel. Black & white and colorblind filters. HDR handled via the Windows color matrix.
- Blue light filter with sunset/scheduled automation; dim; monitor brightness/contrast/sharpness via DDC/CI.
- Community gallery (Supabase + Discord login).
- Does not inject into games. Installer is not code-signed yet (SmartScreen warning).
- Landing must be bilingual: auto-detects browser language (ES/EN) with a manual switch.

## Brand Commitments

- Name: GammaLibre. Monochrome logo in `app/public/logo.svg`.
- Must not use GammaBoost's name, logo, copy or imagery.
- Voice: direct, rioplatense Spanish (voseo) in ES; plain, direct English in EN. No hype.
- Donate link: https://ko-fi.com/lucasgomez38167

## Evidence on Hand

- App screenshot: `site/assets/app.png`.
- No testimonials, user counts, download numbers or benchmarks exist yet; do not invent them.

## Product Principles

1. Free means free: nothing locked, no account required.
2. Safe by construction: open source, no injection, always restores the screen on exit.
3. Show, don't claim: the effect must be visible in seconds.
4. The community makes it better: presets per game from other players.
