# Contributing to hoverhint

`npm install`, then `npm run check` for lint, formatting, types, tests and package checks.

`npm run test:browser` tests three browsers. Run `npx playwright-core install chromium firefox webkit` once before.

- `src/index.ts` listens to the mouse, the keyboard and fingers. `src/view.ts` draws the hint, and `src/place.ts` finds its position.
- `npm run demo` serves an example page.

A release needs a new version in `package.json`, a section in `CHANGELOG.md`, and a tag such as `v1.0.1`. The release workflow publishes to npm.
