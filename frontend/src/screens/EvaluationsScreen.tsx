import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Play,
  CheckCircle2,
  Filter,
  Clock,
  RefreshCw,
  AlertCircle,
  X,
} from "lucide-react";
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
import {
  EvaluationRun,
  PipelineConfig,
  EvaluationDataset,
  QueryEvaluationResult,
} from "../types";

const RETRIEVAL_FIELDS = [
  { name: "Precision@K", short: "P@K", key: "precision_at_k" },
  { name: "Recall@K", short: "R@K", key: "recall_at_k" },
  { name: "F1@K", short: "F1@K", key: "f1_at_k" },
  { name: "Hit Rate@K", short: "Hit@K", key: "hit_rate_at_k" },
  { name: "MRR", short: "MRR", key: "mrr" },
  { name: "MAP@K", short: "MAP@K", key: "map_at_k" },
  { name: "nDCG@K", short: "nDCG", key: "ndcg_at_k" },
  { name: "R-Precision", short: "R-Prec", key: "r_precision" },
  { name: "Context Precision", short: "Ctx P", key: "context_precision" },
  { name: "Context Recall", short: "Ctx R", key: "context_recall" },
];

const JUDGE_CRITERIA = [
  { name: "Correctness", key: "correctness" },
  { name: "Completeness", key: "completeness" },
  { name: "Faithfulness", key: "faithfulness" },
  { name: "Groundedness", key: "groundedness" },
  { name: "Answer relevance", key: "answer_relevance" },
  { name: "Citation correctness", key: "citation_correctness" },
  { name: "Citation coverage", key: "citation_coverage" },
  { name: "Coherence", key: "coherence" },
  { name: "Conciseness", key: "conciseness" },
  { name: "Abstention quality", key: "abstention_quality" },
  { name: "Safety", key: "safety" },
];

export const EvaluationsScreen: React.FC = () => {
  const [pipelines, setPipelines] = useState<PipelineConfig[]>([]);
  const [datasets, setDatasets] = useState<EvaluationDataset[]>([]);
  const [runs, setRuns] = useState<EvaluationRun[]>([]);

  const [selectedPipelineId, setSelectedPipelineId] = useState("");
  const [selectedDatasetId, setSelectedDatasetId] = useState("");
  const [retrievalK, setRetrievalK] = useState(5);
  const [runningEval, setRunningEval] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [evalProgress, setEvalProgress] = useState(0);
  const [evalElapsedSec, setEvalElapsedSec] = useState(0);
  const [evalEstRemainingSec, setEvalEstRemainingSec] = useState(0);
  const [evalCurrentQuery, setEvalCurrentQuery] = useState(1);
  const [evalStageText, setEvalStageText] = useState("");
  const [evalDone, setEvalDone] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeRunDetails, setActiveRunDetails] = useState<any>(null);
  const [runQueryResults, setRunQueryResults] = useState<QueryEvaluationResult[]>([]);
  const [filterFailureTag, setFilterFailureTag] = useState<string>("all");

  useEffect(() => {
    loadData();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const loadData = async () => {
    try {
      const [pList, dList, rList] = await Promise.all([
        api.getPipelines(),
        api.getDatasets(),
        api.getEvaluationRuns(),
      ]);
      setPipelines(pList);
      setDatasets(dList);
      setRuns(rList);
      if (pList.length > 0 && !selectedPipelineId) setSelectedPipelineId(pList[0].id);
      if (dList.length > 0 && !selectedDatasetId) setSelectedDatasetId(dList[0].id);
      if (rList.length > 0 && !activeRunId) {
        selectRun(rList[0].id);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const selectRun = async (runId: string) => {
    setActiveRunId(runId);
    try {
      const [runData, resultsData] = await Promise.all([
        api.getEvaluationRun(runId),
        api.getRunResults(runId),
      ]);
      setActiveRunDetails(runData);
      setRunQueryResults(resultsData.results || []);
    } catch (e) {
      console.error(e);
    }
  };

  const selectedDataset = datasets.find((d) => d.id === selectedDatasetId);
  const selectedPipeline = pipelines.find((p) => p.id === selectedPipelineId);
  const totalQuestions = selectedDataset?.example_count || 10;

  const avgSecPerQuery = useMemo(() => {
    const completedRuns = runs.filter(
      (r) => r.status === "completed" && (r.duration_ms || 0) > 0 && (r.total_queries || 0) > 0
    );
    if (completedRuns.length > 0) {
      const totalMs = completedRuns.reduce((sum, r) => sum + r.duration_ms, 0);
      const totalQ = completedRuns.reduce((sum, r) => sum + r.total_queries, 0);
      if (totalQ > 0) {
        return Math.max(3, Math.round(totalMs / totalQ / 1000));
      }
    }
    return 15;
  }, [runs]);

  const estimatedTotalSec = totalQuestions * avgSecPerQuery;

  const formatDuration = (totalSec: number) => {
    if (totalSec <= 0) return "0s";
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    return mins > 0 ? `${mins}m ${secs.toString().padStart(2, "0")}s` : `${secs}s`;
  };

  const formatClock = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const handleStartRun = async () => {
    if (!selectedPipelineId || !selectedDatasetId) {
      setErrorMsg("Select both a pipeline and an evaluation dataset");
      return;
    }

    setErrorMsg(null);
    if (timerRef.current) clearInterval(timerRef.current);

    setRunningEval(true);
    setEvalDone(false);
    setEvalProgress(3);
    setEvalElapsedSec(0);
    setEvalEstRemainingSec(estimatedTotalSec);
    setEvalCurrentQuery(1);
    setEvalStageText("Initializing runner and loading embeddings");

    const startTime = Date.now();
    timerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      setEvalElapsedSec(elapsed);
      setEvalEstRemainingSec(Math.max(0, Math.ceil(estimatedTotalSec - elapsed)));

      const currentQ = Math.min(
        totalQuestions,
        Math.floor(elapsed / Math.max(1, avgSecPerQuery)) + 1
      );
      setEvalCurrentQuery(currentQ);

      const ratio = (elapsed % Math.max(1, avgSecPerQuery)) / Math.max(1, avgSecPerQuery);
      if (ratio < 0.18) {
        setEvalStageText(`Query ${currentQ}/${totalQuestions}: retrieving top-${retrievalK} chunks`);
      } else if (ratio < 0.55) {
        setEvalStageText(`Query ${currentQ}/${totalQuestions}: generating answer and citations`);
      } else {
        setEvalStageText(`Query ${currentQ}/${totalQuestions}: scoring 11 judge criteria`);
      }

      const timeRatio = elapsed / Math.max(1, estimatedTotalSec);
      const calculatedProgress =
        timeRatio > 1
          ? 92 + (1 - Math.exp(-(elapsed - estimatedTotalSec) / 20)) * 6
          : timeRatio * 92;
      setEvalProgress(Math.min(98, Math.max(3, calculatedProgress)));
    }, 250);

    try {
      const res = await api.startEvaluationRun({
        pipeline_id: selectedPipelineId,
        dataset_id: selectedDatasetId,
        retrieval_k: retrievalK,
      });

      if (timerRef.current) clearInterval(timerRef.current);
      setEvalProgress(100);
      setEvalEstRemainingSec(0);
      setEvalStageText("Completed. Loading aggregate scores");
      setEvalDone(true);

      await loadData();
      await selectRun(res.id);

      setTimeout(() => {
        setRunningEval(false);
        setEvalDone(false);
      }, 1000);
    } catch (e: any) {
      if (timerRef.current) clearInterval(timerRef.current);
      setRunningEval(false);
      setEvalDone(false);
      setErrorMsg(e.message || "Evaluation run failed");
    }
  };

  const retrievalScores = activeRunDetails?.aggregate_scores?.retrieval || {};
  const judgeScores = activeRunDetails?.aggregate_scores?.judge || {};
  const overallJudge = Number(activeRunDetails?.aggregate_scores?.overall_judge_score ?? 0);

  const retrievalChartData = useMemo(
    () =>
      RETRIEVAL_FIELDS.map((m) => ({
        name: m.short,
        fullLabel: m.name,
        score: Number(retrievalScores[m.key] ?? 0),
      })),
    [retrievalScores]
  );

  const topMetric = useMemo(() => {
    const nonZero = retrievalChartData.filter((d) => d.score > 0);
    if (nonZero.length === 0) return null;
    return nonZero.reduce((best, cur) => (cur.score > best.score ? cur : best), nonZero[0]).name;
  }, [retrievalChartData]);

  const filteredQueryResults = runQueryResults.filter((q) => {
    if (filterFailureTag === "all") return true;
    return q.failure_tags.includes(filterFailureTag);
  });

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto space-y-6 animate-enter">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-ink">
          Evaluations
        </h1>
        <p className="text-[14px] text-ink-secondary">
          Run repeatable benchmarks across 10 retrieval metrics and 11 LLM judge criteria
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg border bg-[var(--semantic-negative-soft)] border-[var(--semantic-negative-border)] text-negative text-[13px] flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss">
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Run Launcher */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-[14px] font-medium text-ink">New benchmark run</h2>
          <span className="font-mono text-[12px] tabular-nums text-ink-muted">
            Est. {formatDuration(estimatedTotalSec)} · ~{avgSecPerQuery}s/query
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div className="space-y-1.5">
            <label htmlFor="eval-pipeline" className="text-[12px] text-ink-secondary block">
              Pipeline
            </label>
            <select
              id="eval-pipeline"
              value={selectedPipelineId}
              onChange={(e) => setSelectedPipelineId(e.target.value)}
              disabled={runningEval}
              className="input-field w-full"
            >
              {pipelines.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="eval-dataset" className="text-[12px] text-ink-secondary block">
              Dataset
            </label>
            <select
              id="eval-dataset"
              value={selectedDatasetId}
              onChange={(e) => setSelectedDatasetId(e.target.value)}
              disabled={runningEval}
              className="input-field w-full"
            >
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.example_count})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="eval-k" className="text-[12px] text-ink-secondary block">
              Cutoff
            </label>
            <select
              id="eval-k"
              value={retrievalK}
              onChange={(e) => setRetrievalK(Number(e.target.value))}
              disabled={runningEval}
              className="input-field w-full font-mono"
            >
              <option value={3}>k=3 (precision)</option>
              <option value={5}>k=5 (standard)</option>
              <option value={10}>k=10 (deep)</option>
              <option value={20}>k=20 (recall)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleStartRun}
            disabled={runningEval}
            className="btn-primary w-full"
          >
            {runningEval ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                {evalDone ? "Done" : `${Math.round(evalProgress)}%`}
              </>
            ) : (
              <>
                <Play className="w-4 h-4" strokeWidth={1.5} />
                Start run
              </>
            )}
          </button>
        </div>

        {/* Clean Progress Panel */}
        {runningEval && (
          <div className="surface-raised p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-2 text-ink">
                {evalDone ? (
                  <CheckCircle2 className="w-4 h-4 text-positive shrink-0" strokeWidth={1.5} />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-accent animate-spin shrink-0" strokeWidth={1.5} />
                )}
                <span className="truncate">
                  {selectedPipeline?.name} → {selectedDataset?.name}
                </span>
              </div>
              <div className="flex items-center gap-3 font-mono tabular-nums text-ink-muted shrink-0">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                  {formatClock(evalElapsedSec)}
                </span>
                <span>·</span>
                <span>{evalDone ? "0s left" : `~${formatDuration(evalEstRemainingSec)} left`}</span>
              </div>
            </div>

            <div className="w-full h-1.5 rounded-full bg-surface border border-hairline overflow-hidden">
              <div
                className={`h-full rounded-full transition-[transform,width] duration-300 ease-out ${
                  evalDone ? "bg-positive" : "bg-accent"
                }`}
                style={{ width: `${Math.min(100, Math.max(3, evalProgress))}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[12px] text-ink-muted">
              <span className="truncate">{evalStageText}</span>
              <span className="font-mono tabular-nums shrink-0">
                {evalCurrentQuery}/{totalQuestions}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Run Results */}
      {activeRunDetails && (
        <div className="space-y-6">
          {/* Selected Run Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-hairline">
            <div>
              <div className="text-[12px] text-ink-muted">Selected run</div>
              <div className="text-[16px] font-medium text-ink mt-0.5">
                {activeRunDetails.name}
              </div>
            </div>
            <select
              value={activeRunId || ""}
              onChange={(e) => selectRun(e.target.value)}
              className="input-field font-mono text-[12px] sm:min-w-[260px]"
              aria-label="Select evaluation run"
            >
              {runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          {/* Asymmetric Grid: 2/3 Retrieval BarChart + 1/3 Judge Ranked List */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="surface-card p-6 lg:col-span-2 flex flex-col">
              <div className="flex items-start justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-[15px] font-medium text-ink">Retrieval metrics</h2>
                  <p className="text-[13px] text-ink-muted mt-0.5">
                    Candidate ranking accuracy against labeled gold passages
                  </p>
                </div>
                <span className="citation-tag shrink-0">
                  k={activeRunDetails.retrieval_k ?? retrievalK}
                </span>
              </div>

              <div className="w-full h-[290px] min-h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={retrievalChartData}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    barCategoryGap="20%"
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
                        fontSize: 11,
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
                    <Bar dataKey="score" radius={[5, 5, 0, 0]} maxBarSize={44}>
                      {retrievalChartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={
                            entry.name === topMetric
                              ? "var(--accent)"
                              : "var(--chart-neutral)"
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-5 pt-4 border-t border-hairline grid grid-cols-2 sm:grid-cols-5 gap-3">
                {retrievalChartData.map((m) => (
                  <div key={m.name} className="min-w-0">
                    <div className="text-[11px] text-ink-muted truncate" title={m.fullLabel}>
                      {m.fullLabel}
                    </div>
                    <div
                      className={`font-mono text-[13px] font-medium tabular-nums mt-0.5 ${
                        m.name === topMetric ? "text-accent" : "text-ink"
                      }`}
                    >
                      {m.score.toFixed(1)}%
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Right 1/3: Judge Criteria List */}
            <section className="surface-card p-6 flex flex-col">
              <div className="flex items-start justify-between gap-2 pb-4 border-b border-hairline">
                <div>
                  <h2 className="text-[15px] font-medium text-ink">Judge rubric</h2>
                  <p className="text-[12px] text-ink-muted mt-0.5">Normalized 0–100 scale</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-[24px] font-medium leading-none tabular-nums text-accent">
                    {overallJudge.toFixed(1)}%
                  </div>
                  <div className="text-[11px] text-ink-muted mt-1">Composite</div>
                </div>
              </div>

              <div className="mt-4 space-y-3 flex-1">
                {JUDGE_CRITERIA.map((crit) => {
                  const val = Number(judgeScores[crit.key] ?? 0);
                  return (
                    <div key={crit.key} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="text-ink-secondary">{crit.name}</span>
                        <span className="font-mono tabular-nums text-ink font-medium">
                          {val.toFixed(0)}%
                        </span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-raised overflow-hidden">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${Math.min(100, Math.max(0, val))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Query Diagnostics */}
          <section className="surface-card overflow-hidden">
            <div className="px-6 py-4 border-b border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-[15px] font-medium text-ink">
                Query diagnostics{" "}
                <span className="font-mono text-[12px] text-ink-muted tabular-nums ml-1">
                  {filteredQueryResults.length}
                </span>
              </h2>

              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-ink-muted" strokeWidth={1.5} />
                <select
                  value={filterFailureTag}
                  onChange={(e) => setFilterFailureTag(e.target.value)}
                  className="input-field !h-8 !px-2.5 text-[12px]"
                  aria-label="Filter failure tags"
                >
                  <option value="all">All queries</option>
                  <option value="low_retrieval_recall">Low retrieval recall</option>
                  <option value="noisy_retrieval">Noisy retrieval</option>
                  <option value="hallucination_unfaithful">Hallucination / unfaithful</option>
                  <option value="invalid_citation_hallucination">Invalid citation</option>
                  <option value="failed_abstention">Failed abstention</option>
                </select>
              </div>
            </div>

            {filteredQueryResults.length > 0 ? (
              <div className="divide-y divide-hairline">
                {filteredQueryResults.map((q) => (
                  <div key={q.id} className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <span className="text-[14px] font-medium text-ink">{q.query}</span>
                      <span className="font-mono text-[12px] tabular-nums text-ink-muted shrink-0">
                        {q.latency_ms}ms
                      </span>
                    </div>

                    <div className="surface-raised p-3.5 font-mono text-[12px] text-ink-secondary whitespace-pre-wrap leading-relaxed">
                      {q.generated_answer}
                    </div>

                    {q.failure_tags && q.failure_tags.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {q.failure_tags.map((tag) => (
                          <span key={tag} className="status-pill status-pill-negative">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-[13px] text-ink-muted">
                No queries match this filter
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
