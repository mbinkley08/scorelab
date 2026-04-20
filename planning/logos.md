# Logos — ScoreLab

---

## Files

All logo files live in `planning/logos/`. SVG files are the source of truth — infinitely scalable and what you hand a designer or developer. PNGs are exported at 2x resolution for use in contexts that don't support SVG.

| File | Format | Use |
|---|---|---|
| `scorelab_logo.svg` | SVG | Primary logo — wordmark + tile, light backgrounds |
| `scorelab_logo_2x.png` | PNG (2x) | Primary logo raster — light backgrounds |
| `scorelab_logo_dark.svg` | SVG | Primary logo — dark/colored backgrounds |
| `scorelab_logo_dark_2x.png` | PNG (2x) | Primary logo raster — dark backgrounds |
| `scorelab_icon.svg` | SVG | Icon/mark only — favicons, app icons, small placements |
| `scorelab_icon_2x.png` | PNG (2x) | Icon raster — favicons, app icons, small placements |

---

## Usage Guidelines

- **On white or light backgrounds:** use `scorelab_logo.svg`
- **On dark or colored backgrounds:** use `scorelab_logo_dark.svg`
- **Favicon and small placements (32px and under):** use `scorelab_icon.svg` — the full wordmark does not read at small sizes
- **Never stretch, distort, or recolor the logo** outside of the approved light/dark variants
- **Minimum size:** the full wordmark should not appear smaller than 120px wide; below that, use the icon only

---

## Designer Note — Typography

> The font rendering in these files uses **Georgia** (serif) and **Courier New** (mono) because those are universally available in the generation environment. The actual execution should use a commissioned or licensed typeface.
>
> The direction to brief your designer on: a **confident slab or humanist serif** for "Score" paired with a **geometric mono or tight-tracked sans** for "SCORELAB" inside the tile. That pairing is what gives the concept its personality.

When a final typeface is selected and licensed, the SVGs should be redrawn with the correct font or with text converted to outlines so the files have no font dependency.

---

## Source Files

The SVGs in this folder are the working source files. When a designer produces a final version with proper typography, replace these files and note the date and designer in a commit message. The PNG exports should be regenerated from the final SVGs at that time.
