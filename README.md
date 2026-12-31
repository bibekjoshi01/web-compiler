# Tabflux Compiler

A browser-based place to learn Python, with scripts and Jupyter notebooks.

    npm install
    npm run dev

- `/` is the app. The Python engine is not connected yet, so Run shows a notice.
- `/?demo` plays scripted output, to review running, input, error and chart states.

## Where things are

- `src/workspaces.tsx`: the left rail. Add a language by adding one entry.
- `src/engine/runner.ts`: the interface an execution engine must implement.
- `src/engine/index.ts`: where the real engine gets connected.
- `src/notebook/ipynb.ts`: reading and writing `.ipynb` files.
