# Expandable Row Details Feature

## Overview

Each anomaly row in the seasonal table is now **clickable** and expands to show detailed explanations, making the dashboard both informative and educational.

---

## Features

### 1. Click to Expand ▶️

**Visual Cues:**
- 💡 Blue hint bar: "Click any row to see detailed explanation"
- ▶ Arrow icon in first column (changes to ▼ when expanded)
- Row highlights on hover (light blue background)
- Expanded row has darker blue background

**Interaction:**
- Click any row to expand it
- Click again to collapse
- Only one row expanded at a time (clicking another auto-closes the previous)

---

## Expanded Panel Sections

### Section 1: What This Means 🎯

**Purpose:** Plain-English explanation of the anomaly type

**Example for BOTH:**
> "This endpoint is anomalous in BOTH recent (24h) and seasonal (historical day/hour) baselines. HIGH CONFIDENCE issue - investigate immediately. This is not a false positive from cyclical patterns."

**Example for SEASONAL_ONLY:**
> "This endpoint is unusual compared to previous occurrences of this day-of-week and hour. For example, this Monday 10am has abnormal metrics vs previous Monday 10ams. Investigate patterns and historical context."

**Example for RECENT_ONLY:**
> "This endpoint shows a spike vs the past 24 hours, but is normal for this day/hour historically. Example: Monday morning surge looks high vs Sunday, but is typical for Mondays. May be expected cyclical change."

**Why it matters:** Non-technical stakeholders can understand what the anomaly means without knowing z-scores.

---

### Section 2: Anomaly Breakdown 📊

**Purpose:** Explain the B, S, R counts in detail

**Layout:** Three side-by-side cards:

#### Card 1: Both Baselines (B)
- Badge: Pink background, shows count
- **Label:** "Both Baselines"
- **Explanation:** "Anomalous in BOTH recent (24h) AND seasonal (historical) context. These are HIGH CONFIDENCE anomalies."

#### Card 2: Seasonal Only (S)
- Badge: Yellow background, shows count
- **Label:** "Seasonal Only"
- **Explanation:** "Unusual compared to previous occurrences of this day-of-week and hour, but within recent 24h norm."

#### Card 3: Recent Only (R)
- Badge: Blue background, shows count
- **Label:** "Recent Only"
- **Explanation:** "Spike vs past 24 hours, but normal for this day/hour historically. May be expected cyclical pattern."

**Total Count Display:**
```
Total Anomalies: 15 (12 + 1 + 2)
```

**Why it matters:** 
- Shows how the 15 anomalies break down by type
- High B count = high confidence issue
- High R count with low B = likely cyclical pattern

---

### Section 3: Z-Score Interpretation 🔍

**Purpose:** Explain what the z-score numbers mean

**Layout:** Two columns (Latency and Error Rate)

**Example Display:**
```
Latency Z-Scores:
  Recent: 4.5σ = 4.5 standard deviations above the 24-hour average
  Seasonal: 0.8σ = 0.8 standard deviations above typical for this day/hour

Error Rate Z-Scores:
  Recent: 1.2σ
  Seasonal: 0.3σ
```

**Color Coding:**
- Red text if z-score ≥ threshold (anomalous)
- Black text if normal

**Why it matters:**
- Translates "4.5σ" into plain English
- Shows direction (above/below average)
- Helps understand severity

---

### Section 4: MongoDB Pipeline (Relevant Portion) ⚙️

**Purpose:** Show the actual MongoDB code used for this anomaly type

**Content:** Displays the relevant $setWindowFields stage

#### For BOTH or RECENT_ONLY (shows recent pipeline):
```javascript
// Recent baseline (24-hour window, excludes current hour)
{
  $setWindowFields: {
    partitionBy: '$api_endpoint',
    sortBy: { timestamp: 1 },
    output: {
      latency_24h_avg: {
        $avg: '$avg_latency',
        window: { range: [-24, -1], unit: 'hour' }
      },
      latency_24h_stddev: {
        $stdDevPop: '$avg_latency',
        window: { range: [-24, -1], unit: 'hour' }
      }
    }
  }
}

// Calculate z-score
z_recent = (current_latency - latency_24h_avg) / latency_24h_stddev
```

#### For SEASONAL_ONLY (shows seasonal pipeline):
```javascript
// Seasonal baseline (same day-of-week, same hour, past 8 weeks)
{
  $setWindowFields: {
    partitionBy: {
      api_endpoint: '$api_endpoint',
      day_of_week: '$day_of_week',  // Monday, Tuesday, etc.
      hour_of_day: '$hour_of_day'    // 10am, 11am, etc.
    },
    sortBy: { timestamp: 1 },
    output: {
      latency_seasonal_avg: {
        $avg: '$avg_latency',
        window: { documents: [-8, -1] }  // Past 8 occurrences
      },
      latency_seasonal_stddev: {
        $stdDevPop: '$avg_latency',
        window: { documents: [-8, -1] }
      }
    }
  }
}

// Calculate z-score
z_seasonal = (current_latency - latency_seasonal_avg) / latency_seasonal_stddev
```

**Note at bottom:**
> 💡 This shows the MongoDB $setWindowFields stage used to calculate the [recent/seasonal] baseline for this anomaly type. Click "Show Aggregation Pipeline" button above to see the complete pipeline.

**Why it matters:**
- Complete transparency - show the actual code
- Educational for developers
- Demonstrates MongoDB capabilities
- Links to full pipeline button for complete view

---

## Design Principles

### 1. Progressive Disclosure
- Summary view (collapsed): Quick scan of all anomalies
- Detail view (expanded): Deep dive into one anomaly
- Only show complexity when user asks for it

### 2. Multi-Audience Support
- **Executives:** "What This Means" section (plain English)
- **Analysts:** "Anomaly Breakdown" and "Z-Score Interpretation"
- **Developers:** "MongoDB Pipeline" section

### 3. Educational Value
- Teach users what the numbers mean
- Show the "why" behind the classification
- Demonstrate MongoDB's capabilities

### 4. Visual Hierarchy
- Icons and emojis for section headers
- Color-coded badges for quick scanning
- Code blocks for technical details
- Highlighted key information

---

## Demo Talking Points

### Opening (collapsed view):
> "Notice the hint at the top - every row is clickable. Let me show you what happens when we expand one."

### After expanding:
> "This panel explains everything about this anomaly:"

**Section 1:**
> "First, plain-English explanation - this is a high confidence issue, not a false positive from cyclical patterns."

**Section 2:**
> "Here's what those B, S, R counts mean. This endpoint had 15 total anomalies: 12 were high confidence (both baselines), 1 was unusual seasonally, 2 were recent spikes. The high B count tells us this is a real issue."

**Section 3:**
> "The z-scores are translated - 4.5 sigma means 4.5 standard deviations above the 24-hour average. That's very unusual."

**Section 4:**
> "And here's the actual MongoDB code that calculated this. Complete transparency - you can see exactly how we're detecting this anomaly. The window function compares to the past 24 hours, excluding the current hour."

### Closing:
> "Every row has this detail panel tailored to its anomaly type. Click through a few to see the differences."

---

## Technical Implementation

### State Management
```typescript
const [expandedRow, setExpandedRow] = useState<number | null>(null);
```

### Toggle Logic
```typescript
const toggleRowExpansion = (index: number) => {
  setExpandedRow(expandedRow === index ? null : index);
};
```

### Conditional Rendering
```tsx
{expandedRow === idx && (
  <tr className="expanded-detail-row">
    <td colSpan={10}>
      <div className="detail-panel">
        {/* Four sections */}
      </div>
    </td>
  </tr>
)}
```

### Dynamic Content
- `getAnomalyTypeExplanation()` - Returns text based on type
- `getRelevantPipelineStage()` - Returns pipeline code based on type

---

## CSS Features

### Animations
- Slide-down animation on expand (0.3s)
- Fade-in for smooth appearance
- Hover effects on rows

### Responsive Design
- Grid layouts adapt to screen size
- Code blocks scroll horizontally on mobile
- Cards stack on narrow screens

### Color Scheme
- Blue theme (matches dashboard)
- White cards on gray background
- Syntax highlighting for code
- Yellow note boxes for important info

---

## User Benefits

### For Analysts
- Understand what numbers mean without documentation
- See breakdown of anomaly types
- Make informed decisions

### For Developers
- See actual MongoDB code
- Understand window functions
- Learn from implementation

### For Executives
- Plain-English explanations
- No technical jargon required
- Quick assessment of severity

### For Demos
- Educational value (teach MongoDB)
- Transparency (show the code)
- Engagement (interactive, not static)

---

## Future Enhancements (Optional)

### 1. Historical Comparison Graph
Show mini chart of recent vs seasonal baseline over time

### 2. Related Anomalies
Link to other endpoints with similar patterns

### 3. Suggested Actions
Based on anomaly type:
- BOTH: "Investigate immediately, check logs"
- SEASONAL_ONLY: "Review historical patterns, check for calendar events"
- RECENT_ONLY: "Monitor, may resolve naturally"

### 4. Export Details
Button to export expanded view as PDF or JSON

### 5. Copy Pipeline
One-click to copy MongoDB pipeline to clipboard

---

## Summary

The expandable rows feature transforms the dashboard from a monitoring tool into an **educational platform**. Users don't just see that something is wrong - they understand **why** it's flagged, **what** the numbers mean, and **how** the detection works.

**Key Innovation:** Multi-audience support - executives get plain English, developers get MongoDB code, all in the same UI.

**Demo Impact:** High - shows transparency, education, and MongoDB's advanced capabilities in a user-friendly way.
