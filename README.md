# Voxel Bed Wars · Multiplayer v8.1

A voxel BedWars / PvP game built on Three.js. It was originally a single
~900 KB HTML file; the source now lives in small, focused files under `src/`
and is assembled back into one portable HTML file.

## Quick start

```bash
npm run dev      # build + serve on http://localhost:5173 (rebuilds on change)
npm run build    # write dist/index.html
npm run check    # validate the source tree without writing anything
```

No dependencies are needed beyond Node.js 18+.

Open `dist/index.html` directly in a browser, or serve it. The game loads
Three.js from a CDN, so an internet connection is required.

## Making a change

```bash
npm run dev      # play/test locally; rebuilds whenever you save a file
# ...edit files under src/...
git add .
git commit -m "short description of the change"
git push
```

Pushing to `main` triggers the GitHub Actions workflow, which rebuilds the game
and deploys it to GitHub Pages. Nothing is uploaded until you commit and push -
`git add .` only stages the changes.

## Layout

```
src/
  index.template.html   document skeleton + @include-dir markers
  css/main/             in-game HUD and layout styles
  css/options/          vanilla-style options menu styles
  html/                 HUD, chat, lobby and options DOM
  js/main/              the game (one module, split into ordered parts)
  js/options/           the options menu script
scripts/
  build.mjs             zero-dependency assembler
  dev.mjs               static dev server with rebuild-on-change
archive/
  original-single-file.html   the pre-split file, kept for reference
```

Filenames are numbered (`01-`, `02-`, ...) because the build concatenates them
in that order. See [AGENT.md](AGENT.md) for the full module map, conventions
and the change log.

## Hosting on GitHub Pages

1. Push this repository to GitHub.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The included workflow (`.github/workflows/deploy-pages.yml`) builds the game
   and deploys it on every push to `main`.

The game will be available at `https://<user>.github.io/<repo>/`.

## Controls

Click the game to lock the mouse. **WASD** move · **Space** jump · **Shift**
sneak · **LMB** mine/attack · **RMB** place/use · **E** inventory · **T** chat ·
**F5** camera · **1-9** hotbar · **Q** drop · **F** swap off-hand. Touch controls
appear on phones and tablets.

## Tech

- Three.js 0.160 (CDN, with fallback URLs)
- HiveMQ public relay for matchmaking/signalling, WebRTC data channels for gameplay (relay fallback)
- Procedural textures and synthesized audio - no asset files
