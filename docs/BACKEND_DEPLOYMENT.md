# Backend Deployment Guide — DevOpsPulse

> **Important Architectural Note:** GitHub Pages hosts **only the static React frontend** (`frontend/dist`). It cannot execute Node.js processes, Express APIs, or SQLite writes. To run DevOpsPulse in full production mode online, deploy the backend separately to a Node.js host and point the frontend's `VITE_API_BASE_URL` (or the Settings page **Backend API Base URL** field) to that backend URL.

---

## Hosting Options & Free-Tier Realities

### 1. Railway (Recommended for Student / College Demos)
- **Free Tier Reality:**
  - New accounts receive a **30-day trial**; afterwards accounts move to the **Free Plan ($0/mo)** which includes **$1/month of usage credit** and allows up to **0.5 GB of persistent volume storage**.
  - **Limitation:** Services on the Free Plan automatically **sleep after 5–10 minutes of inactivity** and cold-start on the next HTTP request. Background monitoring checks only run while the container is awake.
  - Persistent volume storage is metered ($0.15/GB/month against the $1 credit). For continuous 24/7 monitoring without sleeping, the **Hobby Plan ($5/month base with $5 credit)** is required.
- **Deployment Steps:**
  1. Push this repository to GitHub.
  2. Create a new Railway project → **Deploy from GitHub repo**.
  3. Set the service **Dockerfile Path** to `docker/backend.Dockerfile` (or set Root Directory to `backend`, Build Command `npm install && npm run db:generate && npm run build`, Start Command `npx prisma migrate deploy && npm start`).
  4. Attach a Persistent Volume mounted at `/app/data` (for `DATABASE_URL="file:/app/data/devopspulse.db"`).
  5. Configure environment variables:
     - `PORT=4000`
     - `NODE_ENV=production`
     - `CORS_ORIGIN=https://<your-github-username>.github.io`
     - `DATABASE_URL=file:/app/data/devopspulse.db`
     - `MONITOR_FRONTEND_URL=https://<your-github-username>.github.io/<repo-name>/`
     - Optional `GITHUB_OWNER`, `GITHUB_REPO`, `GITHUB_TOKEN` (fine-grained read-only PAT)

### 2. Fly.io (Pay-As-You-Go Container + Persistent Volume)
- **Free Tier Reality:**
  - Fly.io **does not offer a permanent free tier for new accounts**; new organizations require a credit card (Pay-As-You-Go) and provisioned persistent volumes are billed at **$0.15/GB/month** even when the machine is stopped.
- **When to choose:** Good if you want low-latency Docker deployment with persistent SQLite volumes and are comfortable with minimal metered billing (~$1–$3/mo).

### 3. Self-Hosted Docker / Student Cloud Credits (AWS / Azure / GCP / DigitalOcean)
- If you have GitHub Student Developer Pack cloud credits (DigitalOcean, Azure, AWS), deploy both containers with `docker compose up -d --build` using `docker-compose.yml` on a small Linux VM with zero cold starts and full SQLite persistence.

---

## Connecting GitHub Pages Frontend to Hosted Backend

1. In your GitHub repository, go to **Settings → Secrets and variables → Actions → Variables**.
2. Add a repository variable named `VITE_API_BASE_URL` set to your deployed backend URL (for example `https://devopspulse-backend.up.railway.app`).
3. Re-run the **Deploy Frontend to GitHub Pages** workflow (`.github/workflows/deploy.yml`).
4. Alternatively, open the deployed GitHub Pages site → **GitHub & Settings** → enter your backend URL under **Backend API Base URL** and click **Save URL**.
