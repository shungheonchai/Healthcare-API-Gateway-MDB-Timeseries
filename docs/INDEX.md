# Documentation Index

This file provides a complete navigation map for AI agents and developers to understand the project structure.

## 🚀 Quick Start

**New to the project?** Start here:
1. [Main README](../README.md) - Project overview, quick start, and features
2. [Setup Guide](setup/CROSS_PLATFORM_GUIDE.md) - Cross-platform setup instructions
3. [Architecture](architecture/ARCHITECTURE.md) - System design and data flow

## 📁 Documentation Structure

### Essential Files (Root)
- [README.md](../README.md) - Main project documentation
- [CONTRIBUTING.md](../CONTRIBUTING.md) - Contribution guidelines
- [LICENSE](../LICENSE) - MIT License

### Setup & Platform Guides (`docs/setup/`)
- [CROSS_PLATFORM_GUIDE.md](setup/CROSS_PLATFORM_GUIDE.md) - Complete cross-platform reference (Windows/Mac/Linux)
- [WINDOWS_READY.md](setup/WINDOWS_READY.md) - Windows compatibility summary and changes

**Subdirectory Guides:**
- [backend/README.md](../backend/README.md) - Backend service documentation
- [system-monitor/README.md](../system-monitor/README.md) - Frontend dashboard documentation
- [Tracking/README.md](../Tracking/README.md) - Python scripts quick reference
- [Tracking/SETUP.md](../Tracking/SETUP.md) - Detailed Python environment setup

### Architecture & Design (`docs/architecture/`)
- [ARCHITECTURE.md](architecture/ARCHITECTURE.md) - System architecture, data flow, collections, and MongoDB aggregation pipelines
- [COLLECTION_ARCHITECTURE.md](architecture/COLLECTION_ARCHITECTURE.md) - **⭐ Critical: Transaction vs Tracking collections explained**

### API Documentation
- [backend/API_REFERENCE.md](../backend/API_REFERENCE.md) - Complete API endpoint documentation

### Feature Documentation (`docs/features/`)
- [EXPANDABLE_ROWS_FEATURE.md](features/EXPANDABLE_ROWS_FEATURE.md) - Anomaly timeline feature
- [SEASONAL_ANOMALY_DETECTION.md](features/SEASONAL_ANOMALY_DETECTION.md) - Dual-baseline detection
- [PIPELINE_CORRECTIONS.md](features/PIPELINE_CORRECTIONS.md) - MongoDB pipeline optimizations
- [DEMO_FEATURES.md](features/DEMO_FEATURES.md) - Dashboard features overview
- [DEMO_GUIDE.md](features/DEMO_GUIDE.md) - How to demo the system
- [READY_TO_DEMO.md](features/READY_TO_DEMO.md) - Demo readiness checklist

### Advanced Topics
- [API_GATEWAY_ANOMALY_BEST_PRACTICES.md](API_GATEWAY_ANOMALY_BEST_PRACTICES.md) - Industry best practices
- [DAY_OF_WEEK_HOUR_PARTITIONING_EXPLAINED.md](DAY_OF_WEEK_HOUR_PARTITIONING_EXPLAINED.md) - Seasonal partitioning explained
- [REAL_TIME_DEMO_POSITIONING.md](REAL_TIME_DEMO_POSITIONING.md) - Real-time demo strategies
- [YEAR_OVER_YEAR_IMPLEMENTATION.md](YEAR_OVER_YEAR_IMPLEMENTATION.md) - Year-over-year comparison implementation

### GitHub Release Documentation (`docs/github/`)
- [READY_FOR_GITHUB.md](github/READY_FOR_GITHUB.md) - Complete GitHub release guide and checklist
- [GITHUB_RELEASE_CHECKLIST.md](github/GITHUB_RELEASE_CHECKLIST.md) - Pre-push verification steps
- [SECURITY_CLEANUP_COMPLETE.md](github/SECURITY_CLEANUP_COMPLETE.md) - Security cleanup documentation
- [REPO_CLEANUP_SUMMARY.md](github/REPO_CLEANUP_SUMMARY.md) - Repository cleanup summary

### Cleanup & Maintenance
- [Tracking/CLEANUP_SUMMARY.md](../Tracking/CLEANUP_SUMMARY.md) - Python scripts cleanup notes

## 🎯 Quick Navigation by Topic

### I want to...

**...get started quickly**
→ [README.md](../README.md) → Quick Start section

**...set up on Windows**
→ [CROSS_PLATFORM_GUIDE.md](setup/CROSS_PLATFORM_GUIDE.md) → Windows section

**...understand the system architecture**
→ [ARCHITECTURE.md](architecture/ARCHITECTURE.md)

**...learn about anomaly detection**
→ [README.md](../README.md) → Key Features → Detection Algorithm
→ [SEASONAL_ANOMALY_DETECTION.md](features/SEASONAL_ANOMALY_DETECTION.md)

**...use the API**
→ [backend/API_REFERENCE.md](../backend/API_REFERENCE.md)

**...demo the system**
→ [DEMO_GUIDE.md](features/DEMO_GUIDE.md)

**...prepare for GitHub release**
→ [READY_FOR_GITHUB.md](github/READY_FOR_GITHUB.md)

**...contribute to the project**
→ [CONTRIBUTING.md](../CONTRIBUTING.md)

**...understand MongoDB views**
→ [ARCHITECTURE.md](architecture/ARCHITECTURE.md) → Collections section

**...troubleshoot issues**
→ [README.md](../README.md) → Troubleshooting section
→ [CROSS_PLATFORM_GUIDE.md](setup/CROSS_PLATFORM_GUIDE.md) → Troubleshooting section

## 🤖 For AI Agents

This project is a **Healthcare API Gateway Monitoring System** with **real-time anomaly detection**.

**Tech Stack:**
- Backend: Node.js + TypeScript + Express
- Frontend: React + TypeScript
- Database: MongoDB Atlas (aggregation pipelines, materialized views)
- Data Pipeline: Python + PyMongo

**Key Concepts:**
1. **Two-collection architecture**: Transaction (full logs) vs Tracking (simplified)
2. **Dual-baseline anomaly detection**: Recent (24h) + Seasonal (day-of-week/hour)
3. **Z-score analysis**: Statistical threshold-based detection
4. **Materialized views**: Pre-computed metrics for 10-50ms queries
5. **Hourly granularity**: Time-series data aggregated into 1-hour buckets
6. **Healthcare patterns**: Open enrollment spikes, end-of-month claims, cyclical patterns

**Primary Collections:**
- `Transaction` - Full API gateway logs (15-25 fields) - **Not implemented in demo**
- `Tracking` - Simplified skeleton logs (4-5 fields) - Cost-optimized historical data
- `tracking_hourly_metrics` - Aggregated hourly stats
- `tracking_anomaly_baseline_mat` - Materialized view (Recent Only mode)
- `tracking_anomaly_seasonal` - Virtual/Collection view (Seasonal mode)

**⚠️ Important**: `Tracking` is NOT raw data—it's already a simplified extraction from what would be the `Transaction` collection in production. See [COLLECTION_ARCHITECTURE.md](architecture/COLLECTION_ARCHITECTURE.md).

**Project Structure:**
```
PBM-RxLink-Shawn/
├── backend/          # Node.js API (port 5000)
├── system-monitor/   # React dashboard (port 3000)
├── Tracking/         # Python data pipeline
├── docs/             # This documentation
└── archive/          # Archived files (session notes, old scripts)
```

**To understand the codebase:**
1. Start with [README.md](../README.md) for overview
2. Read [ARCHITECTURE.md](architecture/ARCHITECTURE.md) for data flow
3. Check [backend/API_REFERENCE.md](../backend/API_REFERENCE.md) for endpoints
4. Review feature docs in `docs/features/` for specific capabilities

**Common AI agent tasks:**
- Code review: Focus on `backend/src/controllers/anomalyDetection.ts` and `system-monitor/src/AnomalyDashboard.tsx`
- Bug fixes: Check field naming consistency (`*_baseline` suffix for metrics)
- Feature additions: Understand materialized view refresh requirements
- Documentation: Update relevant markdown files and this INDEX.md

---

**Last Updated**: 2026-05-13
**Version**: 1.0.0
