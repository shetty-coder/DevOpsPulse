# DevOpsPulse — Real-Time CI/CD Intelligence & Deployment Monitoring Platform

DevOpsPulse transforms an interactive 8-stage DevOps Lifecycle demo into a full-stack DevOps monitoring, CI/CD observability, and automated security platform. Every metric displayed on the dashboard is calculated from real GitHub REST API data, real HTTP health probes persisted in SQLite, or real security scanners.

---

## Architecture

```text
┌───────────────────────────┐        HTTPS / REST        ┌────────────────────────────────┐
│   React + Vite Frontend   │ ─────────────────────────► │   Node.js + Express Backend    │
│  (GitHub Pages / Nginx)   │                            │  (Helmet, CORS, Rate Limit)    │
└───────────────────────────┘                            └──────┬─────────────┬─────┬─────┘
                                                                │             │     │
                     ┌──────────────────────────────────────────┘             │     └──────────────────────┐
                     ▼                                                        ▼                            ▼
       ┌──────────────────────────┐                            ┌─────────────────────────┐   ┌──────────────────────────┐
       │   SQLite + Prisma ORM    │                            │    GitHub REST API      │   │  Security & Monitoring   │
       │  (Runs, Checks, Scans)   │                            │ (Workflows, Jobs, Deps) │   │ (npm audit, Trivy, HTTP) │
       └──────────────────────────┘                            └─────────────────────────┘   └──────────────────────────┘
```

---

## Screenshots

> Add screenshots of your running **Overview Dashboard**, **Pipeline Visualizer**, **DevOps Lifecycle Explorer**, **Security Center**, and **Monitoring** views in `docs/screenshots/` after starting the application locally.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, React Router
- **Backend:** Node.js 22/24, Express 5, TypeScript, Zod validation, Helmet, CORS, Express Rate Limit
- **Database:** SQLite with Prisma ORM and versioned migrations
- **Testing:** Vitest, Supertest, React Testing Library, Playwright E2E, plus root QA gate (`test.js`)
- **Security:** `npm audit`, Trivy filesystem scan, Gitleaks secret detection, GitHub Dependabot
- **CI/CD & Containers:** GitHub Actions (`ci.yml`, `security.yml`, `deploy.yml`), GitHub Pages, Docker & Docker Compose

---

## Features

1. **CI/CD Intelligence Dashboard (`/`):** Real KPI cards (total/successful/failed runs, success rate, average duration, latest deployment, production health, security findings), Recharts workflow activity bar chart with date filtering, recent commits/runs table, and deployment overview. Explicit empty states are shown when no repository is connected.
2. **Interactive Pipeline Visualizer (`/pipeline`):** Maps actual GitHub Actions runs and jobs across `Source → Code → Build → Test → Security Scan → Release → Deploy → Monitor` with real start/end timestamps, durations, job steps, and log links.
3. **DevOps Lifecycle Explorer (`/lifecycle`):** Preserves and upgrades the original 8-stage educational guide (`Plan`, `Code`, `Build`, `Test`, `Release`, `Deploy`, `Operate`, `Monitor`) with purpose, tools, actual project implementation, inputs/outputs, keyboard navigation, Auto-Walk, and live CI status linkage.
4. **Automated Security Center (`/security`):** Runs real `npm audit` scans (and executes Trivy / Gitleaks when installed or ingests CI reports), lists itemized package vulnerabilities & fixes, explicitly marks unexecuted scanners as `not_executed` (never fake `0 vulnerabilities`), and exports downloadable JSON reports.
5. **Real HTTP Monitoring (`/monitoring`):** Executes scheduled and on-demand HTTP probes against frontend and backend targets, stores every check in SQLite, computes real uptime % and average latency, renders Recharts response-time charts, and honestly states `"Host resource metrics unavailable"` for static hosts like GitHub Pages.
6. **GitHub Integration & Settings (`/settings`):** Connects to any public or private GitHub repository, supports optional server-side PATs (held in memory/env only, masked in logs, never exposed to frontend), shows API rate-limit status, branches, and releases.

---

## Prerequisites

- **Node.js** `>= 20` (tested on `v24.15.0`) and **npm** `>= 10`
- **Git**
- Optional for local container builds: **Docker** & **Docker Compose**
- Optional for local CLI security scans outside GitHub Actions: **Trivy** and **Gitleaks**

---

## Installation & Local Development

1. **Clone or open the repository:**
   ```bash
   git clone <your-repo-url>
   cd DevOps-LifeCycle-Traversal-main
   ```

2. **Install all workspace dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env` (or `backend/.env`):
   ```bash
   cp .env.example .env
   ```
   Never commit `.env` or real tokens to Git.

4. **Generate Prisma client & apply SQLite migrations:**
   ```bash
   npm run db:generate
   npm run db:migrate
   ```

5. **Run both backend (`:4000`) and frontend (`:5173`) in development mode:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

---

## GitHub Integration & Token Permissions

In **GitHub & Settings**, enter a GitHub **Owner** and **Repository Name**.
- **Public repositories:** Work immediately without a token (GitHub unauthenticated limit: 60 requests/hour per IP).
- **Recommended Fine-Grained Personal Access Token (5,000 req/hr & private repos):**
  Create a GitHub fine-grained PAT with **Read-only** repository permissions:
  - `Metadata`: Read-only
  - `Contents`: Read-only
  - `Actions`: Read-only
  - `Deployments`: Read-only
  - `Commit statuses`: Read-only

Provide the token either via `GITHUB_TOKEN` in your local `.env` (never committed) or paste it into the masked field on the **GitHub & Settings** page (stored only in backend process memory).

---

## Running Tests, Lint, and Builds

```bash
# Lint backend and frontend TypeScript
npm run lint

# Run backend API & DB integration tests (with coverage)
npm run test:backend

# Run frontend component tests (with coverage)
npm run test:frontend

# Build backend (dist/) and frontend (frontend/dist/)
npm run build

# Run preserved structural & hygiene QA gate
node test.js

# Run Playwright E2E tests (with app running on :5173 & :4000)
npm run test:e2e
```

---

## CI/CD Workflows & Security Gates

- **`.github/workflows/ci.yml`**: Runs on push to `main` and all pull requests (`pull_request`). Executes ESLint, Prisma migration, Vitest backend & frontend suites, production builds, `node test.js`, and Playwright E2E tests, uploading coverage and Playwright reports.
- **`.github/workflows/security.yml`**: Runs on push, pull requests, and weekly schedule (`cron`). Executes `npm audit --audit-level=high`, Trivy filesystem scan (`CRITICAL,HIGH` exit code 1), and Gitleaks secret detection across full Git history.
- **`.github/workflows/deploy.yml`**: Runs on push to `main`. Enforces all lint, unit/integration tests, and security gates (`npm audit`, Trivy, Gitleaks) before building `frontend/dist` and deploying to GitHub Pages via `actions/deploy-pages@v4`. If any mandatory gate fails, deployment is blocked.

---

## Docker Commands

To build and run the full stack locally with Docker Compose (requires Docker Desktop / Engine):

```bash
docker compose up --build -d
```

- Frontend (Nginx + `/api` reverse proxy): `http://localhost:8080`
- Backend API: `http://localhost:4000/api/health`
- Stop containers: `docker compose down`

---

## Deployment Instructions

1. **Frontend (GitHub Pages):**
   - Push to `main`.
   - In GitHub repository **Settings → Pages**, set **Source** to **GitHub Actions**.
   - `.github/workflows/deploy.yml` validates all tests & security scans and publishes the live URL.
2. **Backend (Node.js + SQLite Host):**
   - See [docs/BACKEND_DEPLOYMENT.md](docs/BACKEND_DEPLOYMENT.md) for detailed instructions and free-tier limitations on Railway, Fly.io, and Docker VMs.

---

## Monitoring & Security Transparency

- **Monitoring:** Measures real HTTP status codes and latency via `fetch()` and stores every check in SQLite. Uptime % is calculated strictly from persisted checks. Static hosts such as GitHub Pages do not expose CPU/RAM telemetry, so the UI explicitly reports `"Host resource metrics unavailable"`.
- **Security:** If `trivy` or `gitleaks` CLI is not installed on the local machine running the backend, the Security Center records `"not_executed"` instead of fabricating `"0 vulnerabilities"`.

---

## Troubleshooting

- **Backend API unreachable in browser:** Ensure `npm run dev` (or `npm run dev:backend`) is running on port `4000` and `CORS_ORIGIN` matches your frontend origin (`http://localhost:5173`).
- **GitHub API 403 rate limit exceeded:** Add a read-only GitHub Personal Access Token in `.env` (`GITHUB_TOKEN`) or in **GitHub & Settings**.
- **Prisma client error:** Run `npm run db:generate && npm run db:migrate`.

---

## Limitations & Future Improvements

- GitHub Pages serves only static frontend assets; full API/DB features require running the backend locally, via Docker, or on a Node.js host.
- Single-node SQLite storage is ideal for a college/single-team deployment; migrating Prisma to PostgreSQL enables multi-instance horizontal scaling.
- Future improvements: Webhook ingestion (`push` / `workflow_run` webhooks) to replace polling, Slack/Discord alert notifications on failed deployments, and multi-repository workspaces.
