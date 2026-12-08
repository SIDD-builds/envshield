# Contributing to envshield

Thanks for helping! Bug reports, docs fixes and new validators are all welcome.

## Setup

```bash
git clone https://github.com/SIDD-builds/envshield.git
cd envshield
npm install
```

## Before you open a pull request

```bash
npm run check   # runs lint, the test suite and the TypeScript type tests
```

- Add tests for any behaviour you change (`test/*.test.js`, Node's built-in test runner).
- If you change the public API, update `index.d.ts`, `typecheck/index.ts` and the README.
- Add a line under **Unreleased** in `CHANGELOG.md`.
- Keep the package dependency-free.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org): `feat: add duration validator`,
`fix: trim list items`, `docs: clarify devDefault`.
