# Tabflux Compiler

[![CI](https://github.com/bibekjoshi01/web-compiler/actions/workflows/ci.yml/badge.svg)](https://github.com/bibekjoshi01/web-compiler/actions/workflows/ci.yml)

Learn Python in the browser, with scripts and Jupyter notebooks. Nothing to install, and programs behave as they would on a PC.

- **Python:** editor, file tabs, output, `input()`, a shell and project files in folders.
- **Clear errors:** Python's own message, with a plain explanation of common mistakes below it.
- **Notebook:** code and text cells, tables, charts and `%pip install`. Keep as many as you like; each is an ordinary `.ipynb` file.
- **Offline:** after the first visit it opens without internet, including libraries already used.
- **Backup:** download all files as a zip, and restore them on any computer.
- **No server:** Python runs in a Web Worker ([Pyodide](https://pyodide.org)), and work is saved in the browser.

Built with React, TypeScript, Vite and CodeMirror.

## Run it

Needs a current Node.js LTS.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run typecheck` | Check types |
| `npm run build` | Build into `dist/` |
| `npm run preview` | Serve the build locally |
| `npm run share` | Share the build with other computers on your network |
| `npm test` | Run all tests (needs `python3`, Google Chrome and internet) |

### Share on your network

Browsers only run Python on `https://` pages or on `localhost`, so `http://192.168…` does not work. Run `npm run share` and open the `https://` Network address it prints, on port 4443. The certificate is made on your computer, so each browser warns once: choose Advanced, then continue.

## Project structure

```
src/
  app/        Startup, layout and the list of workspaces
  features/   Screens: python, notebook, and parts they share
  engine/     Runs code. types.ts is the interface the UI uses
  storage/    Saves work. backend.ts is the interface to implement for a server
  ui/         Reusable components
  lib/        Small helpers
  styles/     CSS, one file per area
tests/        Browser tests and sample programs
```

## Deploy

Host `dist/` over HTTPS with these headers, or Python cannot start:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

`vercel.json` sets them on Vercel, and `public/_headers` on Netlify and Cloudflare Pages.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

This project is source available: the code is public so that you can learn from
it, contribute, and check how it handles your data. You may use it for learning
and personal use. Selling it, or any commercial use, needs written permission from
the owner. See [LICENSE](LICENSE).
