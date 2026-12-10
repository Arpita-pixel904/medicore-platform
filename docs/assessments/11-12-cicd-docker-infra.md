# Assessments 11 & 12: CI/CD Automation, Multi-Service Dockerization & Cloud Blueprint

## 1. Automated CI/CD Pipeline (Assessment 11)
Configured in `.github/workflows/ci-cd.yml`:
- Runs three parallel verification jobs on every push to `main`:
  1. **Backend API:** Prisma Client generation, 13 Jest security/resilience/eval tests, and TypeScript compilation.
  2. **Python Analytics:** `pytest` suite validating idempotent ETL pipelines and FastAPI semantic retrieval.
  3. **Frontend Workspace:** Next.js production bundle verification.

## 2. Containerization & Cloud Infrastructure-as-Code (Assessment 12)
- `apps/api/Dockerfile`: Multi-stage Node 20 Alpine build executing `prisma migrate deploy` before starting the Express server.
- `apps/analytics-py/Dockerfile`: Python 3.12 Slim container running Uvicorn FastAPI on port `8000`.
- `render.yaml`: Infrastructure-as-Code blueprint provisioning PostgreSQL, Node API, and Python Analytics web services with automated health checks.