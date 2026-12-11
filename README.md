# LifeOS – Your Personal Command Center

Built from [LifeOS – Business Requirements Document (BRD).docx](./LifeOS%20–%20Business%20Requirements%20Document%20(BRD).docx) using **React 18 + Vite + Tailwind CSS + TypeScript** on the front end and **Node.js 20 LTS + Express + Prisma + MySQL (MariaDB 11.4)** on the back end.

## Implemented Modules
- **Auth & Privacy**: Registration, email verification, JWT access + rotating refresh tokens, password reset, full JSON/CSV data export, permanent account deletion.
- **Command Center Dashboard**: Top 3 daily priorities, due tasks, one-tap habits, upcoming reminders, Daily Briefing, and 5-domain Life Score.
- **Goals & Milestones**: Goal creation, milestones, linked tasks & habits, financial targets, and automatic progress recalculation.
- **Tasks & Calendar**: List, Board, and Calendar views, priorities, recurring tasks, and Top 3 daily pinning.
- **Habits**: Daily/weekly habits, non-judgmental Rest Day check-in (preserves streaks), 28-day heatmap, and completion rate.
- **Finance & Budgets**: Multi-account tracking, `DECIMAL(14,2)` ledger, monthly category budgets with automatic overspend notifications, Recharts visualizations.
- **Health & Wellness**: Daily sleep, mood, energy, exercise, water, and weight logging, 7d/30d trend charts, burnout-risk indicator, and general wellness disclaimer.
- **Journal**: AES-256-GCM field-level encryption at rest, guided prompts, mood tags, search & filter.
- **Weekly Review**: Auto-compiled weekly summary, reflection form, next-week priorities, and review history.
- **Document Vault**: Private file storage with 30/7/1-day expiry reminders.
- **Cross-Domain Insights & Opt-in AI**: Rule-based cross-domain insights + opt-in data Q&A assistant.
- **API Docs**: OpenAPI Swagger UI at `http://localhost:4000/api/docs`.

## Demo Credentials
- **Email**: `meera@lifeos.app`
- **Password**: `LifeOS@2026`

## Running Locally
```powershell
# Ensure database + dev servers are running:
.\start-lifeos.ps1
# Or manually:
npm run dev
```
