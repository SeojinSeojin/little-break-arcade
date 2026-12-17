# Design notes

**Subject:** a small, cozy arcade of mostly 3D diorama puzzle games. **Audience:** people looking for a free
game to play right now, mostly on phones and laptops. **Job:** get them into a game in one tap, and help
them find the next one.

## The one bold device: paper tickets

Every game is a paper arcade ticket. The real gameplay frame is printed on a mat in the game's own colour
(`accent` in the catalog), then a dashed tear line with two punched notches, then the stub with the facts.
On phones the ticket turns sideways (picture left, vertical tear line). The wordmark is a ticket stub with a
leaf. Everything else is kept quiet so the screenshots stay the focus.

## Tokens

| Name | Hex | Use |
|---|---|---|
| Oat paper | `#F7EEDC` | page background, with a ~1 KB SVG grain |
| Ticket paper | `#FFFBF3` | cards, panels |
| Bark ink | `#2F2A22` | text |
| Moss | `#46663F` | primary actions that aren't Play, links, selected chips |
| Pumpkin | `#E0782F` | **Play only** (dark text on it for contrast) |
| Berry | `#B4434A` | favourites |

Type: **Bricolage Grotesque** (display, variable) and **Atkinson Hyperlegible Next** (body), self-hosted
through Fontsource, so there are no requests to Google Fonts.

## Review against the brief (from the `frontend-design` skill)

The first plan used a high-contrast serif display. The skill lists cream + high-contrast serif + terracotta as the
most common generated look. The brief asks for cream and orange, so those stay, but the serif became a
grotesque, the orange is kept to the Play button, and the ticket became the identity.

## Rules kept

- Hero is compact: on a 1440×900 screen the hero ticket and the start of the next section are visible.
- Motion: one page-load moment (the hero ticket slides up as if printed) and feedback on actions. All of it
  is off under `prefers-reduced-motion`.
- No fabricated numbers: no player counts, ratings or "popular" lists. Featured order is an editorial choice.
- Touch targets are at least 40–44 px. Focus is a 3 px blue ring and is never removed.

## Visual refinement pass (after the first rendered screenshots)

1. Hand-picked row showed 3 of 4 slots → now 4 picks.
2. The hidden toast leaked into full-page renders → `visibility: hidden` when idle.
3. "Today's game" panel was mostly empty → the pick is shown as a large framed screenshot.
4. Mobile pages were very long (10 full-width tickets, about 9,500 px) → sideways tickets on phones, about 6,200 px.
5. The phone layout widened to 708 px because a non-wrapping chip row sat inside a `<fieldset>`
   (fieldsets default to `min-width: min-content`) → `min-width: 0`. The e2e overflow check now compares
   against the real viewport width.
6. Thumbnail crops tuned per game (`thumbCrop`) so boards fill the 16:10 frame without HUD fragments.
