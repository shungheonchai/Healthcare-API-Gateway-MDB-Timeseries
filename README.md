# HPNS-UI Monorepo

This repository contains both the React frontend (`system-monitor`) and the TypeScript Express backend (`backend`). It preserves the full history of each project and allows you to develop and ship them together.

## Repository Structure

- `system-monitor/` — React + TypeScript frontend (Create React App)
- `backend/` — Express + TypeScript API server (MongoDB)

## Prerequisites

- Node.js 18+ and npm
- A running MongoDB instance you can connect to

## Quick Start

### 1) Clone the repo
```bash
git clone https://github.com/scottcapista/hpns-ui.git
cd hpns-ui
```

### 2) Start the backend
Create a `.env` file in `backend/` (these are the default names used in the code):
```bash
cd backend
cp .env.example .env  # if you have one; otherwise create .env as below
```

`.env` minimal example:
```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/hpns
MONGO_DB_NAME=hpns
```

Install dependencies and run in dev mode:
```bash
npm install
npm run dev
```
The API should now be available at `http://localhost:5000` (routes under `/api/metrics`).

### 3) Start the frontend
Open a new terminal:
```bash
cd system-monitor
npm install
npm start
```
The app will start at `http://localhost:3000`.

By default the frontend expects the backend on `http://localhost:5000`. If you run the backend elsewhere, update the API base URL in the frontend code or environment as appropriate.

## Common Scripts

### Backend
| Script          | Purpose                                  |
|-----------------|------------------------------------------|
| `npm run dev`   | Start the API with auto-reload (development) |
| `npm run build` | Compile TypeScript to JavaScript         |
| `npm start`     | Start the built server                   |

### Frontend
| Script          | Purpose                         |
|-----------------|---------------------------------|
| `npm start`     | Start the CRA dev server        |
| `npm run build` | Production build                |
| `npm test`      | Run unit tests                  |

## Working in this monorepo

- **Commit only frontend changes**
  - From repo root:  
    ```bash
    git add system-monitor/ 
    git commit -m "feat(frontend): ..."
    ```
  - Or from inside `system-monitor/`:  
    ```bash
    git add .
    git commit -m "feat(frontend): ..."
    ```

- **Commit only backend changes**
  - From repo root:  
    ```bash
    git add backend/ 
    git commit -m "feat(backend): ..."
    ```
  - Or from inside `backend/`:  
    ```bash
    git add .
    git commit -m "feat(backend): ..."
    ```

All commits live in this single repository. Each project’s historical commits are preserved via `git subtree`.

## Troubleshooting

| Problem                    | Fix                                                                                          |
|----------------------------|----------------------------------------------------------------------------------------------|
| Port conflicts             | Change `PORT` in `backend/.env` or the CRA port via `PORT=3001 npm start`.                  |
| Mongo connection issues    | Verify `MONGODB_URI` and `MONGO_DB_NAME` in `backend/.env`.                                 |
| CORS errors                | The backend enables CORS by default; if you change origins or ports, ensure it allows them. |

Happy coding!
