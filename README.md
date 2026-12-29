# Outpass

**Digital Hostel Outpass & Gate Authorization System** — Digital hostel student permission, warden gate pass authorization, and leave approval tracking system.

**Stack:** React · Vite · TypeScript · Python 3.11 FastAPI

## Highlights

- Student leave requests, warden approval queues, and gate verification
- FastAPI backend (`server/`) with PostgreSQL setup helper at `scripts/setup.sh`
- Modular React + TypeScript client under `client/`

## Project Structure

```text
outpass/
├── client/                 # React + Vite + TypeScript frontend
├── server/                 # Python FastAPI backend (requirements.txt, .python-version (3.11) + tests/)
├── scripts/                # run.cjs (launcher) + setup.sh
├── .vscode/settings.json   # Shared VS Code editor, TS & Python settings
├── .env.example            # Environment variable template
└── package.json            # Unified start/dev entry points
```

## Setup

1. Copy `.env.example` to `.env` and fill in any required API keys.
2. Install root Node dependencies:
   ```powershell
   npm install
   ```
3. Install client dependencies:
   ```powershell
   npm --prefix client install
   ```
4. Create a virtual environment (Python 3.11) and install backend dependencies:
   ```powershell
   python -m venv .venv
   node scripts/run.cjs install:python
   ```

## Running the Project

Open the interactive arrow-key selector (shows all commands for this project):

```powershell
npm start
# or
npm run dev
```

Use `↑`/`↓` to move, `Enter` to run, `Esc`/`q` to quit. From the workspace root you can also run `node run.cjs`.

## Local Ports

| Service | URL |
| :--- | :--- |
| Client | http://localhost:5174 |
| API Server | http://localhost:8001 |

### Direct Command Shortcuts

| Command | Description |
| :--- | :--- |
| `node scripts/run.cjs dev` | Start dev server (server + client if full-stack) |
| `node scripts/run.cjs dev:client` | Start web client only |
| `node scripts/run.cjs dev:server` | Start Python FastAPI server only |
| `node scripts/run.cjs build` | Build production bundle (web + extension if present) |
| `node scripts/run.cjs preview` | Preview production build locally |
| `node scripts/run.cjs typecheck` | Run TypeScript type check (`tsc --noEmit`) |
| `node scripts/run.cjs lint` | Run TypeScript check (+ Python `ruff` on full-stack repos) |
| `node scripts/run.cjs test` | Run configured test suites (pytest / Node tests) |
| `node scripts/run.cjs install:python` | Install `server/requirements.txt` into `.venv` |
| `node scripts/run.cjs clean` | Remove build outputs (`dist`, `release`, etc.) |

> **Note:** On Linux/macOS, you can also run `bash scripts/setup.sh` for first-time PostgreSQL + environment setup.
