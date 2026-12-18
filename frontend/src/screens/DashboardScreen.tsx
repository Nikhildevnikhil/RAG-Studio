import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Upload, MessageSquare, FileText } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import { api } from "../services/api";
import { ScreenId } from "../components/layout/Sidebar";

interface DashboardProps {
  onNavigate: (screen: ScreenId) => void;
}

const BENCHMARK_FIELDS = [
  { label: "Precision@K", short: "P@K", key: "precision_at_k" },
  { label: "Recall@K", short: "R@K", key: "recall_at_k" },
  { label: "MRR", short: "MRR", key: "mrr" },
  { label: "nDCG@K", short: "nDCG", key: "ndcg_at_k" },
  { label: "Context precision", short: "Ctx P", key: "context_precision" },
  { label: "Context recall", short: "Ctx R", key: "context_recall" },
];

const formatScore = (val: unknown): string => {
  if (val === null || val === undefined || val === "" || val === "—") return "—";
  const num = Number(val);
  if (Number.isNaN(num)) return "—";
  return `${num.toFixed(1)}%`;
};

const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

export const DashboardScreen: React.FC<DashboardProps> = ({ onNavigate }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const res = await api.getDashboard();
      setData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const metrics = data?.metrics || {
    total_documents: 0,
    total_indexed_chunks: 0,
    active_pipelines: 0,
    evaluation_runs: 0,
  };

  const benchmarks = data?.retrieval_benchmarks || {};

  const chartData = useMemo(
    () =>
      BENCHMARK_FIELDS.map((field) => ({
        name: field.short,
        fullLabel: field.label,
        score: Number(benchmarks[field.key] ?? 0),
      })),
    [benchmarks]
  );

  const hasAnyBenchmark = chartData.some((d) => d.score > 0);
  const avgBenchmark = useMemo(() => {
    const nonZero = chartData.filter((d) => d.score > 0);
    if (nonZero.length === 0) return null;
    return nonZero.reduce((sum, item) => sum + item.score, 0) / nonZero.length;
  }, [chartData]);

  const peakMetricKey = useMemo(() => {
    if (!hasAnyBenchmark) return null;
    return chartData.reduce((best, cur) => (cur.score > best.score ? cur : best), chartData[0]).name;
  }, [chartData, hasAnyBenchmark]);

  const statCards: Array<{
    label: string;
    value: number;
    meta: string;
    target: ScreenId;
  }> = [
    {
      label: "Documents",
      value: metrics.total_documents,
      meta: "In vault",
      target: "documents",
    },
    {
      label: "Indexed chunks",
      value: metrics.total_indexed_chunks,
      meta: "Vector store",
      target: "documents",
    },
    {
      label: "Pipelines",
      value: metrics.active_pipelines,
      meta: "Configured",
      target: "pipeline-builder",
    },
    {
      label: "Evaluation runs",
      value: metrics.evaluation_runs,
      meta: "Completed suites",
      target: "evaluations",
    },
  ];

  const recentDocs: any[] = data?.recent_documents || [];
  const recentRuns: any[] = data?.recent_runs || [];

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto space-y-6 animate-enter">
      {/* Page Title & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-ink">
            Overview
          </h1>
          <p className="text-[14px] text-ink-secondary">
            Corpus coverage, active pipelines, and retrieval benchmark results
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate("playground")}
            className="btn-secondary"
          >
            <MessageSquare className="w-4 h-4 text-ink-muted" strokeWidth={1.5} />
            Playground
          </button>
          <button
            type="button"
            onClick={() => onNavigate("documents")}
            className="btn-primary"
          >
            <Upload className="w-4 h-4" strokeWidth={1.5} />
            Upload documents
          </button>
        </div>
      </div>

      {/* Compact Stat Row — Numbers Only */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigate(card.target)}
            className="surface-card p-5 text-left transition-colors duration-150 ease-out hover:border-hairline-strong hover:bg-raised/40"
          >
            <div className="text-[13px] text-ink-secondary">{card.label}</div>
            <div className="mt-2 text-[28px] sm:text-[32px] font-medium leading-none tracking-[-0.02em] text-ink font-mono tabular-nums">
              {loading ? "—" : card.value.toLocaleString()}
            </div>
            <div className="mt-2 text-[12px] text-ink-muted">{card.meta}</div>
          </button>
        ))}
      </div>

      {/* Primary Asymmetric Grid: 2/3 Retrieval Chart + 1/3 Recent Runs List */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="surface-card p-6 lg:col-span-2 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-6">
            <div>
              <h2 className="text-[15px] font-medium text-ink">Retrieval benchmarks</h2>
              <p className="text-[13px] text-ink-muted mt-0.5">
                Mean scores across gold-labeled evaluation suites
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              {avgBenchmark !== null && (
                <div className="text-right">
                  <div className="text-[12px] text-ink-muted">Average</div>
                  <div className="font-mono text-[20px] font-medium leading-tight tabular-nums text-accent">
                    {avgBenchmark.toFixed(1)}%
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => onNavigate("evaluations")}
                className="btn-ghost !h-8 !px-2 text-ink-secondary hover:text-ink"
              >
                Evaluations
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {hasAnyBenchmark ? (
            <div className="w-full h-[280px] min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  barCategoryGap="24%"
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
                        <div className="popover-panel px-3 py-2 text-[12px]">
                          <div className="text-ink-secondary">{item.fullLabel}</div>
                          <div className="font-mono text-[14px] font-medium tabular-nums text-ink mt-0.5">
                            {Number(item.score).toFixed(1)}%
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="score" radius={[6, 6, 0, 0]} maxBarSize={56}>
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          entry.name === peakMetricKey
                            ? "var(--accent)"
                            : "var(--chart-neutral)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 min-h-[280px] rounded-lg border border-dashed border-hairline flex flex-col items-center justify-center p-8 text-center">
              <div className="text-[14px] font-medium text-ink">No benchmark scores yet</div>
              <p className="text-[13px] text-ink-muted mt-1 max-w-sm">
                Run an evaluation suite against your documents to populate retrieval precision, recall, MRR, and nDCG metrics
              </p>
              <button
                type="button"
                onClick={() => onNavigate("evaluations")}
                className="btn-secondary mt-4"
              >
                Run evaluation
              </button>
            </div>
          )}

          {/* Compact numeric strip beneath chart */}
          <div className="mt-5 pt-4 border-t border-hairline grid grid-cols-3 sm:grid-cols-6 gap-3">
            {chartData.map((item) => (
              <div key={item.name} className="min-w-0">
                <div className="text-[12px] text-ink-muted truncate">{item.name}</div>
                <div
                  className={`font-mono text-[14px] font-medium tabular-nums mt-0.5 ${
                    item.name === peakMetricKey ? "text-accent" : "text-ink"
                  }`}
                >
                  {item.score > 0 ? `${item.score.toFixed(1)}%` : "—"}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right 1/3: Recent Evaluations Ranked List */}
        <section className="surface-card p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-[15px] font-medium text-ink">Recent runs</h2>
            <button
              type="button"
              onClick={() => onNavigate("evaluations")}
              className="text-[12px] text-ink-muted hover:text-ink transition-colors"
            >
              View all
            </button>
          </div>

          {recentRuns.length > 0 ? (
            <div className="divide-y divide-hairline flex-1">
              {recentRuns.map((run: any) => {
                const rawScore = run.aggregate_scores?.overall_judge_score;
                const numericScore =
                  rawScore !== undefined && rawScore !== null ? Number(rawScore) : null;
                return (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => onNavigate("evaluations")}
                    className="w-full py-3 first:pt-1 last:pb-1 text-left flex items-center justify-between gap-3 hover:opacity-85 transition-opacity"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-ink truncate">
                        {run.name}
                      </div>
                      <div className="text-[12px] font-mono tabular-nums text-ink-muted mt-0.5">
                        {run.total_queries} queries
                        {run.duration_ms ? ` · ${(run.duration_ms / 1000).toFixed(1)}s` : " · Running"}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono text-[14px] font-medium tabular-nums ${
                          numericScore !== null && numericScore >= 75
                            ? "text-accent"
                            : "text-ink"
                        }`}
                      >
                        {formatScore(rawScore)}
                      </div>
                      <div className="text-[11px] text-ink-muted">Judge</div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 min-h-[200px] flex flex-col items-center justify-center text-center py-8">
              <div className="text-[13px] text-ink-secondary">No evaluation runs yet</div>
              <p className="text-[12px] text-ink-muted mt-1">
                Start a run in Evaluations to compare pipelines
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Recent Documents Table */}
      <section className="surface-card overflow-hidden">
        <div className="px-6 py-4 border-b border-hairline flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-medium text-ink">Recent documents</h2>
          <button
            type="button"
            onClick={() => onNavigate("documents")}
            className="text-[12px] text-ink-muted hover:text-ink transition-colors font-mono tabular-nums"
          >
            View all ({metrics.total_documents})
          </button>
        </div>

        {recentDocs.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-hairline text-[12px] font-normal text-ink-muted">
                  <th className="py-2.5 px-6 font-normal">Name</th>
                  <th className="py-2.5 px-4 font-normal">Format</th>
                  <th className="py-2.5 px-4 font-normal text-right">Size</th>
                  <th className="py-2.5 px-6 font-normal text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-[13px]">
                {recentDocs.map((doc: any) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-raised/50 transition-colors duration-150"
                  >
                    <td className="py-3 px-6 text-ink font-medium">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.5} />
                        <span className="truncate max-w-md">{doc.file_name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] text-ink-muted">
                      {String(doc.file_type || "").toLowerCase()}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] tabular-nums text-ink-secondary text-right">
                      {formatFileSize(doc.file_size)}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <span
                        className={`status-pill ${
                          doc.status === "Ready"
                            ? "status-pill-positive"
                            : doc.status === "Failed"
                            ? "status-pill-negative"
                            : ""
                        }`}
                      >
                        {doc.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <div className="text-[14px] font-medium text-ink">No documents indexed</div>
            <p className="text-[13px] text-ink-muted mt-1">
              Upload PDFs, Word files, Markdown, or CSVs to build the retrieval corpus
            </p>
            <button
              type="button"
              onClick={() => onNavigate("documents")}
              className="btn-secondary mt-4"
            >
              Upload documents
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
