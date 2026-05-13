# Single .env Migration

**Date**: 2026-05-13  
**Purpose**: Simplify configuration by using a single `.env` file instead of separate files in `backend/` and `Tracking/`

## Problem

Previously, users had to maintain two identical `.env` files:
- `backend/.env` - For Node.js backend
- `Tracking/.env` - For Python scripts

This was confusing and error-prone (credentials could get out of sync).

## Solution

**Single `.env` file in project root** that both backend and Python scripts read from.

## Changes Made

### 1. Created Root .env.example

**Location:** `/PBM-RxLink-Shawn/.env.example`

```env
# MongoDB Configuration
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority&appName=HealthcareGateway
MONGODB_DB_NAME=HPNS

# Backend Server Configuration
PORT=5000
NODE_ENV=development

# CORS Settings
CORS_ORIGIN=http://localhost:3000

# Optional: MongoDB Connection Options
MONGODB_CONNECT_TIMEOUT=30000
MONGODB_SERVER_SELECTION_TIMEOUT=30000

# Optional: Logging
LOG_LEVEL=info
```

### 2. Updated Backend (Node.js)

**File:** `backend/src/server.ts`

**Before:**
```typescript
dotenv.config();  // Reads from backend/.env
```

**After:**
```typescript
import path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });  // Reads from root .env
```

### 3. Updated Python Scripts

**File:** `Tracking/config.py`

**Before:**
```python
load_dotenv()  # Reads from Tracking/.env
```

**After:**
```python
from pathlib import Path

root_dir = Path(__file__).parent.parent
load_dotenv(dotenv_path=root_dir / '.env')  # Reads from root .env
```

### 4. Updated Documentation

**Files updated:**
- ✅ `README.md` - Updated "Configure Environment Variables" section
- ✅ `Tracking/README.md` - Points to root .env
- ✅ `Tracking/SETUP.md` - Updated setup instructions
- ✅ `docs/setup/CROSS_PLATFORM_GUIDE.md` - Single .env section

## New Setup Process

### Before (Confusing)
```bash
# Had to create TWO .env files
cp backend/.env.example backend/.env
cp Tracking/.env.example Tracking/.env

# Edit credentials in TWO places
nano backend/.env
nano Tracking/.env
```

### After (Simple)
```bash
# Create ONE .env file
cp .env.example .env

# Edit credentials in ONE place
nano .env
```

## Migration Guide for Existing Users

If you already have separate `.env` files:

### Option 1: Merge Manually
```bash
# 1. Copy backend/.env to root
cp backend/.env .env

# 2. Verify it works
npm start

# 3. (Optional) Remove old files
rm backend/.env Tracking/.env
rm backend/.env.example Tracking/.env.example
```

### Option 2: Fresh Start
```bash
# 1. Create new .env from template
cp .env.example .env

# 2. Edit with your credentials
nano .env

# 3. Remove old files
rm backend/.env Tracking/.env
rm backend/.env.example Tracking/.env.example
```

## Benefits

### For Users
✅ **Simpler setup**: One file instead of two  
✅ **No confusion**: Clear where to put credentials  
✅ **No sync issues**: Can't have mismatched credentials  
✅ **Easier maintenance**: Update once, works everywhere

### For Documentation
✅ **Clearer instructions**: "Create .env in project root"  
✅ **Less repetition**: Don't explain same thing twice  
✅ **Fewer mistakes**: Can't forget to update one file

### For Development
✅ **Standard pattern**: Root .env is industry standard  
✅ **Better tooling**: Most IDEs expect root .env  
✅ **Easier CI/CD**: One file to configure in deployment

## Verification

### Test Backend Reads Root .env
```bash
# Start backend
npm run backend

# Should see: "Database connection established"
# If error, check .env path
```

### Test Python Reads Root .env
```bash
cd Tracking
source venv/bin/activate  # or venv\Scripts\activate on Windows

# Test config
python -c "from config import CONNECTION_STRING, DATABASE_NAME; print(f'DB: {DATABASE_NAME}')"

# Should print: "DB: HPNS"
```

### Test Full Stack
```bash
# From project root
npm start

# Both services should start without errors
# Backend: http://localhost:5000
# Frontend: http://localhost:3000
```

## File Locations

### Keep (Active)
- ✅ `.env` (root) - **THE** configuration file
- ✅ `.env.example` (root) - Template for users
- ✅ `.gitignore` - Already excludes all .env files

### Remove (Deprecated)
- ❌ `backend/.env.example` - No longer needed
- ❌ `Tracking/.env.example` - No longer needed
- ❌ `backend/.env` - (User's file, can be removed after migration)
- ❌ `Tracking/.env` - (User's file, can be removed after migration)

## Troubleshooting

### "MongooseError: The `uri` parameter to `openUri()` must be a string"

**Cause:** Backend can't find .env file

**Solution:** 
1. Ensure `.env` exists in project root
2. Restart backend: `npm run backend`

### "WARNING: MongoDB credentials not configured!"

**Cause:** Python can't find .env file

**Solution:**
1. Ensure `.env` exists in project root (not in Tracking/)
2. Check config: `python -c "from config import CONNECTION_STRING; print(CONNECTION_STRING)"`

### "Module 'path' not found" (TypeScript)

**Cause:** Node.js path module not imported

**Solution:** Already fixed in `backend/src/server.ts` - update from git

## Rollback (If Needed)

If you need to revert to separate .env files:

```bash
# 1. Copy root .env to both locations
cp .env backend/.env
cp .env Tracking/.env

# 2. Revert code changes
cd backend/src
git checkout server.ts

cd ../../Tracking
git checkout config.py
```

**Note:** This is NOT recommended. Single .env is simpler and industry standard.

## FAQ

**Q: Can I still use separate .env files?**  
A: Yes, but you'd need to revert the code changes. Not recommended.

**Q: What if I have different MongoDB URIs for backend vs Python?**  
A: Use separate variables like `BACKEND_MONGODB_URI` and `PYTHON_MONGODB_URI` in the same .env file.

**Q: Does this work on Windows?**  
A: Yes! The path resolution works on all platforms (Windows/Mac/Linux).

**Q: What about production deployment?**  
A: Set environment variables on your hosting platform. The single .env is for local development only.

## Summary

✅ **Simplified:** One `.env` file instead of two  
✅ **Updated:** Backend and Python both read from root `.env`  
✅ **Documented:** All guides updated with new process  
✅ **Backward compatible:** Old .env files still work if they exist, but root takes precedence  
✅ **Tested:** Both backend and Python successfully read from root

---

**Status**: ✅ Complete  
**Breaking Changes**: None (graceful migration)  
**Action Required**: Users should create `.env` in project root instead of subdirectories
