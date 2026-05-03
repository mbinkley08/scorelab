---
issue: #7
topic: Tailwind v4 — Custom Design Tokens with @theme and @theme inline
---

## ELI5

In Tailwind v4 there's no `tailwind.config.js`. You declare your own color names directly in CSS with a `@theme` block, and they become real Tailwind utilities — `bg-brand-navy`, `text-brand-teal`, etc. — just like the built-in ones.

## Core Concepts

### The two @theme forms

**`@theme { }`** — registers a new token AND creates a CSS custom property for it.

```text
@theme {
  --color-brand-navy: #1E3A5F;
}
```

This creates `--color-brand-navy` as an actual CSS variable AND generates utilities like `bg-brand-navy`, `text-brand-navy`, `border-brand-navy`, `ring-brand-navy`, etc.

**`@theme inline { }`** — generates utilities that inline the value directly. No new CSS variable is created. When the value is a `var()` reference, the reference is inlined into each utility instead.

```text
@theme inline {
  --color-primary: var(--primary); /* bg-primary resolves to whatever --primary is */
  --color-brand-teal: #0D9488;    /* bg-brand-teal inlines the hex value */
}
```

ScoreLab uses `@theme inline` for both patterns because the existing file already uses it for dark-mode-aware tokens. Literal values work fine there.

### Naming prefix controls which utility type is generated

Only `--color-*` variables become Tailwind color utilities. Other prefixes generate different utility types:

| Prefix | Tailwind utilities |
|---|---|
| `--color-*` | `bg-*`, `text-*`, `border-*`, `ring-*`, `fill-*`, `stroke-*` |
| `--font-*` | `font-*` (font-family) |
| `--spacing-*` | `w-*`, `h-*`, `p-*`, `m-*`, `gap-*`, etc. |
| `--radius-*` | `rounded-*` |

### Using custom tokens in JSX

After registering `--color-brand-navy` and `--color-brand-teal`:

```text
className="bg-brand-navy text-white"
className="border border-brand-teal text-brand-teal"
className="hover:bg-brand-teal hover:text-white"
className="focus-visible:ring-brand-teal"
className="bg-brand-navy/10"   /* opacity modifier works too */
```

All standard variants (`hover:`, `focus:`, `dark:`, responsive, `aria-*`, etc.) work automatically.

### Overriding built-in tokens like --primary

Tailwind v4 uses `oklch` internally for its built-in color scale. When overriding a built-in token in `:root`, use `oklch()` to stay consistent — hex will technically work but can behave unexpectedly in color mixing operations.

```text
:root {
  --primary: oklch(0.335 0.076 254); /* deep navy #1E3A5F */
}
```

For *new* custom tokens, hex is fine:

```text
@theme inline {
  --color-brand-navy: #1E3A5F;  /* new token — hex works */
}
```

## Gotchas

- Can't define `@theme` and `@theme inline` in the same block — they're separate at-rules. You can have both in the same CSS file, just as two separate blocks.
- Changing a CSS variable referenced in `@theme inline` updates all utilities that resolve through it — this is how dark mode works on tokens like `--color-primary: var(--primary)`.
- The opacity modifier (`/10`, `/50`, etc.) works on custom tokens but requires the value to be a valid color. Hex values support it natively; `var()` references may not if the underlying variable isn't in a color format Tailwind can parse.
- `@theme inline` with a literal value inlines the color into every generated utility class — slightly larger compiled CSS than using a CSS variable reference, but negligible in practice.

## ScoreLab Usage

In `app/globals.css`:

```text
@theme inline {
  --color-brand-navy: #1E3A5F;
  --color-brand-teal: #0D9488;
  /* ... rest of existing tokens ... */
}

:root {
  --primary: oklch(0.335 0.076 254); /* updated from shadcn default to brand navy */
}
```

`bg-brand-navy` and `bg-brand-teal` are used throughout `LandingPage.tsx` for the hero, pricing card headers, CTA buttons, feature icons, and nav. `--primary` being navy means all default `<Button>` components pick up the brand color automatically.
