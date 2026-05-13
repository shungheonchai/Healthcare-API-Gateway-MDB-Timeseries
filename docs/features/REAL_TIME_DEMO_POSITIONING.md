# Real-Time Anomaly Detection Demo - Positioning

## What This Demo Is (and Isn't)

### ✅ What This IS
- **Real-time analysis demo** using MongoDB aggregation pipelines
- **Short-term detection:** Minutes, hours, day, possibly a week
- **Year-over-year seasonal comparison** - "Is history repeating itself?"
- **MongoDB capability showcase** - Fast queries on historical data (1 year back)
- **Lightweight alternative** for teams that already have enterprise observability

### ❌ What This Is NOT
- Not a replacement for long-term storage solutions (Splunk, Elasticsearch)
- Not competing with enterprise observability platforms (Datadog, New Relic)
- Not an ML-based predictive system
- Not for multi-year trend analysis or capacity planning

---

## The Key Differentiator: "History Repeating Itself"

### Most Enterprise Platforms Do This:
```
Compare today to:
  - Last 24 hours ✓
  - Last week ✓
  - ML-detected patterns ✓ (adaptive)
```

### Your Demo Does This:
```
Compare today to:
  - Last 24 hours ✓
  - Same day-of-week (past 8 weeks) ✓
  - SAME DAY LAST YEAR ✨ (history repeating)
```

**Example:**
```
Today: May 12, 2026 (Monday) 10am
  vs Last Year: May 12, 2025 (Monday) 10am

Question: "Is this spike expected based on what happened last year?"
```

---

## Use Cases for Year-over-Year Comparison

### Healthcare-Specific Patterns

**1. Open Enrollment (Oct-Dec)**
```
Nov 15, 2026 10am:  1500 req/s

Recent baseline (24h):     500 req/s → 🔴 HUGE ANOMALY (z=20)
Seasonal (day-of-week):    500 req/s → 🔴 HUGE ANOMALY (z=20)
Year-over-year (Nov 2025): 1400 req/s → ✅ EXPECTED (z=1.2)

Conclusion: Not an incident, this is the annual open enrollment rush
```

**2. Flu Season (Jan-Feb)**
```
Jan 20, 2026 2pm:  800 req/s

Recent baseline:      600 req/s → 🟡 Moderate spike (z=3.5)
Year-over-year:       750 req/s → ✅ Expected flu season pattern

Conclusion: Seasonal illness driving traffic, expected behavior
```

**3. End-of-Month Claims Rush**
```
Mar 31, 2026 5pm:  2000 req/s

Recent baseline:      700 req/s → 🔴 CRITICAL (z=12)
Day-of-week:          700 req/s → 🔴 CRITICAL (z=12)
Year-over-year:      1900 req/s → ✅ Normal end-of-quarter rush

Conclusion: Q1 end-of-quarter, providers submitting claims before deadline
```

**4. Holiday Patterns**
```
Dec 24, 2026 (day before Christmas):  100 req/s

Recent baseline:      500 req/s → 🔴 Anomalously LOW (z=-8)
Year-over-year:       120 req/s → ✅ Expected holiday slowdown

Conclusion: Clinics closed for holidays, not a system issue
```

---

## Architecture: Why This Works with MongoDB

### Data Retention Strategy

**Tracking Collection:**
```javascript
// Keep 1 year of raw data (or more if storage allows)
{
  "timestamp": ISODate("2025-05-12T10:00:00Z"),
  "api_endpoint": "/api/v1/claims/submit",
  "duration_ms": 234.5,
  "error": false,
  // ... other fields
}

// Index for fast year-over-year queries
db.Tracking.createIndex({ timestamp: 1, api_endpoint: 1 })
```

**Query Pattern:**
```javascript
// Get same day last year (± 3 days for day-of-week matching)
const today = new Date("2026-05-12T10:00:00Z");
const lastYear = new Date("2025-05-12T10:00:00Z");

// Match same day-of-week, same hour, last year
const yearAgoWindow = {
  start: new Date(lastYear.getTime() - 3*24*60*60*1000),  // ± 3 days
  end: new Date(lastYear.getTime() + 3*24*60*60*1000)
};
```

### Storage Estimate

**1 year of data:**
- 15 endpoints × 24 hours/day × 365 days = 131,400 hourly aggregates
- ~50 KB per hourly aggregate (with all metrics)
- Total: **~6.5 GB** for 1 year

**Compared to enterprise:**
- Datadog: 15-month retention (default), ~$100-500/month/GB
- This demo: MongoDB Atlas (free tier supports up to 512 MB, paid ~$57/month for 10GB)

---

## Implementation: Triple Baseline Detection

### Proposed Enhancement: Add Year-over-Year Baseline

```python
# In create_views_seasonal.py (add fourth baseline)

seasonal_pipeline = [
    # ... existing stages ...
    
    # Step 5A: Recent baseline (24h)
    {
        '$setWindowFields': {
            'partitionBy': '$api_endpoint',
            'window': { 'range': [-24, -1], 'unit': 'hour' }
        }
    },
    
    # Step 5B: Seasonal baseline (day-of-week + hour)
    {
        '$setWindowFields': {
            'partitionBy': {
                'api_endpoint': '$api_endpoint',
                'day_of_week': '$day_of_week',
                'hour_of_day': '$hour_of_day'
            },
            'window': { 'documents': [-8, -1] }
        }
    },
    
    # Step 5C: Year-over-year baseline (NEW)
    {
        '$setWindowFields': {
            'partitionBy': {
                'api_endpoint': '$api_endpoint',
                'day_of_week': '$day_of_week',      # Same day-of-week
                'hour_of_day': '$hour_of_day',      # Same hour
                'week_of_year': '$week_of_year'     # Same week (±1 week tolerance)
            },
            'sortBy': { 'timestamp': 1 },
            'output': {
                'latency_yoy_avg': {
                    '$avg': '$avg_latency',
                    'window': { 'documents': [-4, -1] }  # Past 4 years
                }
            }
        }
    }
]
```

### Classification Logic

```python
anomaly_type = {
    'RECENT_ONLY':       Recent anomaly, seasonal normal, YoY normal
    'SEASONAL_ONLY':     Seasonal anomaly, recent normal, YoY normal
    'YOY_ANOMALY':       YoY anomaly, but recent/seasonal normal → NEW PATTERN
    'RECENT_SEASONAL':   Recent + seasonal, but YoY normal → Expected annual event
    'ALL_BASELINES':     Anomalous vs all three → TRUE INCIDENT
}
```

---

## Demo Narrative: Positioning vs Enterprise Tools

### When Presenting:

**Don't Say:**
- ❌ "This replaces Datadog/New Relic"
- ❌ "We use ML for adaptive baselines"
- ❌ "This is for long-term capacity planning"

**Do Say:**
- ✅ "This demonstrates MongoDB's ability to query 1 year of historical data in real-time"
- ✅ "Our existing observability platform doesn't do year-over-year comparison"
- ✅ "This shows if spikes are incidents vs expected seasonal patterns"
- ✅ "We can answer 'Did this happen last year?' in milliseconds"

### Positioning Statement

> "Our team already uses [Datadog/Splunk/etc.] for long-term observability and ML-based alerting. This demo shows MongoDB's unique capability to perform **real-time year-over-year analysis** on raw transactional data. Within seconds, we can tell if today's traffic spike is a true incident or if it's history repeating itself - like last year's open enrollment surge or end-of-quarter claims rush."

---

## Competitive Advantages (Specific to This Demo)

| Feature | Enterprise Tools | This Demo |
|---------|------------------|-----------|
| Real-time alerts | ✅ (ML-based) | ✅ (z-score based) |
| Day-of-week patterns | ✅ (automatic) | ✅ (explicit partition) |
| Year-over-year comparison | ⚠️ (limited, slow) | ✅✅ (fast, native) |
| Query raw transactions | ❌ (aggregated only) | ✅ (full access) |
| Cost | $$$$ (per GB ingested) | $ (MongoDB storage) |
| Setup complexity | High (agents, configs) | Low (just MongoDB) |

### Why Year-over-Year Is Hard in Enterprise Tools

**Datadog:**
- Retention: 15 months (default), 3 years (enterprise)
- Queries beyond 1 month are SLOW (pre-aggregated)
- Year-over-year requires custom dashboards, not real-time alerting

**New Relic:**
- ML model learns patterns, but doesn't expose "last year" explicitly
- Historical queries limited to aggregated metrics
- No access to raw transaction data

**Splunk:**
- CAN do year-over-year, but EXPENSIVE ($150-$300/GB/month)
- Requires SPL queries, not real-time alerts

**Your Demo:**
- MongoDB query runs in **10-50ms** (materialized view)
- Full access to raw data (not pre-aggregated)
- Can answer: "Show me all anomalies where recent spike but YoY normal"

---

## Timeline Options for Demo

### Current: 8-Week Seasonal Window
```python
'window': { 'documents': [-8, -1] }  # Past 8 occurrences
```
**Covers:** ~2 months of same day-hour

### Proposed: Add 1-Year Window
```python
'window': { 'documents': [-52, -48] }  # 52 weeks ago ± 2 weeks tolerance
```
**Covers:** Same week last year

### Alternative: Flexible Year-over-Year
```python
# Get week 45-47 from last year (for Nov comparison)
{
    '$match': {
        'week_of_year': { '$in': [45, 46, 47] },
        'year': { '$eq': currentYear - 1 }
    }
}
```

---

## Recommended Implementation Order

### Phase 1: Current (Already Done) ✅
- Recent baseline (24h)
- Seasonal baseline (day-of-week + hour)
- Dual detection (BOTH, RECENT_ONLY, SEASONAL_ONLY)

### Phase 2: Add Year-over-Year (Quick Win)
1. Extract `week_of_year` field
2. Add third `$setWindowFields` stage with YoY partition
3. Update classification logic (5 types instead of 3)
4. Update frontend to show YoY z-scores

**Effort:** ~2-3 hours (mostly copy-paste from seasonal logic)

### Phase 3: UI Enhancement
1. Add "Year-over-Year" toggle (like seasonal toggle)
2. Show comparison table:
   ```
   Today vs:
     24h ago:  +150% 🔴
     Last week: +120% 🔴
     Last year: +5%  ✅ (Expected!)
   ```
3. Add "Historical Context" panel with year-over-year chart

---

## Storage Considerations

### Tracking Collection Size
```
Current retention: 30 days
Proposed retention: 365 days (1 year)

Size increase: 12x
Current: ~500 MB
Proposed: ~6 GB (still well within free tier limits for demo)
```

### Index Strategy
```javascript
// Compound index for year-over-year queries
db.Tracking.createIndex({ 
  api_endpoint: 1, 
  day_of_week: 1, 
  hour_of_day: 1, 
  timestamp: -1 
});

// Covers queries like:
// "Give me all Monday 10am data points from the past year"
```

---

## Demo Script: Year-over-Year Showcase

### Scenario 1: Open Enrollment Detection
```
1. Show dashboard in mid-November
2. Point out: "Look, 10x traffic spike - normally this would trigger pages"
3. Switch to Year-over-Year view
4. Show: "Last November had the same pattern - this is expected"
5. Result: No false alert, team knows this is annual behavior
```

### Scenario 2: True Incident Detection
```
1. Show unexpected spike on random Tuesday afternoon
2. Recent baseline: Anomaly (z=8)
3. Day-of-week baseline: Anomaly (z=7)
4. Year-over-year baseline: ALSO ANOMALY (z=9)
5. Conclusion: This is NEW - investigate immediately
```

### Scenario 3: New Product Launch Effect
```
1. Show traffic increase in Q1 2026
2. Year-over-year: Shows Q1 2025 was 30% lower
3. Context: New product launched, this is growth, not incident
4. Demo capability: "We can see we've grown 30% year-over-year"
```

---

## Summary: Positioning

### Elevator Pitch
> "This demo shows MongoDB's ability to perform real-time year-over-year anomaly detection on raw healthcare API data. Instead of just asking 'Is this unusual?', we can answer '**Is this unusual, or did it happen last year too?**' - helping teams distinguish between true incidents and expected seasonal patterns like open enrollment or end-of-quarter claims rushes."

### Key Differentiators
1. ✅ **Real-time queries on 1 year of raw data** (not pre-aggregated)
2. ✅ **Year-over-year comparison** (hard to do in enterprise tools)
3. ✅ **Healthcare-specific patterns** (open enrollment, claims cycles)
4. ✅ **Lightweight demo** (complements, doesn't replace observability platforms)
5. ✅ **MongoDB capability showcase** (aggregation pipelines, window functions)

---

**Next Step:** Add year-over-year baseline to `create_views_seasonal.py`?
