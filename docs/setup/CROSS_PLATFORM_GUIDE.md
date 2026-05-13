# Cross-Platform Setup Guide

This project works on **Windows, Mac, and Linux** without shell scripts!

## Why No Shell Scripts?

❌ **Old approach**: Shell scripts (`.sh` files) only work on Mac/Linux  
✅ **New approach**: npm scripts + manual commands work everywhere

## Quick Start Commands

### All Platforms

```bash
# 1. Install all dependencies
npm run setup

# 2. Start both services
npm start

# 3. Start individually (if needed)
npm run backend   # Start backend only
npm run frontend  # Start frontend only
```

## Platform-Specific: Python Setup

### Windows
```cmd
cd Tracking
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt

REM Configure environment
copy .env.example .env
notepad .env

REM Generate data
python continuous_data_generator.py

REM Create views
python create_recent_materialized_view.py
```

### Mac / Linux
```bash
cd Tracking
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Configure environment
cp .env.example .env
nano .env

# Generate data
python continuous_data_generator.py

# Create views
python create_recent_materialized_view.py
```

## Command Reference

### Node.js Scripts (All Platforms)

| Command | Description |
|---------|-------------|
| `npm run setup` | Install all dependencies (backend + frontend) |
| `npm start` | Start both backend and frontend |
| `npm run backend` | Start backend API only |
| `npm run frontend` | Start frontend dashboard only |

### Python Scripts (All Platforms)

All commands work the same after activating venv:

| Command | Description |
|---------|-------------|
| `python continuous_data_generator.py` | Generate historical or continuous data |
| `python continuous_data_generator_realtime.py` | Real-time data (for demos) |
| `python create_recent_materialized_view.py` | Refresh materialized view |
| `python create_views_seasonal.py` | Create seasonal view |

## Environment Configuration

### Single .env file (in project root)

Both the backend and Python scripts share one `.env` file:

```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/...
MONGODB_DB_NAME=HPNS
PORT=5000
CORS_ORIGIN=http://localhost:3000
```

**Location:** Place `.env` in the project root directory (same level as `package.json`).

**Why one file?** Simpler configuration - edit MongoDB credentials once, works for both backend and Python scripts.

## Common Tasks

### Initial Setup

**All platforms:**
1. Clone repository
2. Run `npm run setup`
3. Setup Python (see platform-specific above)
4. Configure `.env` files
5. Generate data and create views
6. Run `npm start`

### Daily Development

**All platforms:**
```bash
# Start services
npm start

# In another terminal: Generate data
cd Tracking
# Activate venv (see platform-specific)
python continuous_data_generator_realtime.py
```

### Refresh Views

**All platforms:**
```bash
cd Tracking
# Activate venv
python create_recent_materialized_view.py
```

## Troubleshooting

### Windows-Specific Issues

**"python: command not found"**
→ Try `py` instead of `python`

**"Scripts directory not found"**
→ Make sure you're in the right directory: `cd venv\Scripts`

**Permission issues**
→ Run Command Prompt as Administrator

### Mac/Linux-Specific Issues

**"python3: command not found"**
→ Install Python 3: `brew install python3` (Mac) or `apt install python3` (Linux)

**"Permission denied"**
→ Install doesn't need root: no `sudo` required

### All Platforms

**"concurrently: command not found"**
→ Run `npm install` in project root

**"Module not found"**
→ Activate virtual environment first

**MongoDB connection errors**
→ Check `.env` file has correct credentials

## Migrating from Shell Scripts

If you have old shell scripts:

| Old Shell Script | New Command |
|------------------|-------------|
| `./start-all.sh` | `npm start` |
| `./setup_venv.sh` | See Python Setup above |
| `./refresh_materialized_view.sh` | `python create_recent_materialized_view.py` |

Old scripts are archived in `archive/shell-scripts/` for reference.

## Why This Is Better

✅ **Cross-platform**: Works on Windows, Mac, Linux  
✅ **Simpler**: Fewer files to maintain  
✅ **Standard**: Uses npm (already installed for Node.js)  
✅ **Clear**: Explicit commands, no hidden scripts  
✅ **Documented**: Commands work the same everywhere

## Need Help?

- **Setup issues**: See [Tracking/SETUP.md](Tracking/SETUP.md)
- **API issues**: See [backend/API_REFERENCE.md](backend/API_REFERENCE.md)
- **General**: See [README.md](README.md)

---

**All commands tested on Windows 10/11, macOS, and Ubuntu Linux** ✅
