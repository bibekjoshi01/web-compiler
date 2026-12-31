# Tabflux Compiler

A browser-based place to learn Python, with scripts and Jupyter notebooks.

    npm install
    npm run dev

Python runs inside the browser (Pyodide, in a Web Worker). There is no server.

## Tests

    npm test

Needs `python3` and Google Chrome. The suites in `tests/`:

- `programs`: runs each program with desktop Python and in the browser, and compares output and files.
- `limits`: endless loops, runaway memory, crashes, and things browsers cannot do.
- `notebook`: cells, tables, charts, `await`, `%pip install` and recovery. Needs internet.
- `ui`: uses the app as a learner would.

## Deploying

`npm run build`, then host `dist/` over https. The host must send these headers, or Python cannot start:

    Cross-Origin-Opener-Policy: same-origin
    Cross-Origin-Embedder-Policy: require-corp

`public/_headers` does this on Netlify and Cloudflare Pages. Packages such as numpy are downloaded from the jsDelivr CDN when a program imports them.

## Where things are

- `src/workspaces.tsx`: the left rail. Add a language by adding one entry.
- `src/engine/runner.ts`: the interface between the UI and an engine.
- `src/engine/session.ts`, `worker.ts`: one Python interpreter, seen from the page and from the worker.
- `src/engine/tabflux.py`: makes Python in the worker behave as it does on a PC.
- `src/lib/projectFiles.ts`: the learner's files, shared by scripts and notebooks.
- `src/notebook/ipynb.ts`: reading and writing `.ipynb` files.
