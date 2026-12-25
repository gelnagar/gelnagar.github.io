# gordonelnagar.dev

The source for my personal site: **[gordonelnagar.dev](https://gordonelnagar.dev)**.

It covers how I work, my background, my resume and the projects I build after hours.

[Open the site](https://gordonelnagar.dev) · [Resume](https://gordonelnagar.dev/resume.html) · [Projects](https://gordonelnagar.dev/#projects)

## How it is built

Plain HTML and CSS, with no framework and no build step. GitHub Pages serves the files as they are, on a custom domain.

| Path | What it is |
|---|---|
| `index.html` | The whole home page: overview, about and projects |
| `resume.html` | The resume page |
| `style.css` | One stylesheet for every page |
| `docs/` | Resume and thesis PDFs |
| `demo/` | The narrated demos of Tripoli: Open Source: the page, the two films (web copies; `tripoli-demo.mp4` and, beneath it, `tripoli-demo-v2.mp4`) and their posters (the closing frames) |
| `img/`, `fonts/` | Pictures and the Inter typeface |
| `tools/diagram.mjs` | Draws the pipeline diagram and writes it into `index.html`. It refuses to write if any box or line overlaps. |
| `tools/thumbs.mjs` | Re-takes the project thumbnails from the live project pages |

`projects.html` and `visualizations.html` are old addresses that redirect to the Projects section.

## Thumbnails that keep themselves current

A GitHub Actions workflow (`.github/workflows/refresh-thumbnails.yml`) runs `tools/thumbs.mjs` every day, and whenever a project repository signals that it has changed. It opens each live project in a browser, takes a new picture and commits it only if the picture differs. The Tripoli card is the exception: it shows a fixed still, the closing frame of the demo (`img/libya-demo.jpg`).

## Run it locally

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

To redraw the diagram or the thumbnails:

```bash
node tools/diagram.mjs
```

```bash
npx playwright install chromium && node tools/thumbs.mjs
```

## The projects it links to

- [Tripoli: Open Source](https://tripoli.gordonelnagar.dev/) ([code](https://github.com/gelnagar/libya-project)): a sourced map of Libya under Gaddafi, 1969–2011
- [The Leman (NMAC)](https://github.com/gelnagar/nmac): how long does a new method of attack keep working?
- [PoliSci RAG](https://github.com/gelnagar/rag-polisci): an offline research assistant for long political-science books
