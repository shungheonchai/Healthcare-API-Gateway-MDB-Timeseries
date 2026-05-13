# Tracking Scripts Setup Guide

This directory contains Python scripts for generating data and creating MongoDB views.

## 🚀 Quick Setup

### 1. Install Dependencies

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

### 2. Configure MongoDB Connection

**Important:** Create a `.env` file in the **project root** (not in Tracking/).

From project root:
```bash
# Copy the example file
cp .env.example .env

# Edit with your credentials
nano .env  # or use your preferred editor
```

Update `.env` with your MongoDB connection details:

```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/?appName=HealthcareGateway
MONGODB_DB_NAME=HPNS
PORT=5000
```

**Security Note**: The `.env` file is in `.gitignore` and will NOT be committed to git.

**Note**: Both the backend and Python scripts read from this single root `.env` file.

### 3. Verify Configuration

Test that the configuration is working:

```bash
source venv/bin/activate
python -c "from config import CONNECTION_STRING, DATABASE_NAME; print(f'Database: {DATABASE_NAME}'); print('Connection: OK' if '<username>' not in CONNECTION_STRING else 'Please configure .env')"
```

## 📁 Available Scripts

### Data Generation

#### `continuous_data_generator.py`
Generates historical or continuous data with realistic patterns and anomalies.

```bash
python continuous_data_generator.py
# Choose:
#   1 - Backfill: Generate historical data from latest timestamp to now
#   2 - Continuous: Keep generating data every 5 minutes
```

**Use cases:**
- Initial data population
- Scheduled data generation (via cron)
- Long-running background data source

#### `continuous_data_generator_realtime.py`
Real-time data generator for live demos (1-5 second intervals).

```bash
python continuous_data_generator_realtime.py
# Choose interval: 1, 2, or 5 seconds
# Press 'a' + Enter to manually inject anomaly spikes
```

**Use cases:**
- Live demos with 1-minute lookback windows
- Testing real-time detection
- Interactive demonstrations

### View Creation

#### `create_recent_materialized_view.py`
Creates materialized view for fast Recent-Only (24h) queries.

```bash
python create_recent_materialized_view.py
```

**When to run:**
- After generating new data
- Periodically (every 30 minutes via cron)
- Before running demos

**Performance:** 10-50ms query time vs 2-5 seconds for virtual views.

#### `create_views_seasonal.py`
Creates virtual view for dual-baseline (Recent + Seasonal) detection.

```bash
python create_views_seasonal.py
```

**When to run:**
- Initial setup
- After schema changes
- When adding new endpoints

#### `create_views_corrected.py`
Legacy script for single baseline view (mostly replaced by materialized version).

```bash
python create_views_corrected.py
```

## 🔄 Typical Workflow

### Initial Setup
```bash
# 1. Setup environment (see step 1 above for Windows/Mac/Linux commands)
python3 -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt

# 2. Configure .env
cp .env.example .env
# Edit .env with your credentials

# 3. Generate initial data (30 days)
python continuous_data_generator.py
# → Choose 1 (Backfill)

# 4. Create materialized view
python create_recent_materialized_view.py

# 5. Create seasonal view (optional)
python create_views_seasonal.py
```

### Ongoing Maintenance
```bash
# Refresh materialized view (run every 30 minutes)
python create_recent_materialized_view.py
```

### For Demos
```bash
# Start real-time generator
python continuous_data_generator_realtime.py
# → Choose 2 (2-second interval)
# → Press 'a' to inject anomalies on demand

# In another terminal: Refresh view after anomalies
python create_recent_materialized_view.py
```

## 🤖 Automation (Optional)

### Cron Job for Automatic View Refresh

```bash
# Edit crontab
crontab -e

# Add this line (refresh every 30 minutes)
*/30 * * * * cd /path/to/Tracking && source venv/bin/activate && python create_recent_materialized_view.py >> /tmp/view-refresh.log 2>&1
```

### Systemd Service for Continuous Data Generation

Create `/etc/systemd/system/healthcare-datagen.service`:

```ini
[Unit]
Description=Healthcare Gateway Data Generator
After=network.target

[Service]
Type=simple
User=youruser
WorkingDirectory=/path/to/Tracking
ExecStart=/path/to/Tracking/venv/bin/python continuous_data_generator.py
Restart=always

[Install]
WantedBy=multi-user.target
```

Then:
```bash
sudo systemctl enable healthcare-datagen
sudo systemctl start healthcare-datagen
```

## 🧪 Testing

### Verify Data Generation
```bash
# Check document count
mongosh "your-connection-string" --eval "
use HPNS
db.Tracking.countDocuments()
"
```

### Verify Views
```bash
# Check materialized view
mongosh "your-connection-string" --eval "
use HPNS
db.tracking_anomaly_baseline_mat.countDocuments()
db.tracking_anomaly_baseline_mat.findOne()
"
```

### Verify Configuration
```bash
python -c "from config import CONNECTION_STRING, DATABASE_NAME; print(f'Using database: {DATABASE_NAME}')"
```

## 🐛 Troubleshooting

### "ModuleNotFoundError: No module named 'config'"
**Solution:** Make sure you're in the `Tracking/` directory and virtual environment is activated.

```bash
cd Tracking
source venv/bin/activate
```

### "WARNING: MongoDB credentials not configured!"
**Solution:** Create a `.env` file with your MongoDB credentials.

```bash
cp .env.example .env
# Edit .env with your actual credentials
```

### "pymongo.errors.ServerSelectionTimeoutError"
**Possible causes:**
1. MongoDB connection string is incorrect
2. IP address not whitelisted in MongoDB Atlas
3. Network connectivity issues

**Solution:**
- Verify connection string in `.env`
- Add your IP to MongoDB Atlas whitelist
- Test connection: `ping <your-cluster-domain>`

### "ModuleNotFoundError: No module named 'pymongo'"
**Solution:** Activate virtual environment first.

```bash
source venv/bin/activate  # Mac/Linux
# OR: venv\Scripts\activate  # Windows
```

## 📊 Generated Data Characteristics

### Realistic Patterns
- **Request volume**: Varies by day-of-week and hour
  - Weekdays: Higher traffic during business hours (9 AM - 5 PM)
  - Weekends: Lower overall traffic
  - Night hours: Minimal traffic

- **Latency**: Realistic ranges per endpoint type
  - Auth: 100-200ms
  - Search: 200-300ms
  - Claims: 400-500ms
  - With natural ±10% variance

- **Error rates**: 5-10% baseline
  - 400 errors: 4%
  - 500 errors: 1-2%

### Anomalies
- **Frequency**: 10-20% of generated hours contain anomalies
- **Severity**: 10-20x multiplier for latency
- **Types**: Latency spikes, error rate increases, traffic surges
- **Pattern**: Can be injected on specific endpoints

## 🔒 Security Best Practices

1. **Never commit `.env` files** - Always use `.env.example` as template
2. **Rotate credentials regularly** - Update MongoDB passwords periodically
3. **Use least privilege** - MongoDB user should have minimal required permissions
4. **Monitor access logs** - Review MongoDB Atlas access logs regularly
5. **Use environment variables** - Never hardcode credentials in scripts

## 📚 Related Documentation

- [Main README](../README.md) - Project overview
- [ARCHITECTURE.md](../ARCHITECTURE.md) - System architecture
- [Backend API Reference](../backend/API_REFERENCE.md) - API endpoints

---

**Need help?** Open an issue or check the main project README.
