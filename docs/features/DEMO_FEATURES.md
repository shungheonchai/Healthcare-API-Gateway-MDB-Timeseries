# Healthcare Gateway Monitoring - Demo Features Guide

## 🎯 Complete Feature List

This demo showcases MongoDB's time series and window function capabilities for healthcare API monitoring.

---

## 1. Detection Mode Toggle 🔄

**Location:** Top controls bar

**Options:**
- **🔄 Seasonal (Dual Baseline)** - Default, recommended
- **⏱️ Recent Only (24h)** - Simple baseline

**What it does:**
- Switches between two MongoDB views
- Seasonal: Queries `tracking_anomaly_seasonal` (compares to 24h + seasonal baselines)
- Recent: Queries `tracking_anomaly_baseline` (compares to 24h only)

**Demo talking point:**
> "Toggle between detection modes to see the difference. Seasonal mode prevents false alarms during expected traffic patterns like Monday mornings or open enrollment seasons."

---

## 2. Dual Z-Score Display (Seasonal Mode) 📊

**Location:** Table columns "Latency" and "Error Rate"

**Format:** `Recent / Seasonal`
- Example: `4.5 / 0.8`
  - Recent z-score: 4.5 (anomalous vs past 24h)
  - Seasonal z-score: 0.8 (normal for this day/hour)

**Color coding:**
- Red text = anomalous (z ≥ 3)
- Black text = normal

**Demo talking point:**
> "This endpoint shows high latency vs yesterday (4.5 sigma), but it's actually normal for Monday mornings (0.8 sigma). Without seasonal context, this would be a false alarm."

---

## 3. Anomaly Type Badges 🏷️

**Location:** "Anomaly Type" column (seasonal mode only)

**Badge Types:**

### 🔴 High Confidence (BOTH)
- Anomalous in **both** recent AND seasonal baselines
- Background: Red (#dc3545)
- **Action:** Investigate immediately
- **Example:** System degradation, infrastructure issue, unexpected bug

### 🟠 Seasonal Pattern (SEASONAL_ONLY)
- Anomalous vs historical patterns for this day/hour
- Background: Orange (#fd7e14)
- **Action:** Investigate during business hours
- **Example:** Unusual traffic for Monday 10am compared to previous Monday 10ams

### 🟡 Recent Spike (RECENT_ONLY)
- Anomalous vs past 24 hours only
- Background: Yellow (#ffc107)
- **Action:** Monitor, may be expected pattern change
- **Example:** Monday morning surge (high vs Sunday, normal for Mondays)

**Hover tooltip:** Shows detailed explanation of each type

**Demo talking point:**
> "Red badges are high confidence issues - anomalous in both contexts. Orange and yellow badges help us understand *why* something is flagged."

---

## 4. Anomaly Count Breakdown 📈

**Location:** Below each anomaly type badge

**Format:** `B:12 S:1 R:2`
- **B:** Count of "BOTH" anomalies (high confidence)
- **S:** Count of "SEASONAL_ONLY" anomalies
- **R:** Count of "RECENT_ONLY" anomalies

**Color coding:**
- B: Pink background
- S: Yellow background
- R: Blue background

**Demo talking point:**
> "This endpoint had 15 total anomalies: 12 were high confidence (both baselines), 1 was unusual seasonally, 2 were recent spikes. The high B count means this is a real issue, not just cyclical."

---

## 5. High Confidence Filter Checkbox ✅

**Location:** Controls bar (only visible in seasonal mode)

**Label:** "High Confidence Only"

**What it does:**
- When checked: Shows only endpoints with `primaryAnomalyType === 'BOTH'`
- When unchecked: Shows all anomalies

**Stats update:** Summary cards reflect filtered results

**Use case:**
- During on-call rotation: Check this to see only high-priority issues
- During analysis: Uncheck to see full picture including patterns

**Demo talking point:**
> "Toggle this checkbox to focus on high-confidence anomalies only. Perfect for on-call dashboards where you only want alerts that matter."

---

## 6. Dynamic Stats Summary Cards 📊

**Seasonal Mode Stats:**
- **Total Anomalies** (or "High Confidence" if filtered)
- **Both Baselines** (red label) - Count of BOTH type
- **Seasonal Only** (orange label) - Count of SEASONAL_ONLY type
- **Recent Only** (yellow label) - Count of RECENT_ONLY type

**Recent Mode Stats:**
- **Anomalous Endpoints**
- **Critical** (severity-based)
- **High** (severity-based)
- **Medium** (severity-based)

**Demo talking point:**
> "Stats adapt based on detection mode. In seasonal mode, we show anomaly type distribution. In recent mode, we show traditional severity levels."

---

## 7. Side-by-Side Z-Score Comparison (Seasonal) 🔍

**Table Layout:**
```
| Latency (Recent / Seasonal) | Error Rate (Recent / Seasonal) |
|-----------------------------|--------------------------------|
| 4.5 / 0.8                   | 1.2 / 0.3                      |
```

**Interpretation guide:**
- **Both high (4.5 / 5.2):** Real issue, investigate now
- **Recent high, seasonal low (4.5 / 0.8):** Expected pattern (e.g., Monday morning)
- **Recent low, seasonal high (0.5 / 4.8):** Unusual quietness for this time
- **Both low (0.5 / 0.3):** Normal operation

**Demo talking point:**
> "Compare left and right numbers. When both are high, it's a real issue. When only the left is high, it might be an expected cyclical change."

---

## 8. MongoDB Time Series Showcase Features

### Feature 1: $dateTrunc for Hour Bucketing
```javascript
{
  $group: {
    _id: {
      hour: { $dateTrunc: { date: '$timestamp', unit: 'hour' } }
    }
  }
}
```
**Demo point:** "Properly buckets all events within the same hour, not by exact timestamp"

### Feature 2: Dual $setWindowFields Stages
```javascript
// Stage 1: Recent baseline (time-based window)
window: { range: [-24, -1], unit: 'hour' }

// Stage 2: Seasonal baseline (document-based window, partitioned)
partitionBy: { api_endpoint, day_of_week, hour_of_day }
window: { documents: [-8, -1] }
```
**Demo point:** "Two separate rolling window calculations - time-based for recent, document-based for seasonal"

### Feature 3: Complex Partitioning
```javascript
partitionBy: {
  api_endpoint: '$api_endpoint',
  day_of_week: '$day_of_week',
  hour_of_day: '$hour_of_day'
}
```
**Demo point:** "Compare Monday 10am only to previous Monday 10ams, not to all 10ams"

### Feature 4: Time Series Collection Optimization
- **Granularity:** `hours` (optimized storage)
- **Retention:** 400 days
- **Bucketing:** Automatic compression

**Demo point:** "MongoDB time series collections automatically optimize storage with bucketing"

---

## 9. Interactive Pipeline Viewer 🔧

**Button:** "Show Aggregation Pipeline"

**Modal displays:**
1. **Formula:** z-score = (current_value - μ) / σ
2. **Thresholds:** Configurable z-score and lookback window
3. **Step-by-step explanation:** 5 pipeline stages with descriptions
4. **Full JSON:** Copy-pasteable MongoDB pipeline

**Features:**
- Close with X button
- Click outside to dismiss
- Left-aligned JSON for readability
- Syntax highlighting

**Demo talking point:**
> "Complete transparency - click this button to see the exact MongoDB aggregation pipeline. No black box algorithms."

---

## 10. Real-Time Updates with Silent Refresh ⟳

**Features:**
- Configurable auto-refresh (10s, 30s, 1min, 5min, or off)
- Silent background updates (no blank "Loading" screen)
- Spinning indicator during refresh
- "Last updated" timestamp
- Smooth fade-in animations

**Demo talking point:**
> "Dashboard updates silently in the background. No jarring page refreshes - just smooth data updates."

---

## Demo Scenarios

### Scenario 1: Detecting True Anomalies
1. Toggle to **Seasonal** mode
2. Check **High Confidence Only**
3. Look for red "High Confidence" badges
4. See both z-scores are high (e.g., 4.5 / 5.2)
5. **Interpretation:** "Real issue affecting this endpoint"

### Scenario 2: Filtering False Positives
1. Toggle to **Recent Only** mode
2. See many anomalies (Monday morning shows as anomalous vs Sunday)
3. Toggle to **Seasonal** mode
4. See fewer anomalies (Monday morning is normal for Mondays)
5. **Interpretation:** "Seasonal baseline prevents false alarms"

### Scenario 3: Pattern Analysis
1. Uncheck **High Confidence Only**
2. Look at "SEASONAL_ONLY" anomalies (orange badges)
3. See low recent z-score but high seasonal z-score
4. **Interpretation:** "This hour is unusually quiet compared to typical pattern"

### Scenario 4: Drill-Down Investigation
1. Find endpoint with high "Both Baselines" count (B:12)
2. Click "Show Pipeline" to understand calculation
3. See dual z-scores in table
4. Use timestamp to correlate with deployment/incident
5. **Interpretation:** "Issue started at specific time, affected 12 hours"

---

## Client Presentation Tips

### Opening Statement
> "This dashboard demonstrates MongoDB's advanced time series capabilities for healthcare API monitoring. We're using window functions, time-based partitioning, and dual baseline analysis to provide context-aware anomaly detection."

### Key Differentiators to Highlight
1. **Dual Baseline Approach** - Novel, reduces false positives
2. **MongoDB Native Features** - All in database, no external processing
3. **Healthcare-Specific** - Accounts for open enrollment, day-of-week patterns
4. **Complete Transparency** - View the pipeline button
5. **Flexible Configuration** - Toggle modes, adjust thresholds, filter results

### Technical Depth Points
- **$setWindowFields** for rolling statistics
- **$dateTrunc** for proper time bucketing
- **Partitioned windows** for seasonal comparison
- **Time series collections** for optimized storage
- **Materialized views** for pre-aggregation

### Business Value Points
- Reduce alert fatigue (fewer false positives)
- Faster incident detection (high confidence flag)
- Context-aware monitoring (seasonal patterns)
- Actionable insights (anomaly type classification)
- Cost optimization (400-day retention, small storage footprint)

---

## Feature Removal Guide (Post-Demo)

If client wants simplified version:

### Keep (Core Features)
- Detection mode toggle
- Dual z-score display
- Anomaly type badges
- Show pipeline button

### Optional to Remove
- High confidence filter checkbox (if too complex)
- Anomaly count breakdown badges (if UI too busy)
- Stats summary in seasonal mode (if not needed)

### Easy to Disable
All features are toggleable via:
- Frontend: Comment out JSX sections
- Backend: Keep both endpoints, client chooses which to call
- Views: Both views exist, no need to drop either

---

## MongoDB Capabilities Demonstrated

✅ Time Series Collections  
✅ $dateTrunc (bucketing)  
✅ $setWindowFields (rolling windows)  
✅ Partitioned windows  
✅ Document-based windows  
✅ Time-based windows  
✅ Multiple aggregation stages  
✅ Materialized views  
✅ Complex partitioning  
✅ Z-score statistical analysis  

**Total:** 10+ advanced MongoDB features in a single dashboard

---

**Demo Duration:** 15-20 minutes for full walkthrough  
**Technical Depth:** Adjustable from high-level to deep-dive  
**Wow Factor:** High (dual baselines, real-time updates, complete transparency)
