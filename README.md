# Healthcare API Gateway Monitoring System

> Real-time anomaly detection for healthcare API gateways using MongoDB aggregation pipelines and z-score analysis.

[![MongoDB](https://img.shields.io/badge/MongoDB-5.0+-green.svg)](https://www.mongodb.com/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-blue.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18+-blue.svg)](https://reactjs.org/)
[![Python](https://img.shields.io/badge/Python-3.9+-yellow.svg)](https://www.python.org/)

---

## 🎯 Overview

A production-ready monitoring system that detects anomalies in healthcare API gateway traffic using statistical analysis. Features include:

- **Dual-Baseline Detection**: Compare against both recent (24h) and seasonal (day-of-week/hour) patterns
- **Real-Time Analysis**: Query performance of 10-50ms using materialized views
- **Year-Over-Year Comparison**: Distinguish between incidents and expected seasonal patterns
- **Healthcare-Aware**: Handles open enrollment spikes, end-of-month claims, and cyclical patterns
- **Interactive Dashboard**: Expandable rows with detailed timelines and MongoDB pipeline transparency

---

## 🚀 Quick Start (10 minutes)

### Prerequisites

- MongoDB Atlas account (or local MongoDB 5.0+)
- Node.js 18+
- Python 3.9+

### 1. Clone and Install

```bash
git clone <repository-url>
cd PBM-RxLink-Shawn

# Install all dependencies at once
npm run setup

# OR install individually:
# npm run setup:backend
# npm run setup:frontend
```

### 2. Setup Python Environment

**Windows:**
```cmd
cd Tracking
python -m venv venv          # Create virtual environment in "venv" folder
venv\Scripts\activate        # Activate it
pip install -r requirements.txt
cd ..
```

**Mac/Linux:**
```bash
cd Tracking
python3 -m venv venv         # Create virtual environment in "venv" folder
source venv/bin/activate     # Activate it
pip install -r requirements.txt
cd ..
```

### 3. Configure Environment Variables

Create a single `.env` file in the project root:

**Windows:**
```cmd
copy .env.example .env
notepad .env
```

**Mac/Linux:**
```bash
cp .env.example .env
nano .env
```

Update with your MongoDB credentials:
```env
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/...
MONGODB_DB_NAME=HPNS
PORT=5000
```

This single `.env` file is shared by both the backend and Python scripts.

### 4. Generate Sample Data

**For NEW environments** (empty database), generate initial baseline data:

```bash
cd Tracking
# Activate venv first (see step 2)

# Generate initial historical data
python continuous_data_generator.py
# → Choose: 1 (Generate Initial Data)
# → Enter: 7 (generates 7 days of data - sufficient for z-score baseline)

# Create materialized view
python create_recent_materialized_view.py
```

**Why 7 days?** Z-score anomaly detection requires statistically significant baseline data:
- Minimum 3 days for basic patterns
- **7 days recommended** for day-of-week seasonality
- Creates ~170K documents across 15 API endpoints
- Sufficient samples per endpoint for accurate mean/stddev calculations

### 5. Start Services

**Option 1: Using npm (Recommended - works on all platforms)**
```bash
# From project root
npm install    # Install concurrently
npm start      # Starts both backend and frontend
```

**Option 2: Start separately**

Terminal 1 - Backend:
```bash
npm run backend
# OR: cd backend && npm run dev
```

Terminal 2 - Frontend:
```bash
npm run frontend
# OR: cd system-monitor && npm start
```

This starts:
- **Backend API**: http://localhost:5000
- **Frontend Dashboard**: http://localhost:3000

### 6. View Dashboard

Open **http://localhost:3000** in your browser.

---

## 📊 Key Features

### Anomaly Detection Modes

| Mode | Baseline | Use Case | Performance |
|------|----------|----------|-------------|
| **Recent Only (24h)** | Rolling 24-hour window | Short-term spikes, sudden incidents | 10-50ms (materialized) |
| **Seasonal (Dual)** | 24h + day-of-week/hour patterns | Cyclical patterns, open enrollment | 100-200ms (virtual view) |

### Detection Algorithm

```
Z-Score = (Current Value - Baseline Mean) / Baseline StdDev

Anomaly Thresholds:
- CRITICAL: |z-score| ≥ 5
- HIGH: |z-score| ≥ 4  
- MEDIUM: |z-score| ≥ 3 (default)
```

### Dashboard Features

- ✅ **Anomaly Timeline**: Click any row to see individual anomaly occurrences with timestamps
- ✅ **Flexible Lookback**: 1 minute to 24 hours (supports decimals: 0.083 = 5 min)
- ✅ **Severity Filtering**: Filter by Critical/High/Medium severity
- ✅ **Infinite Scroll**: Loads more anomalies as you scroll
- ✅ **Pipeline Transparency**: View the actual MongoDB aggregation pipeline
- ✅ **Auto-Refresh**: Updates every 30 seconds (configurable)

---

## 🏗️ Architecture

> **Important**: This system uses a **two-collection architecture**. See [docs/architecture/COLLECTION_ARCHITECTURE.md](docs/architecture/COLLECTION_ARCHITECTURE.md) for complete details.

### Data Flow

```
API Gateway Requests
    ↓
┌─────────────────────────────────────────────────┐
│ Transaction Collection (Full Gateway Logs)      │  ← Production: Full data, all fields
│ (Not implemented in demo)                       │     15-25 fields per request
└─────────────────────────────────────────────────┘
    ↓ Extract minimal fields (in production)
┌─────────────────────────────────────────────────┐
│ Tracking Collection (Simplified Historical)     │  ← Demo: Simplified skeleton
│ 4.2M docs                                       │     Only 4-5 essential fields
└─────────────────────────────────────────────────┘     (timestamp, endpoint, latency, status, error)
    ↓ Aggregate by hour
Hourly Metrics (170K docs)
    ↓
┌─────────────────────┬─────────────────────┐
│ Materialized View   │ Virtual View        │
│ (Recent Only)       │ (Seasonal)          │
│ 139K docs           │ 31K docs            │
│ 10-50ms queries     │ 100-200ms queries   │
└─────────────────────┴─────────────────────┘
    ↓                       ↓
Backend API (Node.js/TypeScript)
    ↓
Frontend Dashboard (React)
```

### Collections

| Collection | Type | Fields | Purpose | Production Use |
|-----------|------|--------|---------|----------------|
| `Transaction` | Full logs | 15-25 fields | Complete audit trail, debugging | Short retention (30-90 days) |
| `Tracking` | Simplified | 4-5 fields | Historical trends, cost-optimized | Long retention (1-2 years) |
| `tracking_hourly_metrics` | Aggregated | 10-12 fields | Pre-computed stats | Fast queries |
| `tracking_anomaly_baseline_mat` | Materialized | Hourly | Fast recent-only queries |
| `tracking_anomaly_seasonal` | Virtual/Collection | Hourly | Dual-baseline detection |

---

## 🔧 API Reference

### Endpoints

#### Get Anomaly Dashboard
```bash
GET /api/anomaly-detection/dashboard?lookbackHours=24&zScoreThreshold=3
```

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "api_endpoint": "/api/v1/claims/submit",
      "latestTimestamp": "2026-05-12T14:00:00.000Z",
      "maxLatencyZScore": 12.36,
      "severity": "CRITICAL",
      "anomalyCount": 3
    }
  ]
}
```

#### Get Endpoint Anomaly Timeline
```bash
GET /api/anomaly-detection/endpoint-points?endpoint=/api/v1/claims/submit&lookbackHours=24
```

**Response**: Array of individual anomaly occurrences with timestamps and z-scores.

#### View Aggregation Pipeline
```bash
GET /api/anomaly-detection/pipeline?lookbackHours=24
```

See [backend/API_REFERENCE.md](backend/API_REFERENCE.md) for complete documentation.

---

## 📁 Project Structure

```
PBM-RxLink-Shawn/
├── backend/                      # Node.js/TypeScript API
│   ├── src/
│   │   ├── controllers/
│   │   │   └── anomalyDetection.ts   # Core detection logic
│   │   ├── routes/
│   │   └── db/mongo.ts               # MongoDB connection
│   └── package.json
├── system-monitor/               # React Dashboard
│   ├── src/
│   │   ├── AnomalyDashboard.tsx      # Main UI component
│   │   └── AnomalyDashboard.css
│   └── package.json
├── Tracking/                     # Python Data Pipeline
│   ├── continuous_data_generator.py          # Generate sample data
│   ├── continuous_data_generator_realtime.py # Real-time generator
│   ├── create_recent_materialized_view.py    # Materialized view
│   ├── create_views_seasonal.py              # Seasonal view
│   └── README.md                             # Script documentation
├── docs/                         # Documentation
│   ├── INDEX.md                              # Documentation navigation map
│   ├── setup/                                # Setup guides
│   ├── architecture/                         # System design
│   ├── features/                             # Feature documentation
│   └── github/                               # Release preparation
├── package.json                  # npm scripts (start, setup, etc.)
└── README.md                     # This file
```

---

## 🛠️ Maintenance

### Refresh Materialized View

The materialized view needs periodic refresh to include new data:

```bash
cd Tracking
source venv/bin/activate
python create_recent_materialized_view.py
```

**Recommended**: Set up a cron job for automatic refresh:

```bash
# Refresh every 30 minutes
*/30 * * * * cd /path/to/Tracking && source venv/bin/activate && python create_recent_materialized_view.py
```

### Continuous Data Generation (for demos)

```bash
cd Tracking
source venv/bin/activate

# Real-time generation (every 1-2 seconds)
python continuous_data_generator_realtime.py
# → Choose interval (1, 2, or 5 seconds)
# → Press 'a' + Enter to manually inject anomaly spikes
```

---

## 🧪 Testing

### Verify Installation

```bash
# Check MongoDB collections
mongosh "<your-connection-string>" --eval "
use HPNS
db.Tracking.countDocuments()
db.tracking_anomaly_baseline_mat.countDocuments()
"

# Test backend API
curl http://localhost:5000/api/anomaly-detection/dashboard?lookbackHours=1 | jq

# Test frontend
open http://localhost:3000
```

### Generate Test Anomalies

```bash
cd Tracking
source venv/bin/activate

# Run real-time generator and press 'a' to inject spikes
python continuous_data_generator_realtime.py

# Refresh view to see new anomalies
python create_recent_materialized_view.py
```

---

## 🐛 Troubleshooting

| Issue | Solution |
|-------|----------|
| No anomalies showing | Run backfill: `python continuous_data_generator.py` (option 1)<br>Refresh view: `python create_recent_materialized_view.py` |
| Stale data | Refresh materialized view (see Maintenance section) |
| MongoDB connection error | Check connection string and IP whitelist in MongoDB Atlas |
| ModuleNotFoundError | `cd Tracking && source venv/bin/activate && pip install -r requirements.txt` |
| Frontend won't start | `cd system-monitor && npm install` |
| Backend won't start | `cd backend && npm install` |

---

## 📚 Documentation

**Start here:**
- **[docs/INDEX.md](docs/INDEX.md)** - Complete documentation navigation map

**Essential guides:**
- **[docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)** - System design and data flow
- **[docs/setup/CROSS_PLATFORM_GUIDE.md](docs/setup/CROSS_PLATFORM_GUIDE.md)** - Cross-platform setup (Windows/Mac/Linux)
- **[backend/API_REFERENCE.md](backend/API_REFERENCE.md)** - API endpoints reference

**Component documentation:**
- **[Tracking/README.md](Tracking/README.md)** - Python scripts quick reference
- **[Tracking/SETUP.md](Tracking/SETUP.md)** - Detailed Python setup
- **[backend/README.md](backend/README.md)** - Backend service documentation
- **[system-monitor/README.md](system-monitor/README.md)** - Frontend dashboard documentation

**Advanced topics:**
- **[docs/features/](docs/features/)** - Feature implementation guides
- **[docs/github/](docs/github/)** - GitHub release preparation
- See [docs/INDEX.md](docs/INDEX.md) for complete navigation

---

## 🏥 Healthcare-Specific Features

### Monitored API Endpoints

- **Patient Services**: Search, Demographics, Medical History
- **Claims Processing**: Submit, Status, Search, Adjudication
- **Eligibility**: Verify, Benefits
- **Provider Services**: Search, Credentials
- **Pharmacy**: Prescriptions, Formulary
- **Authentication**: Login, Token Verification

### Handled Patterns

- **Open Enrollment** (Oct-Dec): 3-10x traffic spikes
- **End-of-Month Claims**: Processing deadline rushes
- **Day-of-Week Patterns**: Monday peaks, weekend lulls
- **Hour-of-Day Patterns**: Business hours vs. off-hours

---

## 🎓 Key Concepts

### Why Dual Baseline?

**Problem**: Traditional anomaly detection flags expected patterns as incidents.

**Example**:
- Monday 10 AM always has 500 req/s (normal for Mondays)
- Recent 24h average: 300 req/s (includes quiet Sunday)
- Traditional detection: 🔴 ANOMALY (false positive)

**Solution**: Compare Monday 10 AM to **previous Monday 10 AMs**, not all hours.

### Why Materialized Views?

**Performance comparison**:
- Virtual view: 2-5 seconds (calculates on-the-fly)
- Materialized view: 10-50ms (pre-computed)

Trade-off: Requires periodic refresh, uses disk storage.

### Why Hourly Granularity?

- **Performance**: Millions of requests → manageable aggregates
- **Statistical Significance**: More samples per bucket
- **Industry Standard**: Datadog, New Relic use 1-hour buckets for historical data

---

## 🤝 Contributing

This is a demo/reference implementation. For production use:

1. Add authentication/authorization
2. Configure environment variables properly
3. Set up monitoring and alerting
4. Implement proper error handling
5. Add comprehensive testing

---

## 📄 License

[Your License Here]

---

## 🙏 Acknowledgments

Built with:
- MongoDB Atlas (database)
- Node.js + Express (backend)
- React (frontend)
- Python + PyMongo (data pipeline)

**MongoDB Features Showcased**:
- Aggregation Pipeline with `$setWindowFields`
- Materialized Views with `$merge`
- Time Series Collections
- Atlas Search (optional)

---

**Questions?** See [docs/](docs/) or open an issue.

**Ready to detect anomalies!** 🚀
