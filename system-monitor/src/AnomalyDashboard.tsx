import React, { useState, useEffect } from 'react';
import './AnomalyDashboard.css';

interface AnomalyData {
  api_endpoint: string;
  latestTimestamp: string;
  avgLatencyZScore: number;
  maxLatencyZScore: number;
  avgErrorRateZScore: number;
  maxErrorRateZScore: number;
  anomalyCount: number;
  latestAvgLatency: number;
  latestErrorRate: number;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'NORMAL';
}

interface SeasonalAnomalyData {
  api_endpoint: string;
  latestTimestamp: string;
  avgLatencyZScoreRecent: number;
  maxLatencyZScoreRecent: number;
  avgLatencyZScoreSeasonal: number;
  maxLatencyZScoreSeasonal: number;
  avgErrorRateZScoreRecent: number;
  maxErrorRateZScoreRecent: number;
  avgErrorRateZScoreSeasonal: number;
  maxErrorRateZScoreSeasonal: number;
  anomalyCount: number;
  bothCount: number;
  recentOnlyCount: number;
  seasonalOnlyCount: number;
  primaryAnomalyType: 'BOTH' | 'RECENT_ONLY' | 'SEASONAL_ONLY' | 'NORMAL';
  latestAvgLatency: number;
  latestErrorRate: number;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'NORMAL';
}

interface AnomalyPoint {
  timestamp: string;
  latency_zscore_baseline?: number;
  error_rate_zscore_baseline?: number;
  request_count_zscore_baseline?: number;
  avg_latency: number;
  error_rate: number;
  anomaly_type?: string;
}

interface PipelineStep {
  stage: string;
  description: string;
}

interface PipelineData {
  pipeline: any[];
  explanation: {
    description: string;
    steps: PipelineStep[];
    formula: string;
    thresholds: {
      zScoreThreshold: number;
      lookbackHours: number;
      severity: {
        CRITICAL: string;
        HIGH: string;
        MEDIUM: string;
      };
    };
  };
}

const AnomalyDashboard: React.FC = () => {
  const [anomalies, setAnomalies] = useState<AnomalyData[]>([]);
  const [seasonalAnomalies, setSeasonalAnomalies] = useState<SeasonalAnomalyData[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPipeline, setShowPipeline] = useState(false);
  const [pipelineData, setPipelineData] = useState<PipelineData | null>(null);
  const [lookbackHours, setLookbackHours] = useState(1);
  const [lookbackMode, setLookbackMode] = useState<'preset' | 'custom'>('preset'); // preset or custom
  const [customLookbackValue, setCustomLookbackValue] = useState(1);
  const [customLookbackUnit, setCustomLookbackUnit] = useState<'minutes' | 'hours'>('hours');
  const [zScoreThreshold, setZScoreThreshold] = useState(3);
  const [refreshInterval, setRefreshInterval] = useState(30); // seconds
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [useSeasonalBaseline, setUseSeasonalBaseline] = useState(true); // NEW: Toggle seasonal
  const [filterHighConfidence, setFilterHighConfidence] = useState(false); // NEW: Filter by BOTH
  const [expandedRow, setExpandedRow] = useState<number | null>(null); // NEW: Track expanded row
  const [anomalyPoints, setAnomalyPoints] = useState<{ [endpoint: string]: AnomalyPoint[] }>({}); // NEW: Individual anomaly points

  // Infinite scroll state
  const [displayLimit, setDisplayLimit] = useState(15); // How many to show
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  const API_BASE = 'http://localhost:5000/api/anomaly-detection';

  // Calculate effective lookback hours based on mode
  const getEffectiveLookbackHours = (): number => {
    if (lookbackMode === 'custom') {
      if (customLookbackUnit === 'minutes') {
        return customLookbackValue / 60; // Convert minutes to hours
      } else {
        return customLookbackValue;
      }
    }
    return lookbackHours;
  };

  // Format lookback for display
  const formatLookback = (): string => {
    const effectiveHours = getEffectiveLookbackHours();
    if (effectiveHours < 1) {
      const minutes = Math.round(effectiveHours * 60);
      return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
    }
    return `${effectiveHours} hour${effectiveHours !== 1 ? 's' : ''}`;
  };

  const fetchAnomalies = async (isAutoRefresh = false) => {
    try {
      // Only show loading spinner on initial load, not on auto-refresh
      if (!isAutoRefresh) {
        setLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setError(null);

      // Choose endpoint based on seasonal toggle
      const endpoint = useSeasonalBaseline ? 'dashboard-seasonal' : 'dashboard';
      const effectiveLookback = getEffectiveLookbackHours();
      const response = await fetch(
        `${API_BASE}/${endpoint}?lookbackHours=${effectiveLookback}&zScoreThreshold=${zScoreThreshold}`
      );
      const result = await response.json();

      if (result.success) {
        if (useSeasonalBaseline) {
          setSeasonalAnomalies(result.data);
        } else {
          setAnomalies(result.data);
        }
        setLastUpdated(new Date());
      } else {
        setError(result.message || 'Failed to fetch anomalies');
      }
    } catch (err) {
      setError('Error connecting to backend: ' + (err as Error).message);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  const fetchPipeline = async () => {
    try {
      const effectiveLookback = getEffectiveLookbackHours();
      const response = await fetch(
        `${API_BASE}/pipeline?lookbackHours=${effectiveLookback}&zScoreThreshold=${zScoreThreshold}`
      );
      const result = await response.json();

      if (result.success) {
        setPipelineData(result.data);
      }
    } catch (err) {
      console.error('Error fetching pipeline:', err);
    }
  };

  useEffect(() => {
    fetchAnomalies();
    setDisplayLimit(15); // Reset display limit when filters change
    const interval = setInterval(() => fetchAnomalies(true), refreshInterval * 1000);
    return () => clearInterval(interval);
  }, [lookbackHours, zScoreThreshold, refreshInterval, useSeasonalBaseline, filterHighConfidence]);

  // Infinite scroll handler
  const handleScroll = () => {
    const scrollPosition = window.innerHeight + window.scrollY;
    const threshold = document.documentElement.scrollHeight - 200; // 200px before bottom

    if (scrollPosition >= threshold && !isLoadingMore && hasMore) {
      loadMore();
    }
  };

  const loadMore = () => {
    setIsLoadingMore(true);

    // Simulate loading delay (smooth UX)
    setTimeout(() => {
      setDisplayLimit((prev) => prev + 15);
      setIsLoadingMore(false);
    }, 300);
  };

  useEffect(() => {
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isLoadingMore, hasMore]);

  const getSeverityColor = (severity: string): string => {
    switch (severity) {
      case 'CRITICAL':
        return '#dc3545';
      case 'HIGH':
        return '#fd7e14';
      case 'MEDIUM':
        return '#ffc107';
      default:
        return '#28a745';
    }
  };

  const getAnomalyTypeColor = (type: string): string => {
    switch (type) {
      case 'BOTH':
        return '#dc3545'; // Red - high confidence
      case 'SEASONAL_ONLY':
        return '#fd7e14'; // Orange - seasonal pattern deviation
      case 'RECENT_ONLY':
        return '#ffc107'; // Yellow - short-term spike
      default:
        return '#6c757d'; // Gray - normal
    }
  };

  const getAnomalyTypeLabel = (type: string): string => {
    switch (type) {
      case 'BOTH':
        return 'High Confidence';
      case 'SEASONAL_ONLY':
        return 'Seasonal Pattern';
      case 'RECENT_ONLY':
        return 'Recent Spike';
      default:
        return 'Normal';
    }
  };

  // Filter seasonal anomalies by high confidence if checkbox is checked
  const filteredSeasonalAnomalies = filterHighConfidence
    ? seasonalAnomalies.filter((a) => a.primaryAnomalyType === 'BOTH')
    : seasonalAnomalies;

  // Apply display limit for infinite scroll
  const displayedSeasonalAnomalies = filteredSeasonalAnomalies.slice(0, displayLimit);
  const displayedRecentAnomalies = anomalies.slice(0, displayLimit);

  // Check if there's more data to load
  useEffect(() => {
    if (useSeasonalBaseline) {
      setHasMore(displayedSeasonalAnomalies.length < filteredSeasonalAnomalies.length);
    } else {
      setHasMore(displayedRecentAnomalies.length < anomalies.length);
    }
  }, [displayedSeasonalAnomalies.length, displayedRecentAnomalies.length, filteredSeasonalAnomalies.length, anomalies.length, useSeasonalBaseline]);

  const toggleRowExpansion = async (index: number, endpoint: string) => {
    const isExpanding = expandedRow !== index;
    setExpandedRow(expandedRow === index ? null : index);

    // Fetch individual anomaly points when expanding
    if (isExpanding && !anomalyPoints[endpoint]) {
      try {
        const effectiveLookback = getEffectiveLookbackHours();
        const response = await fetch(
          `${API_BASE}/endpoint-points?endpoint=${encodeURIComponent(endpoint)}&lookbackHours=${effectiveLookback}&zScoreThreshold=${zScoreThreshold}`
        );
        const result = await response.json();

        if (result.success) {
          setAnomalyPoints(prev => ({
            ...prev,
            [endpoint]: result.data
          }));
        }
      } catch (error) {
        console.error('Error fetching anomaly points:', error);
      }
    }
  };

  const getAnomalyTypeExplanation = (type: string): string => {
    switch (type) {
      case 'BOTH':
        return 'This endpoint is anomalous in BOTH recent (24h) and seasonal (historical day/hour) baselines. HIGH CONFIDENCE issue - investigate immediately. This is not a false positive from cyclical patterns.';
      case 'SEASONAL_ONLY':
        return 'This endpoint is unusual compared to previous occurrences of this day-of-week and hour. For example, this Monday 10am has abnormal metrics vs previous Monday 10ams. Investigate patterns and historical context.';
      case 'RECENT_ONLY':
        return 'This endpoint shows a spike vs the past 24 hours, but is normal for this day/hour historically. Example: Monday morning surge looks high vs Sunday, but is typical for Mondays. May be expected cyclical change.';
      default:
        return 'Normal operation - within expected range for both baselines.';
    }
  };

  const getRelevantPipelineStage = (type: string): string => {
    const effectiveLookback = getEffectiveLookbackHours();
    if (type === 'BOTH' || type === 'RECENT_ONLY') {
      return `// Recent baseline (${effectiveLookback}-hour window, excludes current hour)
// Virtual view: tracking_anomaly_seasonal
// Match window: Last 90 days (13 weeks for seasonal calculation)
{
  $match: {
    timestamp: { $gte: new Date(Date.now() - 90*24*60*60*1000) }
  }
},
{
  $setWindowFields: {
    partitionBy: '$api_endpoint',
    sortBy: { timestamp: 1 },
    output: {
      latency_recent_avg: {
        $avg: '$avg_latency',
        window: { range: [${-effectiveLookback}, -1], unit: 'hour' }
      },
      latency_recent_stddev: {
        $stdDevPop: '$avg_latency',
        window: { range: [${-effectiveLookback}, -1], unit: 'hour' }
      }
    }
  }
}

// Calculate z-score (threshold: ${zScoreThreshold})
z_recent = (current_latency - latency_recent_avg) / latency_recent_stddev
is_anomaly_recent = |z_recent| >= ${zScoreThreshold}`;
    } else {
      return `// Seasonal baseline (same day-of-week, same hour, past 8 weeks)
// Virtual view: tracking_anomaly_seasonal
// Match window: Last 90 days (13 weeks for seasonal calculation)
{
  $match: {
    timestamp: { $gte: new Date(Date.now() - 90*24*60*60*1000) }
  }
},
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

// Calculate z-score (threshold: ${zScoreThreshold})
z_seasonal = (current_latency - latency_seasonal_avg) / latency_seasonal_stddev
is_anomaly_seasonal = |z_seasonal| >= ${zScoreThreshold}`;
    }
  };

  const handleShowPipeline = async () => {
    if (!pipelineData) {
      await fetchPipeline();
    }
    setShowPipeline(!showPipeline);
  };

  return (
    <div className="anomaly-dashboard">
      <header className="dashboard-header">
        <h1>🔍 Anomaly Detection Dashboard</h1>
        <p>Real-time Z-Score Analysis using MongoDB $setWindowFields</p>
      </header>

      <div className="controls">
        <div className="control-group">
          <label>
            Detection Mode:
            <select
              value={useSeasonalBaseline ? 'seasonal' : 'recent'}
              onChange={(e) => setUseSeasonalBaseline(e.target.value === 'seasonal')}
              className="detection-mode-select"
            >
              <option value="seasonal">🔄 Seasonal (Dual Baseline)</option>
              <option value="recent">⏱️ Recent Only (24h)</option>
            </select>
          </label>
        </div>

        <div className="control-group">
          <label>
            Lookback Window:
            <select
              value={lookbackMode === 'preset' ? lookbackHours : 'custom'}
              onChange={(e) => {
                const value = e.target.value;
                if (value === 'custom') {
                  setLookbackMode('custom');
                } else {
                  setLookbackMode('preset');
                  setLookbackHours(Number(value));
                }
              }}
            >
              <option value={1/60}>1 minute</option>
              <option value={5/60}>5 minutes</option>
              <option value={10/60}>10 minutes</option>
              <option value={20/60}>20 minutes</option>
              <option value={30/60}>30 minutes</option>
              <option value={1}>1 hour</option>
              <option value={2}>2 hours</option>
              <option value={4}>4 hours</option>
              <option value={8}>8 hours</option>
              <option value={12}>12 hours</option>
              <option value={24}>24 hours</option>
              <option value="custom">Custom...</option>
            </select>
          </label>
        </div>

        {lookbackMode === 'custom' && (
          <div className="control-group custom-lookback">
            <label>
              Custom Lookback:
              <div className="custom-lookback-inputs">
                <input
                  type="number"
                  min="1"
                  max="999"
                  value={customLookbackValue}
                  onChange={(e) => setCustomLookbackValue(Number(e.target.value))}
                  className="custom-lookback-value"
                />
                <select
                  value={customLookbackUnit}
                  onChange={(e) => setCustomLookbackUnit(e.target.value as 'minutes' | 'hours')}
                  className="custom-lookback-unit"
                >
                  <option value="minutes">minutes</option>
                  <option value="hours">hours</option>
                </select>
              </div>
            </label>
          </div>
        )}

        <div className="control-group">
          <label>
            Z-Score Threshold:
            <select value={zScoreThreshold} onChange={(e) => setZScoreThreshold(Number(e.target.value))}>
              <option value={2}>2.0 (95% confidence)</option>
              <option value={3}>3.0 (99.7% confidence)</option>
              <option value={4}>4.0</option>
              <option value={5}>5.0</option>
            </select>
          </label>
        </div>

        <div className="control-group">
          <label>
            Auto-Refresh:
            <select value={refreshInterval} onChange={(e) => setRefreshInterval(Number(e.target.value))}>
              <option value={10}>10 seconds</option>
              <option value={30}>30 seconds</option>
              <option value={60}>1 minute</option>
              <option value={300}>5 minutes</option>
              <option value={0}>Off</option>
            </select>
          </label>
        </div>

        {useSeasonalBaseline && (
          <div className="control-group checkbox-group">
            <label>
              <input
                type="checkbox"
                checked={filterHighConfidence}
                onChange={(e) => setFilterHighConfidence(e.target.checked)}
              />
              <span className="checkbox-label">High Confidence Only</span>
            </label>
          </div>
        )}

        <button className="pipeline-btn" onClick={handleShowPipeline}>
          {showPipeline ? '📊 Hide Pipeline' : '🔧 Show Aggregation Pipeline'}
        </button>

        <button className="refresh-btn" onClick={() => fetchAnomalies(false)}>
          🔄 Refresh
        </button>

        {lastUpdated && (
          <div className="last-updated">
            Last updated: {lastUpdated.toLocaleTimeString()}
            {isRefreshing && <span className="refreshing-indicator"> ⟳</span>}
          </div>
        )}
      </div>

      {showPipeline && pipelineData && (
        <div className="pipeline-modal" onClick={handleShowPipeline}>
          <div className="pipeline-content" onClick={(e) => e.stopPropagation()}>
            <button className="close-btn" onClick={handleShowPipeline}>×</button>
            <h2>Z-Score Aggregation Pipeline</h2>
            <p className="pipeline-description">{pipelineData.explanation.description}</p>

            <div className="formula-box">
              <h3>Formula</h3>
              <code>{pipelineData.explanation.formula}</code>
              <p>where μ = rolling average, σ = rolling standard deviation</p>
            </div>

            <div className="thresholds-box">
              <h3>Thresholds</h3>
              <ul>
                <li><strong>Lookback Window:</strong> {pipelineData.explanation.thresholds.lookbackHours} hours</li>
                <li><strong>Z-Score Threshold:</strong> {pipelineData.explanation.thresholds.zScoreThreshold}</li>
                <li><strong>Critical:</strong> {pipelineData.explanation.thresholds.severity.CRITICAL}</li>
                <li><strong>High:</strong> {pipelineData.explanation.thresholds.severity.HIGH}</li>
                <li><strong>Medium:</strong> {pipelineData.explanation.thresholds.severity.MEDIUM}</li>
              </ul>
            </div>

            <div className="pipeline-steps">
              <h3>Pipeline Steps</h3>
              {pipelineData.explanation.steps.map((step, idx) => (
                <div key={idx} className="pipeline-step">
                  <div className="step-number">{idx + 1}</div>
                  <div className="step-content">
                    <h4>{step.stage}</h4>
                    <p>{step.description}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="pipeline-json">
              <h3>Full Pipeline (MongoDB)</h3>
              <pre>{JSON.stringify(pipelineData.pipeline, null, 2)}</pre>
            </div>
          </div>
        </div>
      )}

      <div className="stats-summary">
        {!useSeasonalBaseline ? (
          // Recent only stats
          <>
            <div className="stat-card">
              <div className="stat-value">{anomalies.length}</div>
              <div className="stat-label">Anomalous Endpoints</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">
                {anomalies.filter((a) => a.severity === 'CRITICAL').length}
              </div>
              <div className="stat-label critical">Critical</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">
                {anomalies.filter((a) => a.severity === 'HIGH').length}
              </div>
              <div className="stat-label high">High</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">
                {anomalies.filter((a) => a.severity === 'MEDIUM').length}
              </div>
              <div className="stat-label medium">Medium</div>
            </div>
          </>
        ) : (
          // Seasonal stats
          <>
            <div className="stat-card">
              <div className="stat-value">{displayedSeasonalAnomalies.length}</div>
              <div className="stat-label">
                {filterHighConfidence ? 'High Confidence' : 'Total Anomalies'}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-value">
                {seasonalAnomalies.filter((a) => a.primaryAnomalyType === 'BOTH').length}
              </div>
              <div className="stat-label" style={{ color: '#dc3545' }}>Both Baselines</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">
                {seasonalAnomalies.filter((a) => a.primaryAnomalyType === 'SEASONAL_ONLY').length}
              </div>
              <div className="stat-label" style={{ color: '#fd7e14' }}>Seasonal Only</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">
                {seasonalAnomalies.filter((a) => a.primaryAnomalyType === 'RECENT_ONLY').length}
              </div>
              <div className="stat-label" style={{ color: '#ffc107' }}>Recent Only</div>
            </div>
          </>
        )}
      </div>

      {loading && <div className="loading">Loading anomalies...</div>}

      {error && !loading && <div className="error-message">❌ {error}</div>}

      {!loading && !error && !useSeasonalBaseline && anomalies.length === 0 && (
        <div className="no-anomalies">
          ✅ No anomalies detected in the last {formatLookback()} (Recent baseline)
        </div>
      )}

      {!loading && !error && useSeasonalBaseline && displayedSeasonalAnomalies.length === 0 && (
        <div className="no-anomalies">
          ✅ No {filterHighConfidence ? 'high confidence ' : ''}anomalies detected in the last {formatLookback()} (Seasonal baseline)
        </div>
      )}

      {/* Recent Only Table */}
      {!loading && !error && !useSeasonalBaseline && anomalies.length > 0 && (
        <div className="anomalies-table-container">
          <div className="table-hint">💡 Click any row to see detailed explanation</div>
          <table className="anomalies-table">
            <thead>
              <tr>
                <th></th>
                <th>Severity</th>
                <th>API Endpoint</th>
                <th>Anomaly Count</th>
                <th>Latency Z-Score</th>
                <th>Error Rate Z-Score</th>
                <th>Latest Latency</th>
                <th>Latest Error Rate</th>
                <th>Latest Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {displayedRecentAnomalies.map((anomaly, idx) => (
                <React.Fragment key={idx}>
                  <tr
                    className={`clickable-row ${expandedRow === idx ? 'expanded' : ''}`}
                    onClick={() => toggleRowExpansion(idx, anomaly.api_endpoint)}
                  >
                    <td className="expand-icon">
                      {expandedRow === idx ? '▼' : '▶'}
                    </td>
                    <td>
                      <span
                        className="severity-badge"
                        style={{ backgroundColor: getSeverityColor(anomaly.severity) }}
                      >
                        {anomaly.severity}
                      </span>
                    </td>
                    <td className="endpoint-cell">{anomaly.api_endpoint}</td>
                    <td>{anomaly.anomalyCount}</td>
                    <td className={anomaly.maxLatencyZScore > zScoreThreshold ? 'anomaly-value' : ''}>
                      {anomaly.maxLatencyZScore.toFixed(2)} (avg: {anomaly.avgLatencyZScore.toFixed(2)})
                    </td>
                    <td className={anomaly.maxErrorRateZScore > zScoreThreshold ? 'anomaly-value' : ''}>
                      {anomaly.maxErrorRateZScore.toFixed(2)} (avg: {anomaly.avgErrorRateZScore.toFixed(2)})
                    </td>
                    <td>{anomaly.latestAvgLatency.toFixed(2)} ms</td>
                    <td>{anomaly.latestErrorRate.toFixed(2)}%</td>
                    <td>{new Date(anomaly.latestTimestamp).toLocaleString()}</td>
                  </tr>
                  {expandedRow === idx && (
                    <tr className="expanded-detail-row">
                      <td colSpan={9}>
                        <div className="detail-panel">
                          <div className="detail-section">
                            <h4>🎯 What This Means</h4>
                            <p className="explanation-text">
                              This endpoint shows anomalous behavior compared to the past {formatLookback()}. The z-scores indicate how many standard deviations the current metrics deviate from the recent baseline average. This detection mode does not account for cyclical patterns (day-of-week, seasonal trends), so spikes may represent expected pattern changes.
                            </p>
                          </div>

                          <div className="detail-section">
                            <h4>📊 Severity & Anomaly Count</h4>
                            <div className="breakdown-grid">
                              <div className="breakdown-item">
                                <div className="breakdown-label">
                                  <span
                                    className="severity-badge"
                                    style={{ backgroundColor: getSeverityColor(anomaly.severity) }}
                                  >
                                    {anomaly.severity}
                                  </span>
                                  <strong>Severity Level</strong>
                                </div>
                                <p>
                                  {anomaly.severity === 'CRITICAL' && 'Both latency and error rate are highly anomalous. Immediate investigation required.'}
                                  {anomaly.severity === 'HIGH' && 'Either latency or error rate shows significant deviation from baseline.'}
                                  {anomaly.severity === 'MEDIUM' && 'Moderate deviation detected in one or more metrics.'}
                                </p>
                              </div>
                              <div className="breakdown-item">
                                <div className="breakdown-label">
                                  <strong>Anomaly Count: {anomaly.anomalyCount}</strong>
                                </div>
                                <p>Number of hourly data points in the lookback period that exceeded the z-score threshold. Higher counts indicate persistent issues rather than transient spikes.</p>
                              </div>
                            </div>
                          </div>

                          <div className="detail-section">
                            <h4>🔍 Z-Score Interpretation</h4>
                            <div className="zscore-explanation">
                              <div className="zscore-item">
                                <strong>Latency Z-Scores:</strong>
                                <div className="zscore-detail">
                                  <span className={anomaly.maxLatencyZScore > zScoreThreshold ? 'anomaly-value' : ''}>
                                    Max: {anomaly.maxLatencyZScore.toFixed(2)}σ
                                  </span>
                                  <span> = </span>
                                  <span className="zscore-meaning">
                                    {Math.abs(anomaly.maxLatencyZScore).toFixed(1)} standard deviations
                                    {anomaly.maxLatencyZScore > 0 ? ' above' : ' below'} the {formatLookback()} average
                                  </span>
                                </div>
                                <div className="zscore-detail">
                                  <span>Avg: {anomaly.avgLatencyZScore.toFixed(2)}σ</span>
                                  <span className="zscore-meaning">
                                    (Average z-score across all anomalous hours)
                                  </span>
                                </div>
                              </div>
                              <div className="zscore-item">
                                <strong>Error Rate Z-Scores:</strong>
                                <div className="zscore-detail">
                                  <span className={anomaly.maxErrorRateZScore > zScoreThreshold ? 'anomaly-value' : ''}>
                                    Max: {anomaly.maxErrorRateZScore.toFixed(2)}σ
                                  </span>
                                </div>
                                <div className="zscore-detail">
                                  <span>Avg: {anomaly.avgErrorRateZScore.toFixed(2)}σ</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="detail-section">
                            <h4>📅 Anomaly Timeline ({formatLookback()} window)</h4>
                            {anomalyPoints[anomaly.api_endpoint] ? (
                              <div className="anomaly-timeline">
                                {anomalyPoints[anomaly.api_endpoint].length === 0 ? (
                                  <p className="no-data">No anomaly data points found in this time window.</p>
                                ) : (
                                  <div className="timeline-table-wrapper">
                                    <table className="timeline-table">
                                      <thead>
                                        <tr>
                                          <th>Timestamp</th>
                                          <th>Latency Z-Score</th>
                                          <th>Error Rate Z-Score</th>
                                          <th>Latency (ms)</th>
                                          <th>Error Rate (%)</th>
                                          <th>Type</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {anomalyPoints[anomaly.api_endpoint].map((point, i) => {
                                          const maxZ = Math.max(
                                            Math.abs(point.latency_zscore_baseline || 0),
                                            Math.abs(point.error_rate_zscore_baseline || 0),
                                            Math.abs(point.request_count_zscore_baseline || 0)
                                          );
                                          const severity = maxZ >= 5 ? 'critical' : maxZ >= 4 ? 'high' : 'medium';

                                          return (
                                            <tr key={i} className={`timeline-row severity-${severity}`}>
                                              <td className="timeline-timestamp">
                                                {new Date(point.timestamp).toLocaleString()}
                                              </td>
                                              <td className={point.latency_zscore_baseline && Math.abs(point.latency_zscore_baseline) >= zScoreThreshold ? 'anomaly-value' : ''}>
                                                {point.latency_zscore_baseline?.toFixed(2) || '0.00'}σ
                                              </td>
                                              <td className={point.error_rate_zscore_baseline && Math.abs(point.error_rate_zscore_baseline) >= zScoreThreshold ? 'anomaly-value' : ''}>
                                                {point.error_rate_zscore_baseline?.toFixed(2) || '0.00'}σ
                                              </td>
                                              <td>{point.avg_latency?.toFixed(2) || '0.00'} ms</td>
                                              <td>{point.error_rate?.toFixed(2) || '0.00'}%</td>
                                              <td>
                                                <span className={`type-badge type-${point.anomaly_type?.toLowerCase()}`}>
                                                  {point.anomaly_type || 'UNKNOWN'}
                                                </span>
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                    <div className="timeline-summary">
                                      <strong>Total anomaly occurrences:</strong> {anomalyPoints[anomaly.api_endpoint].length}
                                      {anomalyPoints[anomaly.api_endpoint].length >= 100 && (
                                        <span className="timeline-note"> (showing last 100)</span>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="loading-timeline">
                                <div className="loading-spinner-small"></div>
                                <span>Loading timeline...</span>
                              </div>
                            )}
                          </div>

                          <div className="detail-section pipeline-section">
                            <h4>⚙️ MongoDB Pipeline (Recent Baseline)</h4>
                            <pre className="pipeline-code">
{`// Recent baseline (${getEffectiveLookbackHours()}-hour window, excludes current hour)
// Materialized collection: tracking_anomaly_baseline_mat
// Match window: Last 30 days (for ${getEffectiveLookbackHours()}h calculation)
{
  $match: {
    timestamp: { $gte: new Date(Date.now() - 30*24*60*60*1000) }
  }
},
{
  $setWindowFields: {
    partitionBy: '$api_endpoint',
    sortBy: { timestamp: 1 },
    output: {
      latency_baseline_avg: {
        $avg: '$avg_latency',
        window: { range: [${-getEffectiveLookbackHours()}, -1], unit: 'hour' }
      },
      latency_baseline_stddev: {
        $stdDevPop: '$avg_latency',
        window: { range: [${-getEffectiveLookbackHours()}, -1], unit: 'hour' }
      },
      error_rate_baseline_avg: {
        $avg: '$error_rate',
        window: { range: [${-getEffectiveLookbackHours()}, -1], unit: 'hour' }
      },
      error_rate_baseline_stddev: {
        $stdDevPop: '$error_rate',
        window: { range: [${-getEffectiveLookbackHours()}, -1], unit: 'hour' }
      }
    }
  }
}

// Calculate z-scores (threshold: ${zScoreThreshold})
latency_z = (current_latency - latency_baseline_avg) / latency_baseline_stddev
error_z = (current_error_rate - error_rate_baseline_avg) / error_rate_baseline_stddev
is_anomaly = |latency_z| >= ${zScoreThreshold} OR |error_z| >= ${zScoreThreshold}`}
                            </pre>
                            <p className="pipeline-note">
                              💡 This shows the actual MongoDB pipeline used with your current settings (lookback: {formatLookback()}, threshold: {zScoreThreshold}σ). Click "Show Aggregation Pipeline" button above to see the complete pipeline.
                            </p>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
          {isLoadingMore && hasMore && (
            <div className="loading-more">
              <div className="loading-spinner"></div>
              <span>Loading more anomalies...</span>
            </div>
          )}
          {!hasMore && displayedRecentAnomalies.length > 0 && (
            <div className="no-more-data">
              ✓ All {anomalies.length} anomalies loaded
            </div>
          )}
        </div>
      )}

      {/* Seasonal Table with Dual Z-Scores */}
      {!loading && !error && useSeasonalBaseline && displayedSeasonalAnomalies.length > 0 && (
        <div className="anomalies-table-container">
          <div className="table-hint">💡 Click any row to see detailed explanation</div>
          <table className="anomalies-table seasonal-table">
            <thead>
              <tr>
                <th></th>
                <th>Severity</th>
                <th>Anomaly Type</th>
                <th>API Endpoint</th>
                <th>Anomaly Count</th>
                <th>Latency (Recent / Seasonal)</th>
                <th>Error Rate (Recent / Seasonal)</th>
                <th>Latest Latency</th>
                <th>Latest Error Rate</th>
                <th>Latest Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {displayedSeasonalAnomalies.map((anomaly, idx) => (
                <React.Fragment key={idx}>
                  <tr
                    className={`clickable-row ${expandedRow === idx ? 'expanded' : ''}`}
                    onClick={() => toggleRowExpansion(idx, anomaly.api_endpoint)}
                  >
                    <td className="expand-icon">
                      {expandedRow === idx ? '▼' : '▶'}
                    </td>
                    <td>
                      <span
                        className="severity-badge"
                        style={{ backgroundColor: getSeverityColor(anomaly.severity) }}
                      >
                        {anomaly.severity}
                      </span>
                    </td>
                    <td>
                      <span
                        className="anomaly-type-badge"
                        style={{ backgroundColor: getAnomalyTypeColor(anomaly.primaryAnomalyType) }}
                      >
                        {getAnomalyTypeLabel(anomaly.primaryAnomalyType)}
                      </span>
                      <div className="anomaly-type-counts">
                        <span className="count-badge both-count" title="Both baselines">
                          B:{anomaly.bothCount}
                        </span>
                        <span className="count-badge seasonal-count" title="Seasonal only">
                          S:{anomaly.seasonalOnlyCount}
                        </span>
                        <span className="count-badge recent-count" title="Recent only">
                          R:{anomaly.recentOnlyCount}
                        </span>
                      </div>
                    </td>
                    <td className="endpoint-cell">{anomaly.api_endpoint}</td>
                    <td>{anomaly.anomalyCount}</td>
                    <td>
                      <div className="zscore-dual">
                        <span
                          className={
                            anomaly.maxLatencyZScoreRecent > zScoreThreshold ? 'anomaly-value' : ''
                          }
                        >
                          {anomaly.maxLatencyZScoreRecent.toFixed(2)}
                        </span>
                        <span className="zscore-separator">/</span>
                        <span
                          className={
                            anomaly.maxLatencyZScoreSeasonal > zScoreThreshold ? 'anomaly-value' : ''
                          }
                        >
                          {anomaly.maxLatencyZScoreSeasonal.toFixed(2)}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="zscore-dual">
                        <span
                          className={
                            anomaly.maxErrorRateZScoreRecent > zScoreThreshold ? 'anomaly-value' : ''
                          }
                        >
                          {anomaly.maxErrorRateZScoreRecent.toFixed(2)}
                        </span>
                        <span className="zscore-separator">/</span>
                        <span
                          className={
                            anomaly.maxErrorRateZScoreSeasonal > zScoreThreshold
                              ? 'anomaly-value'
                              : ''
                          }
                        >
                          {anomaly.maxErrorRateZScoreSeasonal.toFixed(2)}
                        </span>
                      </div>
                    </td>
                    <td>{anomaly.latestAvgLatency.toFixed(2)} ms</td>
                    <td>{anomaly.latestErrorRate.toFixed(2)}%</td>
                    <td>{new Date(anomaly.latestTimestamp).toLocaleString()}</td>
                  </tr>
                  {expandedRow === idx && (
                    <tr className="expanded-detail-row">
                      <td colSpan={10}>
                        <div className="detail-panel">
                          <div className="detail-section">
                            <h4>🎯 What This Means</h4>
                            <p className="explanation-text">
                              {getAnomalyTypeExplanation(anomaly.primaryAnomalyType)}
                            </p>
                          </div>

                          <div className="detail-section">
                            <h4>📊 Anomaly Breakdown</h4>
                            <div className="breakdown-grid">
                              <div className="breakdown-item">
                                <div className="breakdown-label">
                                  <span className="count-badge both-count">B: {anomaly.bothCount}</span>
                                  <strong>Both Baselines</strong>
                                </div>
                                <p>Anomalous in BOTH recent (24h) AND seasonal (historical) context. These are HIGH CONFIDENCE anomalies.</p>
                              </div>
                              <div className="breakdown-item">
                                <div className="breakdown-label">
                                  <span className="count-badge seasonal-count">S: {anomaly.seasonalOnlyCount}</span>
                                  <strong>Seasonal Only</strong>
                                </div>
                                <p>Unusual compared to previous occurrences of this day-of-week and hour, but within recent 24h norm.</p>
                              </div>
                              <div className="breakdown-item">
                                <div className="breakdown-label">
                                  <span className="count-badge recent-count">R: {anomaly.recentOnlyCount}</span>
                                  <strong>Recent Only</strong>
                                </div>
                                <p>Spike vs past 24 hours, but normal for this day/hour historically. May be expected cyclical pattern.</p>
                              </div>
                            </div>
                            <div className="total-count">
                              <strong>Total Anomalies:</strong> {anomaly.anomalyCount}
                              <span className="count-formula">
                                ({anomaly.bothCount} + {anomaly.seasonalOnlyCount} + {anomaly.recentOnlyCount})
                              </span>
                            </div>
                          </div>

                          <div className="detail-section">
                            <h4>🔍 Z-Score Interpretation</h4>
                            <div className="zscore-explanation">
                              <div className="zscore-item">
                                <strong>Latency Z-Scores:</strong>
                                <div className="zscore-detail">
                                  <span className={anomaly.maxLatencyZScoreRecent > zScoreThreshold ? 'anomaly-value' : ''}>
                                    Recent: {anomaly.maxLatencyZScoreRecent.toFixed(2)}σ
                                  </span>
                                  <span> = </span>
                                  <span className="zscore-meaning">
                                    {Math.abs(anomaly.maxLatencyZScoreRecent).toFixed(1)} standard deviations
                                    {anomaly.maxLatencyZScoreRecent > 0 ? ' above' : ' below'} the 24-hour average
                                  </span>
                                </div>
                                <div className="zscore-detail">
                                  <span className={anomaly.maxLatencyZScoreSeasonal > zScoreThreshold ? 'anomaly-value' : ''}>
                                    Seasonal: {anomaly.maxLatencyZScoreSeasonal.toFixed(2)}σ
                                  </span>
                                  <span> = </span>
                                  <span className="zscore-meaning">
                                    {Math.abs(anomaly.maxLatencyZScoreSeasonal).toFixed(1)} standard deviations
                                    {anomaly.maxLatencyZScoreSeasonal > 0 ? ' above' : ' below'} typical for this day/hour
                                  </span>
                                </div>
                              </div>
                              <div className="zscore-item">
                                <strong>Error Rate Z-Scores:</strong>
                                <div className="zscore-detail">
                                  <span className={anomaly.maxErrorRateZScoreRecent > zScoreThreshold ? 'anomaly-value' : ''}>
                                    Recent: {anomaly.maxErrorRateZScoreRecent.toFixed(2)}σ
                                  </span>
                                </div>
                                <div className="zscore-detail">
                                  <span className={anomaly.maxErrorRateZScoreSeasonal > zScoreThreshold ? 'anomaly-value' : ''}>
                                    Seasonal: {anomaly.maxErrorRateZScoreSeasonal.toFixed(2)}σ
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="detail-section">
                            <h4>📅 Anomaly Timeline ({formatLookback()} window)</h4>
                            {anomalyPoints[anomaly.api_endpoint] ? (
                              <div className="anomaly-timeline">
                                {anomalyPoints[anomaly.api_endpoint].length === 0 ? (
                                  <p className="no-data">No anomaly data points found in this time window.</p>
                                ) : (
                                  <div className="timeline-table-wrapper">
                                    <table className="timeline-table">
                                      <thead>
                                        <tr>
                                          <th>Timestamp</th>
                                          <th>Latency Z-Score</th>
                                          <th>Error Rate Z-Score</th>
                                          <th>Latency (ms)</th>
                                          <th>Error Rate (%)</th>
                                          <th>Type</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {anomalyPoints[anomaly.api_endpoint].map((point, i) => {
                                          const maxZ = Math.max(
                                            Math.abs(point.latency_zscore_baseline || 0),
                                            Math.abs(point.error_rate_zscore_baseline || 0),
                                            Math.abs(point.request_count_zscore_baseline || 0)
                                          );
                                          const severity = maxZ >= 5 ? 'critical' : maxZ >= 4 ? 'high' : 'medium';

                                          return (
                                            <tr key={i} className={`timeline-row severity-${severity}`}>
                                              <td className="timeline-timestamp">
                                                {new Date(point.timestamp).toLocaleString()}
                                              </td>
                                              <td className={point.latency_zscore_baseline && Math.abs(point.latency_zscore_baseline) >= zScoreThreshold ? 'anomaly-value' : ''}>
                                                {point.latency_zscore_baseline?.toFixed(2) || '0.00'}σ
                                              </td>
                                              <td className={point.error_rate_zscore_baseline && Math.abs(point.error_rate_zscore_baseline) >= zScoreThreshold ? 'anomaly-value' : ''}>
                                                {point.error_rate_zscore_baseline?.toFixed(2) || '0.00'}σ
                                              </td>
                                              <td>{point.avg_latency?.toFixed(2) || '0.00'} ms</td>
                                              <td>{point.error_rate?.toFixed(2) || '0.00'}%</td>
                                              <td>
                                                <span className={`type-badge type-${point.anomaly_type?.toLowerCase()}`}>
                                                  {point.anomaly_type || 'UNKNOWN'}
                                                </span>
                                              </td>
                                            </tr>
                                          );
                                        })}
                                      </tbody>
                                    </table>
                                    <div className="timeline-summary">
                                      <strong>Total anomaly occurrences:</strong> {anomalyPoints[anomaly.api_endpoint].length}
                                      {anomalyPoints[anomaly.api_endpoint].length >= 100 && (
                                        <span className="timeline-note"> (showing last 100)</span>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="loading-timeline">
                                <div className="loading-spinner-small"></div>
                                <span>Loading timeline...</span>
                              </div>
                            )}
                          </div>

                          <div className="detail-section pipeline-section">
                            <h4>⚙️ MongoDB Pipeline (Relevant Portion)</h4>
                            <pre className="pipeline-code">
{getRelevantPipelineStage(anomaly.primaryAnomalyType)}
                            </pre>
                            <p className="pipeline-note">
                              💡 This shows the actual MongoDB pipeline used to calculate the
                              {anomaly.primaryAnomalyType === 'SEASONAL_ONLY' ? ' seasonal' : ' recent'} baseline for this anomaly type with your current settings (lookback: {formatLookback()}, threshold: {zScoreThreshold}σ).
                              Click "Show Aggregation Pipeline" button above to see the complete pipeline.
                            </p>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
          {isLoadingMore && hasMore && (
            <div className="loading-more">
              <div className="loading-spinner"></div>
              <span>Loading more anomalies...</span>
            </div>
          )}
          {!hasMore && displayedSeasonalAnomalies.length > 0 && (
            <div className="no-more-data">
              ✓ All {filteredSeasonalAnomalies.length} anomalies loaded
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AnomalyDashboard;
