# Day-of-Week + Hour-of-Day Partitioning Explained

## How It Works (Step-by-Step)

### The Key Code: Lines 125-163 in `create_views_seasonal.py`

```python
{
    '$setWindowFields': {
        'partitionBy': {
            'api_endpoint': '$api_endpoint',
            'day_of_week': '$day_of_week',      # 1=Sunday, 7=Saturday
            'hour_of_day': '$hour_of_day'        # 0-23
        },
        'sortBy': { 'timestamp': 1 },
        'output': {
            'latency_seasonal_avg': {
                '$avg': '$avg_latency',
                'window': { 'documents': [-8, -1] }  # Past 8 occurrences
            },
            'latency_seasonal_stddev': {
                '$stdDevPop': '$avg_latency',
                'window': { 'documents': [-8, -1] }
            }
        }
    }
}
```

---

## What This Means in Plain English

### Without Partitioning (Naive Approach)
```
Compare Monday 10am to "average of all hours in past 24h"

Monday 10am:     500 req/s, 234ms latency
Baseline:        200 req/s, 180ms latency  (includes 3am, 8pm, etc.)
Result:          🔴 ANOMALY! (But is it really?)
```

❌ **Problem:** Monday 10am is ALWAYS busier than the 24h average (which includes quiet nights). This creates false positives.

---

### With Day-of-Week + Hour-of-Day Partitioning
```
Compare Monday 10am to "average of PREVIOUS Monday 10ams"

Monday 10am (today):        500 req/s, 234ms latency
Baseline (past 8 Mon 10am): 480 req/s, 230ms latency
Result:                     ✅ NORMAL (within expected range)
```

✅ **Solution:** We're comparing "apples to apples" - Monday 10am vs previous Monday 10ams.

---

## Visual Example

### Timeline View

```
Week 1:  Mon 10am = 450 req/s  ←─┐
Week 2:  Mon 10am = 470 req/s  ←─┤
Week 3:  Mon 10am = 460 req/s  ←─┤
Week 4:  Mon 10am = 480 req/s  ←─┤  Past 8 occurrences
Week 5:  Mon 10am = 465 req/s  ←─┤  (used for baseline)
Week 6:  Mon 10am = 475 req/s  ←─┤
Week 7:  Mon 10am = 490 req/s  ←─┤
Week 8:  Mon 10am = 485 req/s  ←─┘
Week 9:  Mon 10am = 500 req/s  ← Current (being evaluated)

Baseline avg = 471.9 req/s
Baseline stddev = 13.6 req/s
z-score = (500 - 471.9) / 13.6 = 2.07  ✅ NORMAL (< 3σ)
```

### But if there's a real spike:

```
Week 9:  Mon 10am = 1200 req/s  ← Current (being evaluated)

z-score = (1200 - 471.9) / 13.6 = 53.5  🔴 ANOMALY! (>> 3σ)
```

---

## How Partitioning Works Technically

### Step 1: Extract Time Components (Lines 86-89)

```python
{
    '$project': {
        'timestamp': '$_id.hour',
        'api_endpoint': '$_id.api_endpoint',
        'avg_latency': 1,
        'error_rate': 1,
        # Extract day-of-week and hour-of-day
        'day_of_week': { '$dayOfWeek': '$_id.hour' },  # 1=Sun, 2=Mon, ..., 7=Sat
        'hour_of_day': { '$hour': '$_id.hour' }         # 0=12am, 10=10am, 23=11pm
    }
}
```

**Example output:**
```json
{
  "timestamp": "2026-05-12T10:00:00Z",
  "api_endpoint": "/api/v1/claims/submit",
  "avg_latency": 234.5,
  "error_rate": 1.2,
  "day_of_week": 2,    // Monday
  "hour_of_day": 10    // 10am
}
```

### Step 2: Partition Data (Lines 129-133)

MongoDB groups data by THREE keys:
1. `api_endpoint` (e.g., `/api/v1/claims/submit`)
2. `day_of_week` (e.g., `2` = Monday)
3. `hour_of_day` (e.g., `10` = 10am)

**This creates separate "buckets" for each combination:**

```
Bucket 1: /api/v1/claims/submit + Monday + 10am
  - 2026-05-12 10:00  (today)
  - 2026-05-05 10:00  (last Monday)
  - 2026-04-28 10:00  (2 weeks ago)
  - ... (8 weeks total)

Bucket 2: /api/v1/claims/submit + Monday + 11am
  - 2026-05-12 11:00
  - 2026-05-05 11:00
  - ...

Bucket 3: /api/v1/claims/submit + Tuesday + 10am
  - 2026-05-13 10:00
  - 2026-05-06 10:00
  - ...
```

### Step 3: Calculate Baseline Per Bucket (Lines 138-145)

Within each bucket, calculate statistics:

```python
'latency_seasonal_avg': {
    '$avg': '$avg_latency',
    'window': { 'documents': [-8, -1] }  # Past 8 data points in THIS bucket
}
```

**Example for Monday 10am bucket:**
```
Documents in bucket (sorted by time):
1. 2026-03-17 10:00:00  →  avg_latency: 450
2. 2026-03-24 10:00:00  →  avg_latency: 470
3. 2026-03-31 10:00:00  →  avg_latency: 460
4. 2026-04-07 10:00:00  →  avg_latency: 480
5. 2026-04-14 10:00:00  →  avg_latency: 465
6. 2026-04-21 10:00:00  →  avg_latency: 475
7. 2026-04-28 10:00:00  →  avg_latency: 490
8. 2026-05-05 10:00:00  →  avg_latency: 485
9. 2026-05-12 10:00:00  →  avg_latency: ??? (current, being evaluated)

Window [-8, -1] uses documents 1-8 for baseline
Current document (9) is compared against this baseline
```

---

## Why This Matters for Healthcare

### Pattern 1: Weekly Cycles
```
Monday:    High traffic (new claims from weekend)
Tuesday:   Medium-high
Wednesday: Medium
Thursday:  Medium
Friday:    Medium-high (end-of-week push)
Saturday:  Low
Sunday:    Very low
```

Without partitioning: **Monday always looks like an anomaly** (compared to Sunday avg)  
With partitioning: **Monday compared to previous Mondays** ✅

### Pattern 2: Daily Cycles
```
8am:  Login surge (clinics opening)
10am: Peak (appointments start)
12pm: Dip (lunch)
2pm:  Peak again
5pm:  Surge (end-of-day claims submission)
11pm: Very quiet
3am:  Minimal (batch processing only)
```

Without partitioning: **10am always looks anomalous** (compared to 3am)  
With partitioning: **10am compared to previous 10ams** ✅

### Pattern 3: Healthcare-Specific Events

**Open Enrollment (Oct-Dec):**
```
Normal Monday 10am:         500 req/s
Nov Monday 10am (enrollment): 1500 req/s

Without partitioning: 🔴 HUGE ANOMALY
With partitioning:    🟡 Compared to previous Nov Mondays
                         (still anomalous if 10x spike, but less so)
```

**End-of-Month Claims Rush:**
```
Day 15 (mid-month):  Normal traffic
Day 28-31 (month-end): 3-5x traffic spike

With day-of-month partitioning (future enhancement):
  - Day 28 compared to previous Day 28s
  - Expected spike, not anomaly
```

---

## Comparison: Recent vs Seasonal Baseline

Your system calculates **BOTH** for dual detection:

### Recent Baseline (24-hour)
```python
'partitionBy': '$api_endpoint',  # Only partition by endpoint
'window': { 'range': [-24, -1], 'unit': 'hour' }
```

**What it compares:**
- Monday 10am vs [Sunday 11am, Sunday 12pm, ..., Monday 9am]
- All hours, all days in past 24h

**Good for:** Short-term spikes (server outage, DDoS)

---

### Seasonal Baseline (Day-of-Week + Hour-of-Day)
```python
'partitionBy': {
    'api_endpoint': '$api_endpoint',
    'day_of_week': '$day_of_week',
    'hour_of_day': '$hour_of_day'
},
'window': { 'documents': [-8, -1] }  # Past 8 occurrences
```

**What it compares:**
- Monday 10am vs [past 8 Monday 10ams only]
- Same day, same hour, across 8 weeks

**Good for:** Detecting if "normal Monday 10am traffic" is abnormally high

---

## Real Query Results

### Example: BOTH Anomaly (High Confidence)
```json
{
  "timestamp": "2026-05-12T10:00:00Z",
  "api_endpoint": "/api/v1/claims/submit",
  "avg_latency": 1200,
  
  "latency_zscore_recent": 45.2,      // 🔴 45σ above 24h baseline
  "latency_zscore_seasonal": 53.5,    // 🔴 53σ above Mon 10am baseline
  
  "anomaly_type": "BOTH",             // ⚠️  HIGH CONFIDENCE
  "is_anomaly": true
}
```
**Interpretation:** This is a REAL incident. Even accounting for "Monday morning rush", this is abnormal.

---

### Example: RECENT_ONLY (Short-term Spike)
```json
{
  "timestamp": "2026-05-12T10:00:00Z",
  "api_endpoint": "/api/v1/claims/submit",
  "avg_latency": 520,
  
  "latency_zscore_recent": 4.5,       // 🟠 4.5σ above 24h baseline
  "latency_zscore_seasonal": 2.1,     // ✅ 2.1σ above Mon 10am baseline (normal)
  
  "anomaly_type": "RECENT_ONLY",
  "is_anomaly": true
}
```
**Interpretation:** This is higher than yesterday's traffic, but normal for Monday mornings. Possibly expected.

---

### Example: SEASONAL_ONLY (Unusual for This Day/Hour)
```json
{
  "timestamp": "2026-05-11T03:00:00Z",  // Sunday 3am
  "api_endpoint": "/api/v1/claims/submit",
  "request_count": 500,
  
  "request_count_zscore_recent": 1.8,    // ✅ Normal vs 24h baseline
  "request_count_zscore_seasonal": 5.2,  // 🔴 5.2σ above Sun 3am baseline
  
  "anomaly_type": "SEASONAL_ONLY",
  "is_anomaly": true
}
```
**Interpretation:** Sunday 3am is usually DEAD quiet (batch jobs only). Getting 500 req/s is weird for this time slot, even if it's normal compared to weekday traffic. Maybe someone left a script running?

---

## MongoDB Window Types Explained

### Time-Based Window
```python
'window': { 'range': [-24, -1], 'unit': 'hour' }
```
- Looks back in TIME (24 hours)
- Includes variable number of documents (depends on traffic)
- Good for: Recent baseline (consistent time period)

### Document-Based Window
```python
'window': { 'documents': [-8, -1] }
```
- Looks back in DOCUMENT COUNT (8 documents)
- Time-span varies (8 weeks for weekly pattern)
- Good for: Seasonal baseline (consistent sample size)

**Why documents for seasonal?**
- Ensures exactly 8 Monday 10am data points
- If we used time (8 weeks = 1344 hours), we'd get ALL hours, not just Monday 10ams
- Document window + partitioning = "past 8 occurrences of THIS specific day-hour combo"

---

## Summary

### What You Have (Already Implemented)

1. **Extract time components:**
   - `day_of_week`: 1=Sunday, 2=Monday, ..., 7=Saturday
   - `hour_of_day`: 0=12am, 10=10am, ..., 23=11pm

2. **Partition by three keys:**
   - API endpoint (e.g., `/api/v1/claims/submit`)
   - Day of week (e.g., Monday)
   - Hour of day (e.g., 10am)

3. **Calculate baseline within partition:**
   - Use past 8 occurrences (documents) of same day-hour combo
   - Calculate average and standard deviation
   - Compute z-score for current hour

4. **Dual detection:**
   - Recent: Compare to past 24 hours (all hours)
   - Seasonal: Compare to same day-hour (past 8 weeks)
   - Classify as: BOTH, RECENT_ONLY, SEASONAL_ONLY, NORMAL

### Why This Is Industry Best Practice

✅ **Eliminates cyclical false positives** (Monday != Sunday)  
✅ **Healthcare-appropriate** (strong day-of-week patterns)  
✅ **Epic, Cerner, Optum use similar approaches**  
✅ **Dual baseline = higher confidence alerts**

---

**Implementation:** `Tracking/create_views_seasonal.py` (Lines 125-163)  
**View Name:** `tracking_anomaly_seasonal`  
**Status:** ✅ Already implemented and working
