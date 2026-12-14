# Michael's Personal Website

Personal site for a Computer Engineering student at Queen’s University.

A scroll-driven 3D journey, live at [mizueng.ca](https://mizueng.ca).

`main` is the live site, currently an early version of the journey. New work happens on the
`Radiance` branch until it is finished. The planning notes are kept outside this repository.

## Tech stack

- [Next.js 16](https://nextjs.org/) (App Router), React 19, TypeScript
- Three.js, React Three Fiber, drei, postprocessing
- GSAP + `@gsap/react` (ScrollTrigger, ScrollSmoother, SplitText)
- Plain CSS / CSS Modules with palette variables

Requires Node.js 20.9 or newer.

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev`: start the dev server
- `npm run build`: create a production build
- `npm run start`: run the production build
- `npm run lint`: run ESLint

## Structure

```
app/
├── layout.tsx            what every page shares: fonts, styles, the one 3D canvas
├── page.tsx              the journey: five chapters on one scroll
├── projects/ education/ about/
│                         a page of its own for each project, year and part of About
├── @modal/               the same pages when opened from the journey, shown over it
├── globals.css           palette variables, base styles
└── sitemap, robots, icons and the share image (generated)
components/
├── canvas/               the one fixed <Canvas> (World), the camera's path (CameraRig, layout),
│   │                     the film effects (Film) and getting everything ready behind the loader (WarmUp)
│   └── scenes/           what each place looks like: Void, Narthex, Rotunda, Dawn, Embers, Bonfire and others
├── chapters/             the text of each chapter, the scroll timeline (Journey), full-screen overlays
├── projects/             one folder per project; each owns its presentation
├── subpage/              the pages opened from a chapter
└── ui/                   menus, the deck of project cards, the lift's medallion, the loader
content/                  all text and data (TODO(content) marks placeholders)
lib/                      scroll position, quality, the palette, page data for search engines, and the
                          timing of each chapter
shaders/                  .glsl, imported as text through loaders/glsl-loader.js
```
