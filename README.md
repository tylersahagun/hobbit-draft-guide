# The Hobbit · Draft Guide (website)

A static, Obsidian-style website built from the `Personal/Projects/MTG-Draft` folder of the Obsidian vault. The vault is only read; the site is written to `docs/` and served by GitHub Pages.

## Update after editing in Obsidian

```bash
./publish.sh
```

`./publish.sh --local` rebuilds without pushing. Preview with `python3 -m http.server 8765 --directory docs`.

## What it supports

- Notes: wikilinks (with aliases and `\|` in tables), sized image embeds, callouts (folding ones fold), tables, task boxes (ticks are saved in each browser), external links.
- Canvases: text, image and file cards, groups, labelled arrows, colours. Drag to pan, pinch or Ctrl/⌘ + scroll to zoom, double-tap or double-click to zoom in.
- Phones: one column, cards shrink to sit side by side, sidebar slides over, search, Add to Home Screen, offline after "Save for offline use".
- iPhone Duo and other wide touch screens: open-book view. The page you read sits left of the fold; cards and links you tap open on the right. Folding or rotating keeps your place. The split button in the header turns it on or off on any screen 860 px or wider.

## Files

- `build.mjs` – the generator (Node, uses `marked`).
- `src/` – stylesheet, page script, canvas viewer, offline worker, icons.
- `docs/` – generated site. Don't edit by hand.

Unofficial fan content. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
