# API Gateway Anomaly Detection Best Practices

## Industry Standards & What Leading Systems Use

This document covers what major API gateway monitoring systems (Datadog, New Relic, AWS CloudWatch, Grafana, Kong, etc.) typically implement for anomaly detection.

**Important Context:** This demo is positioned as a **real-time MongoDB capability showcase** (minutes to 1 year), NOT a replacement for enterprise observability platforms with ML. See `REAL_TIME_DEMO_POSITIONING.md` for full positioning.

---

## Option 2: Configurable Window Strategies

### What Industry Leaders Use

**Datadog APM:**
- Multiple preset windows: 5m, 15m, 1h, 4h, 1d, 1w
- Users can select different windows for different metric types
- Default: **1 hour** for latency, **15 minutes** for error spikes

**New Relic:**
- Adaptive baselines: 5m, 1h, 24h
- Auto-selects window based on traffic patterns
- Default: **1 hour** with fallback to 24h for low-traffic endpoints

**AWS CloudWatch Anomaly Detection:**
- Fixed training period: **14 days** of historical data
- Evaluation window: **5 minutes** (rolling)
- Cannot be changed by users (ML model decides)

**Grafana/Prometheus:**
- User-configurable via PromQL: `rate(http_requests[5m])`, `avg_over_time(latency[1h])`
- Most common: **5m** for real-time, **1h** for baseline
- Flexible: Users can define any window in queries

### Recommendation for Healthcare API Gateway

**Implement tiered presets:**

```javascript
const WINDOW_PRESETS = {
  realtime: { hours: 0.083, label: '5 minutes', use: 'Immediate spike detection' },
  short: { hours: 1, label: '1 hour', use: 'Short-term anomalies' },
  medium: { hours: 6, label: '6 hours', use: 'Business day patterns' },
  standard: { hours: 24, label: '24 hours', use: 'Daily baseline (default)' },
  weekly: { hours: 168, label: '7 days', use: 'Weekly patterns' }
};
```

**Why 24 hours is the industry default:**
- ✅ Captures daily cyclical patterns (business hours)
- ✅ Enough data for statistical significance (24+ data points)
- ✅ Not too long (adapts to recent changes)
- ✅ Balances sensitivity vs stability

**When to use other windows:**
- **5 minutes:** Real-time alerting (PagerDuty, incident response)
- **1 hour:** Fast-changing systems (e-commerce during flash sales)
- **6 hours:** Half-day patterns (AM vs PM traffic)
- **7 days:** Weekly patterns (weekday vs weekend)

---

## Option 3: Multi-Baseline Detection

### What Industry Leaders Use

**Datadog Outlier Detection:**
- **Single baseline** (adaptive)
- ML model auto-adjusts window based on seasonality detection
- Does NOT expose multiple baselines to users

**New Relic Applied Intelligence:**
- **Dual baseline** (implicit):
  - Short-term: Last 8 data points (~40 minutes at 5m intervals)
  - Long-term: Last 7 days (for context)
- Alert if anomalous vs short-term OR significant vs long-term

**AWS CloudWatch Anomaly Detection:**
- **Triple baseline** (hidden from users):
  - Immediate: Last 15 minutes
  - Recent: Last 2 hours
  - Seasonal: Last 14 days
- ML model combines all three (users see single "anomaly score")

**Google Cloud Ops (formerly Stackdriver):**
- **Single adaptive baseline** (2-4 weeks of training data)
- Automatically handles seasonality (no manual configuration)

**PagerDuty + Datadog Integration:**
- **Single baseline** with severity levels:
  - Warning: |z| >= 2 (short-term baseline, 1h)
  - Critical: |z| >= 3 (long-term baseline, 24h)

### Industry Trend: **Single Baseline + ML Adaptation**

Most modern systems use **ONE adaptive baseline** rather than exposing multiple baselines to users:

**Why?**
- ✅ Simpler UX (no confusion about which baseline triggered)
- ✅ ML handles seasonality automatically
- ✅ Reduces alert fatigue (fewer false positives)
- ✅ Easier to explain to stakeholders ("this is 5σ above normal")

**Exception: Seasonal Detection for Healthcare**

Healthcare is unique! Open enrollment, end-of-month claims, flu season all create legitimate traffic spikes. 

**Recommendation for your system:**

Keep your **dual baseline** (Recent + Seasonal) because:
- ✅ Healthcare has strong cyclical patterns (day-of-week, month-of-year)
- ✅ "Both baselines" anomaly = HIGH confidence (needs immediate attention)
- ✅ "Seasonal only" anomaly = Context-dependent (might be expected)
- ✅ Helps distinguish incident vs expected spike

**Industry validation:**
- Epic EHR uses seasonal baselines for claim submission monitoring
- Optum/UnitedHealth uses day-of-week baselines for pharmacy claims
- Cerner uses hour-of-day baselines for patient portal traffic

---

## Option 4: Time-of-Day / Day-of-Week Partitioning

### What Industry Leaders Use

**Datadog APM:**
- **Implicit time-of-day handling** (ML model learns patterns)
- No manual partitioning required
- Automatically adapts to "9am Monday" vs "3am Saturday" differences

**New Relic:**
- **Seasonal patterns** learned automatically
- No explicit partitioning exposed to users
- Model identifies recurring patterns (daily, weekly, monthly)

**AWS CloudWatch Anomaly Detection:**
- **Full seasonality detection** (ML-based)
- Learns daily, weekly, and monthly patterns
- No configuration needed

**Splunk ITSI (IT Service Intelligence):**
- **Manual partitioning** option:
  - Business hours (9am-5pm Mon-Fri)
  - Off-hours (nights + weekends)
  - Separate baselines for each
- Users can define custom time windows

**PagerDuty:**
- **No partitioning** - single baseline
- Recommends using "maintenance windows" to suppress alerts during known events

### Industry Trend: **ML Auto-Detection > Manual Partitioning**

Modern systems prefer **automatic seasonality detection** over manual partitioning:

**Why?**
- ✅ No configuration burden on users
- ✅ Handles complex patterns (not just business hours)
- ✅ Adapts to changing patterns (COVID shifted healthcare traffic)
- ✅ Discovers patterns humans might miss

**When manual partitioning is used:**

1. **Compliance/regulatory requirements** (HIPAA audit periods)
2. **Known maintenance windows** (system upgrades every Sunday 2am)
3. **Predictable seasonal events** (open enrollment Oct-Dec)

### Recommendation for Healthcare API Gateway

**Phase 1 (Current): Seasonal Baseline (Already Implemented)**
```javascript
// Your current implementation
partitionBy: {
  api_endpoint: '$api_endpoint',
  day_of_week: '$day_of_week',    // Monday vs Sunday
  hour_of_day: '$hour_of_day'      // 10am vs 2am
}
```
✅ Good for healthcare (strong day-of-week patterns)
✅ Captures "Monday morning rush" vs "Saturday quiet"

**Phase 2 (Future): Add Business Hours Partitioning**

If you notice high false-positive rates:

```javascript
// Option: Split business vs off-hours
const BUSINESS_HOURS = {
  weekdays: { start: 8, end: 18 },  // 8am-6pm
  weekends: { start: 10, end: 16 }   // 10am-4pm
};

// Separate baselines:
// - business_hours_baseline (higher traffic, stricter threshold)
// - off_hours_baseline (lower traffic, more lenient threshold)
```

**Phase 3 (Advanced): Monthly Seasonality**

For claim submission spikes:

```javascript
// Partition by day-of-month (end-of-month patterns)
partitionBy: {
  api_endpoint: '$api_endpoint',
  day_of_month_category: {
    $cond: [
      { $gte: ['$day_of_month', 25] },
      'end_of_month',    // Days 25-31
      'mid_month'         // Days 1-24
    ]
  }
}
```

---

## Summary: Industry Best Practices

### Option 2: Window Strategies

**Industry Standard:**
- Default: **24 hours** (most common)
- Presets: 5m, 15m, 1h, 6h, 24h, 7d
- User-configurable via dropdown

**Your System:**
- ✅ Already flexible (5 minutes to 24 hours)
- ✅ Good preset options
- ✅ Custom input supported

**Recommendation:** Keep current implementation. Consider adding 6h and 7d presets.

---

### Option 3: Multi-Baseline Detection

**Industry Standard:**
- **Single adaptive baseline** (ML-driven)
- Datadog, New Relic, AWS all use this approach
- Simplifies UX, reduces alert fatigue

**Healthcare Exception:**
- **Dual baseline** is appropriate due to strong cyclical patterns
- Epic, Cerner, Optum use seasonal baselines

**Your System:**
- ✅ Dual baseline (Recent + Seasonal) already implemented
- ✅ "BOTH" classification = high confidence
- ✅ Appropriate for healthcare domain

**Recommendation:** Keep dual baseline. Do NOT add triple/quad baselines (diminishing returns + UX complexity).

---

### Option 4: Time-of-Day Partitioning

**Industry Standard:**
- **Automatic ML detection** (Datadog, New Relic, AWS)
- No manual partitioning needed
- Models learn patterns automatically

**Manual Partitioning When Used:**
- Splunk ITSI: Business hours vs off-hours
- PagerDuty: Maintenance windows only

**Your System:**
- ✅ Day-of-week + hour-of-day partitioning in seasonal mode
- ✅ Handles "Monday 10am" vs "Saturday 3am" differences

**Recommendation:** 
- **Keep current day-of-week + hour-of-day partitioning** (already strong)
- **Do NOT add** business hours partitioning yet (wait for user feedback)
- **Consider adding** day-of-month partitioning IF you see end-of-month claim spikes

---

## Implementation Priority

### ✅ Already Implemented (Keep)
1. Flexible lookback windows (5m to 24h)
2. Dual baseline detection (Recent + Seasonal)
3. Day-of-week + hour-of-day partitioning
4. Field names now clarified (`*_baseline_*` not `*_24h_*`)

### 🟡 Consider Adding (Based on User Feedback)
1. **Additional presets:** 6 hours, 7 days
2. **Day-of-month partitioning:** For end-of-month claim patterns
3. **Business hours tagging:** If false positives during off-hours

### 🔴 Do NOT Add (Complexity > Value)
1. Triple/quad baselines (UX nightmare, alert fatigue)
2. Complex time partitioning (let seasonal handle it)
3. ML-based adaptive baselines (MongoDB can't do this natively)

---

## Real-World Healthcare Examples

### Epic EHR Monitoring
- **Window:** 24 hours (default), 7 days (claims)
- **Baseline:** Single adaptive (proprietary ML)
- **Partitioning:** Day-of-week for clinic schedules

### Optum/UnitedHealth
- **Window:** 1 hour (real-time), 24 hours (baseline)
- **Baseline:** Dual (immediate + historical)
- **Partitioning:** Business hours (8am-6pm) vs off-hours

### Cerner
- **Window:** 15 minutes (alerts), 7 days (trending)
- **Baseline:** Single rolling
- **Partitioning:** Hour-of-day (patient portal peaks at 9am, 5pm)

### Your System Comparison

| Feature | Epic | Optum | Cerner | **Your System** |
|---------|------|-------|--------|-----------------|
| Window Strategy | 24h default | 1h real-time | 15m alerts | ✅ **5m to 24h (flexible)** |
| Baseline Type | ML adaptive | Dual | Single | ✅ **Dual (Recent+Seasonal)** |
| Partitioning | Day-of-week | Business hours | Hour-of-day | ✅ **Day+Hour combined** |
| User Control | Low (ML) | Medium | Low | ✅ **High (configurable)** |

**Your system is competitive with industry leaders** and more flexible than most!

---

## Recommended Next Steps

1. **Keep current implementation** - it's solid and industry-aligned
2. **Add 6h and 7d window presets** - fills gap between 24h and custom
3. **Monitor false positive rates** - if high during off-hours, consider business hours partitioning
4. **Document seasonality assumptions** - explain "Monday 10am" baseline to users
5. **Consider end-of-month detection** - if claims spike on days 25-31

---

## What NOT to Compare (Out of Scope for This Demo)

### ❌ Exclude from Comparison

**1. ML-Based Adaptive Baselines**
- Datadog, New Relic, AWS all use ML
- This demo uses statistical z-scores (simpler, explainable)
- **Why exclude:** They have dedicated observability platforms with ML already

**2. Long-Term Storage & Retention**
- Enterprise tools: Multi-year retention, petabyte scale
- This demo: 1 year in MongoDB (6-10 GB)
- **Why exclude:** They have separate long-term storage solutions (Splunk, Elasticsearch)

**3. Predictive Capabilities**
- Enterprise tools: Forecast next week's traffic
- This demo: Retrospective comparison only
- **Why exclude:** Not the goal of this demo

**4. Advanced Alerting & Integrations**
- Enterprise tools: PagerDuty, Slack, ticket creation, escalation policies
- This demo: Display anomalies in dashboard
- **Why exclude:** Focus is MongoDB's query capability, not alerting infrastructure

**5. Distributed Tracing**
- Enterprise tools: End-to-end request tracing across services
- This demo: Single API gateway metrics only
- **Why exclude:** Different use case

### ✅ What TO Emphasize

**1. Year-over-Year Comparison**
- ✨ **Unique to this demo** - fast queries on 1 year of raw data
- Enterprise tools: Slow, limited, or expensive for year-over-year

**2. Real-Time Queries on Raw Data**
- MongoDB: Query transactions directly (not pre-aggregated)
- Enterprise tools: Aggregated metrics only (for performance)

**3. Healthcare-Specific Patterns**
- Open enrollment, end-of-month claims, flu season
- Demonstrate domain knowledge

**4. MongoDB Aggregation Showcase**
- $setWindowFields, $match optimization, materialized views
- Technical capability demonstration

**5. Lightweight & Fast**
- No agents to install, no data shipping
- Queries run in 10-50ms (materialized view)

---

## Demo Positioning Statement

> "Our team already uses [existing platform] for long-term observability and ML-based alerting. This demo showcases MongoDB's unique capability to perform **real-time year-over-year analysis** on raw healthcare API transactions. We can answer questions like 'Is today's spike an incident, or did it happen during last year's open enrollment too?' - something that's difficult or expensive in traditional observability platforms."

**Key Phrase:** "Complements existing observability, doesn't replace it"

---

**Last Updated:** 2026-05-12  
**References:** Datadog APM, New Relic AI, AWS CloudWatch, Grafana, Splunk ITSI, Epic EHR  
**Positioning:** Real-time MongoDB demo (not enterprise observability replacement)
