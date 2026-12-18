import React, { useState, useEffect, useMemo } from "react";
import { ArrowRight } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { api } from "../services/api";
import { EvaluationRun } from "../types";

const RETRIEVAL_KEYS = [
  { key: "precision_at_k", label: "Precision@K", short: "P@K" },
  { key: "recall_at_k", label: "Recall@K", short: "R@K" },
  { key: "f1_at_k", label: "F1@K", short: "F1@K" },
  { key: "hit_rate_at_k", label: "Hit Rate@K", short: "Hit@K" },
  { key: "mrr", label: "MRR", short: "MRR" },
  { key: "ndcg_at_k", label: "nDCG@K", short: "nDCG" },
];

const JUDGE_KEYS = [
  { key: "correctness", label: "Correctness" },
  { key: "completeness", label: "Completeness" },
  { key: "faithfulness", label: "Faithfulness" },
  { key: "groundedness", label: "Groundedness" },
  { key: "answer_relevance", label: "Answer relevance" },
  { key: "citation_correctness", label: "Citation correctness" },
];

function round(val: number, decimals: number) {
  return Number(Math.round(Number(val + "e" + decimals)) + "e-" + decimals);
}

export const ExperimentsScreen: React.FC = () => {
  const [runs, setRuns] = useState<EvaluationRun[]>([]);
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadRuns();
  }, []);

  const loadRuns = async () => {
    try {
      const list = await api.getEvaluationRuns();
      setRuns(list);
      if (list.length >= 2) {
        setSelectedRunIds([list[0].id, list[1].id]);
        compareRuns([list[0].id, list[1].id]);
      } else if (list.length === 1) {
        setSelectedRunIds([list[0].id]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const compareRuns = async (ids: string[]) => {
    if (ids.length < 2) return;
    try {
      setLoading(true);
      const res = await api.compareExperiments(ids);
      setComparison(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleRun = (id: string) => {
    const next = selectedRunIds.includes(id)
      ? selectedRunIds.filter((x) => x !== id)
      : [...selectedRunIds, id];
    setSelectedRunIds(next);
    if (next.length >= 2) {
      compareRuns(next);
    } else {
      setComparison(null);
    }
  };

  const expA = comparison?.experiments?.[0];
  const expB = comparison?.experiments?.[1];

  const chartData = useMemo(() => {
    if (!expA || !expB) return [];
    return RETRIEVAL_KEYS.map((item) => ({
      name: item.short,
      fullLabel: item.label,
      baseline: Number(expA.retrieval_metrics?.[item.key] ?? 0),
      candidate: Number(expB.retrieval_metrics?.[item.key] ?? 0),
    }));
  }, [expA, expB]);

  const renderDelta = (valA = 0, valB = 0) => {
    const diff = round(valB - valA, 1);
    if (diff === 0) {
      return <span className="font-mono text-[12px] tabular-nums text-ink-muted">0.0%</span>;
    }
    return (
      <span
        className={`font-mono text-[12px] font-medium tabular-nums ${
          diff > 0 ? "text-positive" : "text-negative"
        }`}
      >
        {diff > 0 ? `+${diff.toFixed(1)}%` : `${diff.toFixed(1)}%`}
      </span>
    );
  };

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto space-y-6 animate-enter">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-ink">
          Experiments
        </h1>
        <p className="text-[14px] text-ink-secondary">
          Compare two or more evaluation runs side by side for regressions
        </p>
      </div>

      {/* Run Selection */}
      <section className="space-y-3">
        <div className="flex items-center justify-between text-[13px]">
          <span className="font-medium text-ink">Evaluation runs</span>
          <span className="font-mono text-[12px] tabular-nums text-ink-muted">
            {selectedRunIds.length} selected
          </span>
        </div>

        {runs.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {runs.map((r) => {
              const isChecked = selectedRunIds.includes(r.id);
              const score = r.aggregate_scores?.overall_judge_score;
              const selIdx = selectedRunIds.indexOf(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleToggleRun(r.id)}
                  className={`p-4 rounded-xl border text-left transition-[background-color,border-color] duration-150 flex items-center justify-between gap-3 ${
                    isChecked
                      ? "bg-accent-soft border-accent-border"
                      : "bg-surface border-hairline hover:border-hairline-strong hover:bg-raised/40"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-ink truncate">{r.name}</div>
                    <div className="text-[12px] font-mono tabular-nums text-ink-muted mt-0.5">
                      {r.total_queries} queries
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono text-[14px] font-medium tabular-nums ${
                        isChecked ? "text-accent" : "text-ink"
                      }`}
                    >
                      {score !== undefined && score !== null ? `${Number(score).toFixed(1)}%` : "—"}
                    </div>
                    <div className="text-[11px] font-mono text-ink-muted mt-0.5">
                      {selIdx === 0 ? "Baseline" : selIdx === 1 ? "Candidate" : isChecked ? "Selected" : "Select"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="surface-card p-10 text-center text-[13px] text-ink-muted">
            No evaluation runs recorded yet
          </div>
        )}
      </section>

      {/* Differential Comparison */}
      {loading ? (
        <div className="surface-card p-12 text-center text-[13px] text-ink-muted">
          Comparing selected runs...
        </div>
      ) : comparison && expA && expB ? (
        <div className="space-y-6">
          {/* Grouped Bar Chart: Baseline vs Candidate */}
          <section className="surface-card p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-5">
              <div>
                <h2 className="text-[15px] font-medium text-ink">Retrieval delta</h2>
                <p className="text-[13px] text-ink-muted mt-0.5">
                  Baseline vs candidate ranking scores
                </p>
              </div>
              <div className="flex items-center gap-4 text-[12px] font-mono shrink-0">
                <span className="flex items-center gap-1.5 text-ink-secondary">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-[var(--chart-neutral)]" />
                  {expA.pipeline_name}
                </span>
                <span className="flex items-center gap-1.5 text-ink">
                  <span className="w-2.5 h-2.5 rounded-[3px] bg-accent" />
                  {expB.pipeline_name}
                </span>
              </div>
            </div>

            <div className="w-full h-[280px] min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  barGap={4}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{
                      fill: "var(--chart-axis)",
                      fontSize: 12,
                      fontFamily: '"JetBrains Mono", monospace',
                    }}
                    dy={8}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                    tick={{
                      fill: "var(--chart-axis)",
                      fontSize: 11,
                      fontFamily: '"JetBrains Mono", monospace',
                    }}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--bg-surface-elevated)", opacity: 0.6 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0].payload;
                      return (
                        <div className="popover-panel px-3 py-2 text-[12px] space-y-1">
                          <div className="text-ink-secondary font-medium">{item.fullLabel}</div>
                          <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
                            <span className="text-ink-muted">Baseline</span>
                            <span className="text-ink">{item.baseline.toFixed(1)}%</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
                            <span className="text-accent">Candidate</span>
                            <span className="text-ink">{item.candidate.toFixed(1)}%</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="baseline"
                    fill="var(--chart-neutral)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="candidate"
                    fill="var(--accent)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Architecture Matrix */}
          <section className="surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-hairline text-[12px] text-ink-muted">
                    <th className="py-3 px-5 font-normal">Dimension</th>
                    <th className="py-3 px-4 font-normal">Baseline</th>
                    <th className="py-3 px-4 font-normal text-accent">Candidate</th>
                    <th className="py-3 px-5 font-normal text-right">Delta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline text-[13px]">
                  <tr>
                    <td className="py-3 px-5 text-ink font-medium">Pipeline</td>
                    <td className="py-3 px-4 font-mono text-[12px] text-ink-secondary">
                      {expA.pipeline_name}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] text-ink">
                      {expB.pipeline_name}
                    </td>
                    <td className="py-3 px-5 font-mono text-[12px] text-right text-ink-muted">—</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 text-ink font-medium">Chunking</td>
                    <td className="py-3 px-4 font-mono text-[12px] text-ink-secondary">
                      {expA.chunking_strategy}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] text-ink">
                      {expB.chunking_strategy}
                    </td>
                    <td className="py-3 px-5 font-mono text-[12px] text-right text-ink-muted">
                      {expA.chunking_strategy === expB.chunking_strategy ? "Same" : "Changed"}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 text-ink font-medium">Retrieval mode</td>
                    <td className="py-3 px-4 font-mono text-[12px] text-ink-secondary">
                      {expA.retrieval_mode}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] text-ink">
                      {expB.retrieval_mode}
                    </td>
                    <td className="py-3 px-5 font-mono text-[12px] text-right text-ink-muted">
                      {expA.retrieval_mode === expB.retrieval_mode ? "Same" : "Changed"}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 text-ink font-medium">Composite judge</td>
                    <td className="py-3 px-4 font-mono text-[13px] tabular-nums text-ink-secondary">
                      {Number(expA.overall_judge_score ?? 0).toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 font-mono text-[13px] tabular-nums text-accent font-medium">
                      {Number(expB.overall_judge_score ?? 0).toFixed(1)}%
                    </td>
                    <td className="py-3 px-5 text-right">
                      {renderDelta(expA.overall_judge_score, expB.overall_judge_score)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Metric-by-Metric Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="surface-card p-5 space-y-2">
              <h3 className="text-[14px] font-medium text-ink mb-3">Retrieval metrics</h3>
              <div className="divide-y divide-hairline">
                {RETRIEVAL_KEYS.map((item) => {
                  const valA = Number(expA.retrieval_metrics?.[item.key] ?? 0);
                  const valB = Number(expB.retrieval_metrics?.[item.key] ?? 0);
                  return (
                    <div
                      key={item.key}
                      className="py-2.5 flex items-center justify-between gap-2 text-[13px]"
                    >
                      <span className="text-ink-secondary">{item.label}</span>
                      <div className="flex items-center gap-2.5 font-mono text-[12px] tabular-nums">
                        <span className="text-ink-muted">{valA.toFixed(1)}%</span>
                        <ArrowRight className="w-3 h-3 text-ink-muted" strokeWidth={1.5} />
                        <span className="text-ink font-medium">{valB.toFixed(1)}%</span>
                        <span className="w-12 text-right">{renderDelta(valA, valB)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="surface-card p-5 space-y-2">
              <h3 className="text-[14px] font-medium text-ink mb-3">Judge rubric</h3>
              <div className="divide-y divide-hairline">
                {JUDGE_KEYS.map((item) => {
                  const valA = Number(expA.judge_metrics?.[item.key] ?? 0);
                  const valB = Number(expB.judge_metrics?.[item.key] ?? 0);
                  return (
                    <div
                      key={item.key}
                      className="py-2.5 flex items-center justify-between gap-2 text-[13px]"
                    >
                      <span className="text-ink-secondary">{item.label}</span>
                      <div className="flex items-center gap-2.5 font-mono text-[12px] tabular-nums">
                        <span className="text-ink-muted">{valA.toFixed(1)}%</span>
                        <ArrowRight className="w-3 h-3 text-ink-muted" strokeWidth={1.5} />
                        <span className="text-ink font-medium">{valB.toFixed(1)}%</span>
                        <span className="w-12 text-right">{renderDelta(valA, valB)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className="surface-card py-14 text-center text-[13px] text-ink-muted">
          Select at least two evaluation runs to compare scores
        </div>
      )}
    </div>
  );
};
