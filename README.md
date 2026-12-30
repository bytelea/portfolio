# Lea Stanisavljevic

Personal portfolio site.

## Run locally

```bash
npm install
npm run dev
```

Then open the local address shown in the terminal.

To make a production build:

```bash
npm run build
npm run preview
```

The built files are written to `dist/`.

## Edit content

All names, dates, links, projects, and music entries live in `src/data/site.ts`.

The Now section is an album strip. Each entry has:

- `artist`
- `album`
- `short`
- `cover`
- `collectionId`
- `trackId`
- `track`
- `previewUrl`
- `appleMusicUrl`

Tapping a cover plays a short Apple Music preview. Only one preview plays at a time. To change a pick, update those fields and replace the image in `public/covers/`.

The hero engraving is `public/dublin-from-phoenix-park.jpg`. If a headshot is added later, put the file in `public/` and set `photo` in the data file.

## Deploy

### GitHub Pages

1. Push this repository to GitHub.
2. In the repository settings, open Pages and set the source to GitHub Actions, or publish the `dist` folder from the `gh-pages` branch.
3. Build with `npm run build` and upload `dist`.

The Vite `base` is set to `./`, so the same build works from a project path or a custom domain.

### Vercel

Import the repository in Vercel. Use:

- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`

## Credits

Hero image: *Dublin, from Phoenix Park*, drawn by George Petrie and engraved by Edward Goodall, from *Dublin delineated in twenty-six views* (1837). Public domain, via Wikimedia Commons / British Library.

Map tiles © OpenStreetMap contributors.
