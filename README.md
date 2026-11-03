# Thylacine

The company page for Thylacine, a studio that makes software products and takes custom work. Live at https://thylacinehq.github.io/thylacine/, moving to https://thylacine.site.

## What it is

A single static page. Behind it, thylacines walk through a windy grassland drawn in ASCII, and the copy changes as you scroll. The page lists what the studio builds, says no projects are listed yet, and gives a contact email. With reduced motion it falls back to a plain stacked page under a still frame of the scene; without JavaScript, the same page on a plain background.

## Status

Live on GitHub Pages. There are no tests and no build step.

## Stack

HTML, CSS and vanilla JavaScript. No libraries and no dependencies. The scene in `ascii/` is copied from [AsciiTasmanianTigers](https://github.com/CodedRichy/AsciiTasmanianTigers) (MIT). Fonts are Instrument Sans, Instrument Serif and Geist Mono, served from `fonts/`.

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8000
```

Then visit http://localhost:8000.

`DESIGN.md` has the design notes: the stage, the colour tokens, and the contrast measurements. `tools/og.html` is the source for `og.png`.

## License

All rights reserved.
