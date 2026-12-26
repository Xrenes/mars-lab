# MARS Lab Website

Website for **MARS Lab (Multidisciplinary Action Research Lab)**: a dark, premium site with interactive 3D scenes on every page. Plain HTML/CSS/JS with no build step, ready for GitHub Pages. It also works when you open `index.html` straight from your computer.

## What's on each page
| Page | 3D scene (drag to rotate, grab objects to throw them) | Animated layouts |
|------|------|------|
| `index.html` | Mars with a particle ring and 4 orbiting objects | Word-by-word headline, marquee, 3D stacked "action research cycle", tilt bento cards, partner marquee, CTA with moving border |
| `projects.html` | Floating glossy crystals inside a wireframe cage | Filterable project cards, publications list |
| `team.html` | Connected node network (lines stretch as you pull a node) | 3D flip cards (hover, tap or Enter) |
| `contact.html` | Dotted globe with orbiting satellites | Glass form with floating labels |

All pages share a page-transition curtain, scroll progress bar, hide-on-scroll header, custom cursor and magnetic buttons. Motion is reduced automatically for visitors who turn on "reduce motion" in their OS settings.

## Files
```
index.html, projects.html, team.html, contact.html
css/style.css        Design tokens (colours, fonts, spacing at the top), header, footer, global effects
css/components.css   Hero, cards, 3D layouts, page sections
js/main.js           Page animations and interactions (no libraries)
js/scene/kit.js      3D helpers: procedural Mars texture, stars, glow, materials
js/scene/core.js     3D engine: renderer, camera, drag/rotate interaction
js/scene/scenes.js   The four 3D scenes (one function per page)
js/scene/boot.js     Starts the scene named in <body data-scene="...">
```
3D uses [three.js](https://threejs.org) r149 from the jsDelivr CDN, pinned with an integrity hash. If WebGL is unavailable, a CSS planet is shown instead.

## Deploy on GitHub Pages
1. Create a repo on GitHub (for example `mars-lab`).
2. Upload everything in this folder to the repo root.
3. Repo → **Settings → Pages** → Source: `Deploy from a branch` → `main` / `(root)` → Save.
4. The site goes live at `https://<username>.github.io/<repo>/` within a minute or two.

## Updating content
- **Text**: edit the HTML files directly. Header and footer are repeated in each page, so change all four.
- **Team photos**: in `team.html`, replace `<div class="avatar" aria-hidden="true">AB</div>` with `<img class="avatar" src="images/name.jpg" alt="">`.
- **Projects**: copy an `<article class="card tilt project ..." data-cat="ai">` block. `data-cat` must match a filter button's `data-filter` (`ai`, `health`, `env`, `edu`).
- **Numbers on the homepage**: change `data-count="12"` (and the text inside) on the stats.
- **Colours**: change `--mars`, `--mars-2` and `--ice` at the top of `css/style.css`. 3D object colours are the hex values in `js/scene/scenes.js`.
- **Contact form**: it currently opens the visitor's email app (`mailto:`). To receive messages in an inbox, create a free form on Formspree, set the form's `action` to its URL and remove `enctype="text/plain"`. The page's Content-Security-Policy already allows `https://formspree.io`.
- If you add another external script, font or image host, add it to the `Content-Security-Policy` meta tag in each page's `<head>`.

## Placeholders still to replace
Team names, roles and bios · project titles and descriptions · publications · partner names · news items · email, address and office hours · social and university links · the stats numbers.

## 3D models (NASA)
`models/` holds Draco-compressed GLB files from [nasa/NASA-3D-Resources](https://github.com/nasa/NASA-3D-Resources):
MRO, Ingenuity, CubeSat (home and contact) and Perseverance (research). They load through `NS.attachModel` in `js/scene/kit.js`.
Models need an http server. Opening the pages from `file://` shows the simple placeholder shapes instead.
Preview locally with `python -m http.server` and open http://localhost:8000.

## Libraries (self-hosted)
`vendor/three/` holds three.js r147 (MIT licence), its GLTF and Draco loaders, and the Draco decoder, copied from the official package, so the site needs no CDN.
To preview locally, double-click `preview.bat` (it needs Python). It opens http://localhost:8000.
