# Tracking Folder Cleanup Summary

## ✅ Cleanup Complete (2026-05-12)

### Active Scripts (6 files)

**Primary Scripts:**
1. `continuous_data_generator.py` - Generate data with guaranteed anomalies
2. `create_recent_materialized_view.py` - Create materialized view for fast queries
3. `create_views_seasonal.py` - Create seasonal dual baseline view
4. `create_views_corrected.py` - Create corrected single baseline view (legacy)
5. `refresh_materialized_view.sh` - Helper script to refresh materialized view
6. `setup_venv.sh` - Virtual environment setup

### Archived Files (11 files moved to archive/)

**Old Data Generators:**
- `healthcare_gateway_generator.py` - Replaced by continuous_data_generator.py
- `healthcare_gateway_generator_minute.py` - Old version
- `tracking_generator.py` - Old version
- `transactions_generator.py` - Unused

**Old View Creators:**
- `create_views.py` - Replaced by create_views_corrected.py
- `create_views.py.backup` - Backup file
- `create_materialized_views.py` - Old version

**Old Analyzers:**
- `healthcare_api_analyzer_minute.py` - Unused
- `tracking_aggregator.py` - Unused
- `claims_comparison_analyzer.py` - Unused
- `claims_daily_comparison_2025-11-10_2025-11-03.json` - Old data file

### Documentation Organization

**Root Documentation (4 files):**
- `README.md` - Main quick start guide
- `ARCHITECTURE.md` - System architecture
- `PIPELINE_OPTIMIZATION.md` - Performance optimization guide
- `QUICK_REFERENCE.md` - Command reference

**Detailed Documentation (moved to docs/):**
- `docs/DEMO_GUIDE.md` - Demo walkthrough
- `docs/DEMO_FEATURES.md` - Feature list
- `docs/EXPANDABLE_ROWS_FEATURE.md` - UI feature details
- `docs/SEASONAL_ANOMALY_DETECTION.md` - Dual baseline explanation
- `docs/PIPELINE_CORRECTIONS.md` - Pipeline fixes history
- `docs/READY_TO_DEMO.md` - Demo checklist

---

## Quick Start (Use These Commands)

### Initial Setup
```bash
cd Tracking
./setup_venv.sh
python continuous_data_generator.py  # Choose 1 (Backfill)
./refresh_materialized_view.sh
python create_views_seasonal.py  # Optional
```

### Ongoing Use
```bash
# Generate new data
python continuous_data_generator.py  # Choose 2 (Continuous)

# Refresh views
./refresh_materialized_view.sh
```

---

## File Structure After Cleanup

```
Tracking/
├── continuous_data_generator.py       ⭐ Active
├── create_recent_materialized_view.py ⭐ Active
├── create_views_seasonal.py           ⭐ Active
├── create_views_corrected.py          ⭐ Active (legacy)
├── refresh_materialized_view.sh       ⭐ Active
├── setup_venv.sh                      ⭐ Active
├── requirements.txt
├── README.md                          ⭐ Updated with current scripts
├── CLEANUP_SUMMARY.md                 This file
├── archive/                           📦 11 old files
│   ├── create_materialized_views.py
│   ├── create_views.py
│   ├── create_views.py.backup
│   ├── healthcare_api_analyzer_minute.py
│   ├── healthcare_gateway_generator_minute.py
│   ├── healthcare_gateway_generator.py
│   ├── tracking_aggregator.py
│   ├── tracking_generator.py
│   ├── transactions_generator.py
│   ├── claims_comparison_analyzer.py
│   └── claims_daily_comparison_*.json
├── venv/
└── __pycache__/
```

---

## What Changed

### Before Cleanup
- 16+ Python scripts (unclear which to use)
- 10+ markdown files scattered in root
- No clear distinction between active and old scripts

### After Cleanup
- 6 active Python scripts (clear purpose for each)
- 4 root markdown files (quick start + reference)
- 6 detailed docs moved to docs/ folder
- 11 old scripts archived (not deleted, for reference)

---

## Benefits

1. **Clear Script Purpose** - Each active script has a specific, documented use case
2. **No Confusion** - Old scripts moved to archive/ but not deleted
3. **Better Documentation** - Main docs in root, detailed docs in docs/
4. **Quick Reference** - QUICK_REFERENCE.md shows exactly which script to use
5. **Git History Preserved** - Archived files still accessible if needed

---

## If You Need an Old Script

All archived scripts are still available in `archive/` folder:

```bash
cd Tracking/archive
ls -lh  # See all archived files
```

They're preserved in case you need to reference old logic or restore something.

---

## Documentation Hierarchy

```
README.md (root)                    → Quick start, main entry point
├── QUICK_REFERENCE.md              → Command cheat sheet
├── ARCHITECTURE.md                 → System architecture
├── PIPELINE_OPTIMIZATION.md        → Performance guide
└── Tracking/README.md              → Detailed script documentation

docs/                               → Detailed feature docs
├── DEMO_GUIDE.md
├── SEASONAL_ANOMALY_DETECTION.md
├── EXPANDABLE_ROWS_FEATURE.md
└── ... (3 more)
```

**Reading Order:**
1. `README.md` - Start here for quick setup
2. `QUICK_REFERENCE.md` - Commands you'll use daily
3. `Tracking/README.md` - Deep dive into scripts
4. `docs/` - Feature-specific details as needed

---

## Recommendations

### Use These Scripts
- **Daily:** `continuous_data_generator.py` (continuous mode)
- **Every 30 min:** `refresh_materialized_view.sh`
- **Rarely:** `create_views_seasonal.py` (once during setup)

### Read These Docs
- **First time:** `README.md` → `Tracking/README.md`
- **Daily reference:** `QUICK_REFERENCE.md`
- **Troubleshooting:** `PIPELINE_OPTIMIZATION.md`

### Archive Management
- **Keep archive/** - Don't delete old scripts
- **Git commit:** Commit this cleanup so it's tracked
- **Future cleanups:** Follow same pattern (archive/, not delete)

---

## Verification Commands

```bash
# Active scripts only
ls Tracking/*.py Tracking/*.sh

# Count archived files
ls Tracking/archive/ | wc -l

# Documentation structure
tree -L 1 -F | grep -E 'md$|docs/'
```

---

**Cleanup Date:** 2026-05-12  
**Active Scripts:** 6  
**Archived Scripts:** 11  
**Documentation Files:** 10 (4 root + 6 docs/)
