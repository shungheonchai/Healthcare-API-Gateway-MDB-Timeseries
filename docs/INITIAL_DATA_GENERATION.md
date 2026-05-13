# Initial Data Generation for New Environments

**Problem**: Z-score anomaly detection requires statistically significant baseline data to calculate accurate means and standard deviations.

**Solution**: Generate 7 days of initial historical data before using the anomaly detection dashboard.

---

## Why Initial Data is Required

### Z-Score Formula Requires Baseline

```
Z-Score = (Current Value - Baseline Mean) / Baseline StdDev
```

**Without baseline data:**
- Mean = undefined
- Standard Deviation = undefined
- Z-score = cannot be calculated
- **Result**: No anomalies will be detected ❌

**With sufficient baseline:**
- Mean = calculated from historical samples
- StdDev = calculated from historical samples
- Z-score = meaningful statistical measure
- **Result**: Accurate anomaly detection ✅

---

## Recommended: 7 Days of Data

### Why 7 Days?

| Data Amount | Purpose | Sufficient? |
|-------------|---------|-------------|
| **< 1 day** | Not enough samples | ❌ No |
| **1-2 days** | Basic mean/stddev | ⚠️ Marginal |
| **3 days** | Minimum for patterns | ⚠️ Minimum |
| **7 days** | Full week cycle | ✅ **Recommended** |
| **14+ days** | More robust baseline | ✅ Even better |

### Statistical Significance

**7 days provides:**
- **Complete weekly cycle**: Captures Monday-Sunday patterns
- **Day-of-week seasonality**: Different traffic on weekdays vs weekends
- **Sufficient samples**: ~170K documents across 15 endpoints
- **Per-endpoint baseline**: ~11K samples per endpoint
- **Hourly granularity**: 168 hours of data (7 × 24)

**Sample size per endpoint:**
```
7 days × 24 hours/day = 168 hours
168 hours × ~70 requests/hour (avg) = ~11,760 samples per endpoint
```

This is **statistically significant** for:
- Mean calculation (requires n > 30 for normal distribution)
- Standard deviation calculation (requires n > 30)
- Z-score threshold detection (3σ, 4σ, 5σ)

---

## How to Generate Initial Data

### Step 1: Run Data Generator

```bash
cd Tracking
source venv/bin/activate  # or venv\Scripts\activate on Windows

python continuous_data_generator.py
```

### Step 2: Choose Option 1

```
📊 Demo Data Generator

Choose mode:

1. Generate Initial Data (NEW environments - creates 7 days baseline)
2. Backfill (EXISTING databases - fill gaps to current time)
3. Continuous (keep generating data every 5 minutes)

Enter choice (1, 2, or 3): 1
```

### Step 3: Specify Days

```
Days of historical data to generate (default: 7, min: 3): 7
```

**Recommendations:**
- **Demo/Testing**: 3-7 days
- **Production simulation**: 7-14 days
- **Comprehensive baseline**: 14-30 days

### Step 4: Confirm

```
Generate 7 days of data? (yes/no): yes
```

The script will:
1. Generate 168 hours (7 × 24) of data
2. Create realistic patterns with day-of-week and hour-of-day variations
3. Insert ~170K documents into the Tracking collection
4. Provide ~11K samples per endpoint

**Time**: Takes 1-3 minutes to generate 7 days of data

---

## What Gets Generated

### Data Characteristics

**Realistic patterns:**
- ✅ Hour-of-day patterns (business hours busier than nights)
- ✅ Day-of-week patterns (weekdays busier than weekends)
- ✅ Per-endpoint latency profiles (claims slower than auth)
- ✅ Status code distribution (85% success, 10% 4xx, 5% 5xx)
- ✅ Seasonal variations (Monday morning spikes, Friday afternoon dips)

**Volume:**
```
Per Hour:
  - 15 endpoints × 50-100 requests/endpoint/hour
  - ~1,000 requests/hour total

Per Day:
  - ~24,000 requests/day

7 Days:
  - ~168,000 requests total
  - ~11,200 requests per endpoint
```

### Document Structure

Each document contains:
```json
{
  "timestamp": ISODate("2026-05-06T14:23:15.000Z"),
  "api_id": "req_482019",
  "api_endpoint": "/api/v1/claims/submit",
  "duration_ms": 478,
  "status_code": 200,
  "error": false
}
```

---

## After Initial Data Generation

### Step 5: Create Materialized View

```bash
python create_recent_materialized_view.py
```

This creates the `tracking_anomaly_baseline_mat` view with:
- Pre-computed means and standard deviations
- Z-scores for latency and error rates
- Hourly aggregated metrics

**Time**: Takes 10-30 seconds

### Step 6: Start Services

```bash
cd ..  # Back to project root
npm start
```

Dashboard will now show:
- ✅ Baseline metrics populated
- ✅ Z-scores calculated
- ✅ Anomalies detected (if any)

---

## Verification

### Check Data Volume

```bash
# In MongoDB shell or Compass
db.Tracking.countDocuments()
# Should show ~170,000 for 7 days
```

### Check Time Range

```bash
db.Tracking.aggregate([
  {
    $group: {
      _id: null,
      min_time: { $min: "$timestamp" },
      max_time: { $max: "$timestamp" }
    }
  }
])
# Should show 7 days span
```

### Check Per-Endpoint Samples

```bash
db.Tracking.aggregate([
  {
    $group: {
      _id: "$api_endpoint",
      count: { $sum: 1 }
    }
  },
  { $sort: { count: -1 } }
])
# Each endpoint should have ~11,000 documents
```

---

## Statistical Significance Explained

### Why 30+ Samples?

**Central Limit Theorem**: With n ≥ 30, sample means approximate normal distribution regardless of population distribution.

**For our use case:**
- We aggregate by **hour**
- Each hour has 50-100 requests per endpoint
- 7 days = 168 hours of data
- **168 hours >> 30 samples** ✅

### Z-Score Thresholds

| Threshold | Probability | Use Case |
|-----------|-------------|----------|
| Z ≥ 2 | ~2.3% | Too sensitive (many false positives) |
| Z ≥ 3 | ~0.3% | **Default** - good balance |
| Z ≥ 4 | ~0.006% | High severity only |
| Z ≥ 5 | ~0.00006% | Critical incidents only |

**With 7 days of data:**
- Baseline mean is accurate (168 samples)
- Baseline stddev is reliable (168 samples)
- Z-score thresholds are meaningful
- False positive rate matches probability

---

## Troubleshooting

### "Not enough data for z-score"

**Cause**: Less than 3 days of historical data

**Solution**: Generate more data
```bash
python continuous_data_generator.py
# Choose: 1 (Generate Initial Data)
# Enter: 7
```

### "No anomalies showing up"

**Cause**: Data is too uniform (no actual anomalies)

**Solution**: Use realtime generator to inject anomalies
```bash
python continuous_data_generator_realtime.py
# Press 'a' to inject EXTREME spikes
```

### "Baseline mean is 0"

**Cause**: Materialized view not created yet

**Solution**: Create the view
```bash
python create_recent_materialized_view.py
```

---

## Options by Use Case

### Quick Demo (30 minutes)
```bash
# Generate 1 day
python continuous_data_generator.py → 1 → 1

# Create view
python create_recent_materialized_view.py

# Use realtime generator for live anomalies
python continuous_data_generator_realtime.py
```

### Development (full features)
```bash
# Generate 7 days (recommended)
python continuous_data_generator.py → 1 → 7

# Create both views
python create_recent_materialized_view.py
python create_views_seasonal.py
```

### Production Simulation
```bash
# Generate 14-30 days
python continuous_data_generator.py → 1 → 14

# Create views
python create_recent_materialized_view.py
python create_views_seasonal.py
```

---

## Difference: Initial Data vs Backfill vs Continuous

| Mode | Use Case | Database State | Time Range |
|------|----------|----------------|------------|
| **Initial Data** | NEW environment | Empty | Past N days → now |
| **Backfill** | EXISTING database | Has data | Latest timestamp → now |
| **Continuous** | Live generation | Any | Now → future (ongoing) |

### When to Use Each

**Use Initial Data (Option 1) when:**
- ✅ Setting up for the first time
- ✅ Empty Tracking collection
- ✅ Need baseline data for z-scores

**Use Backfill (Option 2) when:**
- ✅ Already have some data
- ✅ Need to fill gaps
- ✅ Caught up to current time

**Use Continuous (Option 3) when:**
- ✅ Doing live demos
- ✅ Testing real-time updates
- ✅ Want fresh data every 5 minutes

---

## Summary

✅ **Recommended**: Generate 7 days of initial data for new environments  
✅ **Minimum**: 3 days (marginal statistical significance)  
✅ **Why**: Z-scores require baseline mean/stddev from historical data  
✅ **Volume**: ~170K documents (11K per endpoint) for 7 days  
✅ **Time**: 1-3 minutes to generate, 10-30 seconds to create views  
✅ **Result**: Accurate anomaly detection with meaningful z-score thresholds

---

**Next Steps After Initial Data:**
1. ✅ Generated 7 days: `python continuous_data_generator.py → 1 → 7`
2. ✅ Created view: `python create_recent_materialized_view.py`
3. ✅ Start services: `npm start`
4. ✅ Open dashboard: http://localhost:3000
5. ✅ View anomalies with statistical significance!
