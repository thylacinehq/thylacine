# Design

Single page. HTML and CSS, the ASCII scene renderer (`ascii/thylacines.js` with its data in `ascii/roto-data.js`) and one vanilla script (`script.js`). No libraries, no build step. Dark only. The script turns the page into a scroll-scrubbed film of type over the scene; with reduced motion the page is a plain stacked document under a still frame of the scene, and without JS it is the same stacked document on a plain background.

## Idea

A company page that plays like a short film. One stage stays pinned while scroll moves the type. Copy lands one idea per screen. Structure taken from a reference the user pointed at (EnduroSat's space service page): pinned stage, headline swaps, a progress rail, a boxed CTA. Nothing else is borrowed.

## The stage

The stage is the ASCII thylacine scene from github.com/CodedRichy/AsciiTasmanianTigers (live at codedrichy.github.io/AsciiTasmanianTigers/?theme=dark): a windy eucalypt grassland drawn in monospace cells, with two adult thylacines and a young one walking through it. It is copied into `ascii/` with a credit comment at the top of each file, and runs in its dark theme (`window.THYLA_THEME = "dark"` is set before it loads). The caption from the original page is not carried over.

Changes from the original, all listed in the header comment of `ascii/thylacines.js`: it is wrapped in a function, draws into `canvas#thyla-ascii` inside the stage and sizes to that canvas's box, reads pointer positions relative to it, ignores clicks on links and buttons, and with `prefers-reduced-motion` paints one still frame (about three seconds into the walk) and never starts its loop. The canvas is `aria-hidden`.

### What it replaced, and why

Until this change the stage was a bar film: a row of stripes that gathered, as you scrolled, into a thylacine drawn from vertical bars, which walked and opened its jaws at Contact (`thylacine.js`, `tools/thylacine.mjs`, a static SVG fallback in `index.html`). Rishi wanted the company page and his portfolio to share one theme built on the ASCII scene he made, so the scene replaces the bar animal. The bar model, its generator and the SVG fallback were removed; they are in the git history before this branch.

The scene runs on its own clock. Scroll no longer drives the animal: it only moves the type and the rail. This is a trade. The old film tied every scroll step to the animal's stride; the new stage is livelier and matches the portfolio, but it does not respond to scroll. Clicking the grass still makes a burst that spreads and fades, and nearby thylacines bolt, as in the original.

## The mark

Five even vertical bars, the middle one amber: header mark and favicon. Kept from the bar film. The dim bars now use the coat colour.

## Readable over the scene

The type sits over a moving picture, so each piece of type carries its own veil: a pseudo-element behind it in the page background colour at 86% (`--veil`), with a soft box-shadow edge. Veils sit behind the eyebrow and headline, the section label, each heading, list, link block, the nav links, the rail and the CTA. They move and fade with their text, so the rest of the scene stays at full strength. The section label is lifted above the block below it (`z-index: 1`) and its own veil is pulled upward, because the block's veil would otherwise dim the label and the label's veil would dim the block's first line. The Contact button keeps a lighter 60% fill (`--veil-soft`).

Measured at 360, 768 and 1440, every frame, against the brightest pixel inside each text box (text hidden, scene left running, 4 samples per frame about a second apart), and again as a worst case with every scene pixel replaced by the brightest colour the scene draws (the pale coat tile, #ebd5ab), so the numbers hold wherever an animal walks:

| Text | Live scene, lowest | Worst case, lowest |
|---|---|---|
| List items (body) | 10.37:1 | 9.33:1 |
| Headlines | 9.43:1 | 7.22:1 |
| Eyebrow and section labels | 8.55:1 | 7.12:1 |
| Links (Contact) | 7.55:1 | 6.73:1 |
| Nav | 12.81:1 | 9.33:1 |
| Rail labels | 10.12:1 | 9.33:1 |
| CTA | 12.49:1 | 11.68:1 |
| Contact button | 15.44:1 | 5.39:1 |

## Tokens

All colour is OKLCH, defined once as custom properties on `:root`, converted from the shared Color Hunt palette (hex kept in comments). The same palette is used on the portfolio. The renderer keeps its own literal colours, which are the same palette.

| Token | Hex | Use |
|---|---|---|
| `--bg`, `--bg-clear` | #1f150c | page and stage, the scene's own background |
| `--deep` | #000000 | arrow on the amber CTA |
| `--ground` | #1b211a | stacked sections and footer below the hero (reduced motion, no JS) |
| `--grass`, `--grass-hi` | #628141, #8bae66 | defined for parity with the portfolio; the scene draws them itself |
| `--coat`, `--coat-hi` | #e1dcc9, #ebd5ab | the mark's dim bars; `--coat-hi` is the worst-case colour for contrast |
| `--stripe`, `--stripe-deep` | #412d15, #2a1a0e | hairlines and button border (`--rule`), rail track |
| `--accent` | #f4ae52 | eyebrow, labels, links, CTA, rail fill, focus ring |
| `--ember` | #d4621a | defined for parity; the scene uses it for the sun halo and grass bursts |
| `--text`, `--text-dim` | #fef3e2, #e1dcc9 | headings and body; lists, nav, rail |
| `--veil`, `--veil-soft` | #1f150c at 86% and 60% | text veils, Contact button |

## Type

Instrument Sans 700, uppercase, tight tracking for headlines; 400 and 500 for body and nav. Geist Mono 600 for the small labels: eyebrow, section labels, rail numbers, footer. Instrument Serif for the section headings of the stacked fallback. All self-hosted woff2 in `fonts/`. Fluid sizes with `clamp()`.

## Motion

Eight frames, in the order a hiring visitor wants them: Thylacine (the promise and one action), Work (TargetX, the one working product, with its real screens and numbers), Proof (three checkable claims about it), Brief (what a brief needs), Next (problems worth solving, each with a stage label: Live or Research) Clients (custom work), Process (brief to running) and Contact (the ask and the form). About 1.15 screens of scroll each. Each frame holds for the last 30% of its stretch, so a frame lands and stays.

Type is fully solid while its frame is on screen (opacity 1 until 0.42 of a frame away), then a quick swap at the half-way point: one block is gone by 0.5 and the next is full by 0.58. There is no empty screen between frames; an earlier version left a short beat of bare scene and a reviewer read it as broken. An earlier version faded linearly across the whole sweep, so mid-scroll the type sat grey, blurred and half-transparent over busy ASCII; that read as broken and was removed, along with the blur. Headings are split into words that arrive from below on a short stagger (5rem of travel per frame of distance, not 9); blocks lift and scale slightly as they leave. The scroll position is eased, so a flick never jumps a frame. The GitHub box shows only on the middle frames (class `cta-hide` on the root hides it on the hero and on Contact, where it would crowd the action and the form).

The scene animates on its own the whole time. With `prefers-reduced-motion: reduce` nothing is pinned or animated: the hero shows a still frame of the scene, the sections stack on `--ground`, ending in a small footer. Turning reduced motion on while the film is open reloads the page. Turning it off on the stacked page starts the scene moving but keeps the stacked layout until the next load.

## Performance

One full-screen renderer only. The old bar canvas, its sky layer and the grain overlay are gone. In headless Chromium at 1440x900, with 40 clicks and scrolling, main-thread time per frame on this page was at or below the original ASCII page under the same load (style recalc about 0.45 ms per frame). Device pixel ratio is capped at 2 by the renderer.

## Accessibility

Visible focus ring on every link and rail button (2px accent outline, 4px offset). Inactive frames are `inert`. Split headings keep their text in `aria-label`. The canvas is `aria-hidden`. One `h1`, then `h2` per section. Body links are underlined.

## Checks

Screenshots at 360, 768 and 1440 for every frame, plus the reduced-motion page. Console errors and horizontal overflow checked at each size. Contrast measured as above.

`og.png` and its source `tools/og.html` still show the earlier palette and a row of bars; they were not changed here.


## Conversion brief (2026-12-02)

The page has one job: a visitor should land and think "I need to see their work, and I'd work with them if it's good." So the hero ends in a single action (See the work), Work comes second and shows the real thing (TargetX's own screenshots from its public README, in `work/`). TargetX is the only working project, so it is the only one listed; prototypes and experiments (Receipts, DeadWax, CVB) are deliberately left off, the header button says Work with us, and Contact leads with an ask and the form, with the email as a fallback.

## Security

See `SECURITY.md`. `_headers` carries a strict CSP (own scripts, styles, fonts and images; Turnstile only from challenges.cloudflare.com), so there is no inline `<style>` or script anywhere; `404.html` uses a class in `style.css`. The form posts to `functions/api/contact.js`, never to a third party, and the Web3Forms key is not in the page.

## Borrowed elements (2026-12-02)

From the reference pages, in spirit and in our own palette, each with a job: a status chip on the hero (InterGest), a highlighter block on the last word of the headline and a rotating seal on the screenshot (Free Agency), a stats strip of real README numbers, and numbered steps for the process. Not borrowed: promise chips ("No contracts"), offset-shadow buttons, gradient text.
