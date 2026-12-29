# Teufit Web

Web app where personal trainers and nutritionists manage students, routines, diets, assessments and billing. Students have a few screens here too, but their main client is the Teufit mobile app. The product is branded Teufit; repository and folder names still say Treinoway.

## Stack

- React 19 and Vite 7
- React Router 7
- Vanilla CSS with design tokens in `src/index.css` (no Tailwind, no component library)
- Axios, through the shared instance in `src/api/axios.js`
- Google sign-in through Firebase Auth; the API issues the session tokens
- Vitest and React Testing Library

## Getting started

Requirements: Node.js 24 and the API (`teufit-service`) running, by default on `http://localhost:3000`.

```bash
npm install
cp .env.example .env   # fill in the Firebase values to use Google sign-in
npm run dev            # http://localhost:5173
```

`.env.example` documents each variable.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build (`build:staging` and `build:production` pick the mode) |
| `npm run preview` | Serves the build locally |
| `npm run lint` | ESLint, including the project's own rules in `eslint-rules/` |
| `npm run test:run` | Unit tests, single run |
| `npm run test:e2e` | Playwright specs (see [TESTING.md](TESTING.md)) |

## Structure

```
src/
  api/         Axios instance and API helpers
  components/  Reusable UI (design system components in components/ds/)
  constants/   Enums
  contexts/    Global state (auth, toast)
  hooks/       Reusable logic
  i18n/        Translations and API error messages
  manager/     Admin area (/manager)
  pages/       Screens, by audience (trainer/, nutritionist/, my/, admin/)
  test/        Test setup, utilities and fixtures
  utils/       Pure functions
```

Routes are declared in `src/App.jsx`.

## Conventions

- [CLAUDE.md](CLAUDE.md): code rules, enforced by lint and review.
- [Design system](.claude/skills/apply-design/SKILL.md): tokens, components and usage rules.
- API contract: `openapi/openapi.json` in `teufit-service`.

## Deploy

Merging to `master` publishes to production on Railway. The "Deploy to Staging (manual)" GitHub Actions workflow publishes a chosen branch to staging.
