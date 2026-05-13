# Tracking Scripts

Python scripts for data generation and MongoDB view creation.

## Quick Setup

### 1. Install Python Dependencies

**Windows:**
```cmd
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
```

**Mac/Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 2. Configure MongoDB

**Note:** Use the `.env` file in the **project root** (not in Tracking/).

The Python scripts automatically read from the root `.env` file.

To verify configuration:
```bash
python -c "from config import CONNECTION_STRING, DATABASE_NAME; print(f'Database: {DATABASE_NAME}')"
```

## Scripts

### Generate Data
```bash
python continuous_data_generator.py
# Choose:
#   1 - Generate Initial Data (NEW environments - 7 days baseline)
#   2 - Backfill (EXISTING databases - fill gaps)
#   3 - Continuous (keep generating every 5 min)
```

### Refresh Views
```bash
python create_recent_materialized_view.py
python create_views_seasonal.py
```

### Live Demo
```bash
python continuous_data_generator_realtime.py
# Press 'a' to inject anomalies
```

## Common Workflows

**Initial Setup (NEW environment):**
1. Install dependencies (above)
2. Configure .env (above)  
3. Generate initial data: `python continuous_data_generator.py` → Choose 1 → Enter 7 days
4. Create views: `python create_recent_materialized_view.py`

**Note**: 7 days of data creates ~170K documents, providing statistically significant baseline for z-score calculations.

**Regular Maintenance:**
- Refresh view every 30 min: `python create_recent_materialized_view.py`

See [SETUP.md](SETUP.md) for detailed documentation.
