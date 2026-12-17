# MONET GARDEN · Portal design system

Staff-only sales and operations portal for MONET GARDEN SDN BHD (florist, Kuching).
Feeling: **warm, premium, calm** — a florist's brand, not a generic SaaS dashboard.
Tokens live in `app/globals.css` (`:root`, `--mg-*` and `--fs-*`). Use the names, never raw values, in new work.

## Color

| Token | Value | Role |
|---|---|---|
| `--mg-color-brand-wine` | `#761F2D` | Primary: main buttons, links, active nav, key figures |
| `--mg-color-brand-wine-deep` | `#4B111D` | Hover on primary; dark end of banner gradients |
| `--mg-color-brand-rose` | `#A74752` | Accent, used sparingly (chart secondary, highlights) |
| `--mg-color-accent-gold` | `#F3C9A8` | "Today" ring on schedule cards only |
| `--mg-color-surface-canvas` | `#F7F5F3` | Page background |
| `--mg-color-surface-default` | `#FFFFFF` | Cards, inputs |
| `--mg-color-surface-subtle` | `#F8F4F2` | Stat tiles, quiet panels |
| `--mg-color-text-primary` | `#231F20` | Body and headings |
| `--mg-color-text-secondary` | `#766F70` | Supporting text (4.9:1 on white) |
| `--mg-color-border-default` | `#E9E2E0` | Card and table borders |
| `--mg-color-status-success` | `#28734F` | Delivered / collected, booked |
| `--mg-color-status-warning` | `#967312` | Scheduled, pending |
| `--mg-warn` | `#B54708` | Overdue |
| `--mg-color-status-info` | `#4C6D8C` | Contacted (marketing) |

Rules: one primary (wine). Status is never shown by color alone — always with a word ("Overdue", "Scheduled").
Dark surfaces are only the page banners, the dashboard film and the Upcoming 7 Days panel: wine gradient
(`#2A0B12 → #4F1422 → #761F2D`), white text. No other gradients.

## Typography

- **Display:** Cormorant Garamond 600 (italic 500 for the second line). Page banner titles, login and dashboard greetings, festival names. Never for body text or numbers.
- **UI:** Inter (self-hosted, variable). Everything else. Numbers use `font-variant-numeric: tabular-nums`.

| Token | Size | Use |
|---|---|---|
| `--fs-2xs` | 11px | Eyebrows (uppercase, letter-spacing .14–.18em, weight 700) |
| `--fs-xs` | 12px | Table headers, captions, chips |
| `--fs-sm` | 13px | Buttons, nav, secondary text |
| `--fs-md` | 14px | Body, inputs |
| `--fs-lg` | 16px | Card titles, emphasised values |
| `--fs-xl` | 18px | Section headings |
| `--fs-2xl` | 22px | KPI values |
| `--fs-3xl` | 28px | Page titles (non-banner), big figures |
| `--fs-4xl` / `--fs-display` | 28–48px fluid | Hero figures |

Banner titles: Cormorant `clamp(40px, 4vw, 54px)`. Weights in use: 400, 500, 600, 700.

## Spacing

4-based scale: `--mg-space-1` 4 · `2` 8 · `3` 12 · `4` 16 · `5` 20 · `6` 24 · `8` 32 · `10` 40 · `12` 48.
Cards pad 20–22px (16px on phones). Gap between cards 12–16px. Sections 18–20px apart.
Content is fluid beside a 248px sidebar; below 900px the sidebar becomes a top bar with a Menu button.

## Shape and depth

Radius: `--mg-radius-sm` 8 (chips, small controls) · `md` 12 (inputs, buttons, tiles) · `lg` 16 (cards) · 18–20 (banners) · `pill` 999 (status pills, login button).
Shadows: `--mg-shadow-card` for cards, `--mg-shadow-pop` for popups. Borders do most of the work; shadows stay soft.

## Components

- **Buttons:** `.primary` (wine fill, white text) · `.btn` (white, border) · `.danger` · `.whatsapp`. Height `--mg-btn-h` 40px (`--mg-btn-h-sm` 32px). On dark banners `.btn` is translucent white with a white border. Focus: 2px wine outline. Disabled: 60% opacity.
- **Page banner** (`.top.pageBanner` + `<BannerMedia/>`): eyebrow `MONET GARDEN · SECTION`, Cormorant title, one-line sub; primary actions bottom-left, back/secondary (`.bannerAside`) bottom-right.
- **Segmented control** (`.segmented`, 32px): switching views or periods. Active = white pill, wine text.
- **Chips** (`.sourceChip`, quick filters): 34–36px, pill, active = wine fill.
- **Inputs:** 40–48px, radius 12, border `#DDD0D2`, wine focus ring. Login uses the underline variant.
- **Cards / tiles:** white, 1px border, radius 14–16. Stat tiles on `surface-subtle`.
- **Status pills:** Scheduled (amber), Delivered / Booked (green), Contacted (blue), Cancelled / Skipped (grey).
- **Tables:** sticky-free, scroll inside their card on phones.
- **Copy:** Title Case for headings, buttons, tabs and labels; sentences for descriptions and empty states.

## Imagery and icons

- Brand mark: the five-petal VI flower (`components/Icons.tsx` → `VIFlower`) — icon, banner watermark, print watermark.
- Photography: the brand film / still (managed in Settings) behind banners and the dashboard; always under a wine shade so white text passes contrast.
- Icons: inline 24px stroke icons (1.8px, round caps), `currentColor`. No emoji.
- Print (tickets, reports): letterhead from `lib/letterhead.ts`, wine rule, faint VI watermark.
