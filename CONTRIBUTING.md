# Contributing

Small, focused changes are the easiest to review.

1. Create a branch from `main` and [run the project](README.md#run-it).
2. Make your change, with a test if it changes behaviour.
3. Check that everything passes:

   ```bash
   npm run build
   npm test
   ```

4. Open a pull request. GitHub runs the same checks on every push.

## Commits and pull requests

- Commits follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), for example `feat(notebook): add cell search`.
- For pull requests, see GitHub's guide to [creating a pull request](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request). Say what changed and why, and add a screenshot for UI changes.

## Where code goes

- Imports go one way: `app` → `features` → `engine`, `storage`, `ui` → `lib`. Use `@/` for paths from `src/`.
- `ui/` components take props only. They never import the engine or storage.
- Features do not import each other. Shared parts go in `features/shared/`.

| To add | Do this |
| --- | --- |
| A language | Implement `Runner` from `src/engine/types.ts`, then add an entry to `src/app/workspaces.tsx` |
| A server to save work | Implement `StorageBackend` from `src/storage/backend.ts`, then pass it to `openStorage()` in `src/app/main.tsx` |
| An error explanation | Add a rule to `explain.py` in `src/engine/python/harness/tabflux/`, and cases to `tests/errors.test.mjs`. Say nothing unless the cause is certain |
| A Python test program | Add it to `tests/programs/`. Its output is compared with desktop Python |

## Licence

By contributing, you agree to section 4 of the [LICENSE](LICENSE): you keep the
copyright of your work, and the owner may use it in the project under any terms,
including commercially.
