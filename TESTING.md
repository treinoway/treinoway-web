# Testing

## Unit tests

Vitest with React Testing Library, in jsdom. Tests sit next to the code as `FileName.test.jsx`.

```bash
npm run test:run                              # everything, single run
npx vitest run src/pages/Login.test.jsx       # one file
npm run test                                  # watch mode
```

The rules for writing them (queries, mocks, what to cover) are in RULE 1 of [CLAUDE.md](CLAUDE.md). Shared utilities and fixtures live in `src/test/`.

## End to end

Playwright is configured in `playwright.config.js` and reads specs from `e2e/`. There are no specs yet; the CI job skips itself until the first `e2e/*.spec.*` file exists.

## CI

`.github/workflows/test.yml` runs lint, unit tests, the production build and the Playwright job on every pull request and on pushes to `master`.

## Testing by hand

1. In `teufit-service`, start the database and the API: `npm run db:start`, then `npm run dev`. `npm run db:seed:dev` loads development data.
2. Here, run `npm run dev` and open `http://localhost:5173`.

### Common problems

- **CORS error**: the API must allow the origin of the dev server. See `CORS_EXTRA_ORIGINS` in the service's `.env.example`.
- **401 on every request**: sign out and in again. The interceptor in `src/api/axios.js` refreshes the access token on its own, so repeated 401s mean the refresh token is no longer valid.
- **Network error**: check that the API is up at `VITE_API_BASE_URL`.
