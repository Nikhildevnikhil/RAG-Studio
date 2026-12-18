import React, { useState, useEffect, useRef } from "react";
import {
  Database,
  Download,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  FileCheck,
  ChevronDown,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { api, API_BASE } from "../services/api";
import { EvaluationDataset, EvaluationExample } from "../types";

export const DatasetStudioScreen: React.FC = () => {
  const [datasets, setDatasets] = useState<EvaluationDataset[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>("");
  const [currentDataset, setCurrentDataset] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notification, setNotification] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedForDelete, setSelectedForDelete] = useState<string[]>([]);
  const [showBatchDeleteModal, setShowBatchDeleteModal] = useState(false);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [showGenModal, setShowGenModal] = useState(false);
  const [genName, setGenName] = useState("Handbook Eval Suite v1");
  const [numQuestions, setNumQuestions] = useState(6);
  const [difficulty, setDifficulty] = useState("medium");
  const [includeUnanswerable, setIncludeUnanswerable] = useState(true);
  const [generating, setGenerating] = useState(false);

  const showNotification = (type: "success" | "error", text: string) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  };

  useEffect(() => {
    loadDatasets();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleSelectForDelete = (id: string) => {
    setSelectedForDelete((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedForDelete.length === datasets.length) {
      setSelectedForDelete([]);
    } else {
      setSelectedForDelete(datasets.map((d) => d.id));
    }
  };

  const handleBatchDelete = async () => {
    if (selectedForDelete.length === 0) return;
    try {
      setBatchDeleting(true);
      await api.batchDeleteDatasets(selectedForDelete);
      showNotification("success", `Deleted ${selectedForDelete.length} datasets`);
      setShowBatchDeleteModal(false);
      setSelectedForDelete([]);
      setDropdownOpen(false);

      const list = await api.getDatasets();
      setDatasets(list);
      if (list.length > 0) {
        setSelectedDatasetId(list[0].id);
        await loadDatasetDetails(list[0].id);
      } else {
        setSelectedDatasetId("");
        setCurrentDataset(null);
      }
    } catch (e: any) {
      console.error(e);
      showNotification("error", e.message || "Failed to delete datasets");
    } finally {
      setBatchDeleting(false);
    }
  };

  const loadDatasets = async () => {
    try {
      setLoading(true);
      const list = await api.getDatasets();
      setDatasets(list);
      if (list.length > 0 && !selectedDatasetId) {
        setSelectedDatasetId(list[0].id);
        loadDatasetDetails(list[0].id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const loadDatasetDetails = async (id: string) => {
    try {
      const ds = await api.getDataset(id);
      setCurrentDataset(ds);
    } catch (e) {
      console.error(e);
    }
  };

  const handleGenerate = async () => {
    try {
      setGenerating(true);
      const res = await api.generateSyntheticDataset({
        name: genName,
        num_questions: numQuestions,
        difficulty,
        include_unanswerable: includeUnanswerable,
      });
      setShowGenModal(false);
      await loadDatasets();
      setSelectedDatasetId(res.dataset_id);
      await loadDatasetDetails(res.dataset_id);
      showNotification("success", `Generated "${genName}"`);
    } catch (e: any) {
      showNotification("error", e.message || "Failed to generate dataset");
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = async () => {
    if (!selectedDatasetId) return;
    try {
      await api.approveDataset(selectedDatasetId);
      await loadDatasetDetails(selectedDatasetId);
      await loadDatasets();
      showNotification("success", "Dataset version approved");
    } catch (e: any) {
      console.error(e);
      showNotification("error", e.message || "Failed to approve dataset");
    }
  };

  const handleDeleteDataset = async () => {
    if (!selectedDatasetId || !currentDataset) return;
    try {
      setDeleting(true);
      await api.deleteDataset(selectedDatasetId);
      showNotification("success", `Deleted "${currentDataset.name}"`);
      setShowDeleteModal(false);

      const list = await api.getDatasets();
      setDatasets(list);
      if (list.length > 0) {
        setSelectedDatasetId(list[0].id);
        await loadDatasetDetails(list[0].id);
      } else {
        setSelectedDatasetId("");
        setCurrentDataset(null);
      }
    } catch (e: any) {
      console.error(e);
      showNotification("error", e.message || "Failed to delete dataset");
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = (format: "json" | "csv") => {
    if (!selectedDatasetId) return;
    window.open(`${API_BASE}/datasets/${selectedDatasetId}/export?format=${format}`);
  };

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto space-y-6 animate-enter">
      {/* Inline Notification */}
      {notification && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg text-[13px] flex items-center justify-between gap-3 border ${
            notification.type === "success"
              ? "bg-[var(--semantic-positive-soft)] border-[var(--semantic-positive-border)] text-positive"
              : "bg-[var(--semantic-negative-soft)] border-[var(--semantic-negative-border)] text-negative"
          }`}
        >
          <span>{notification.text}</span>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="p-1 rounded hover:opacity-75 transition-opacity"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-ink">
            Datasets
          </h1>
          <p className="text-[14px] text-ink-secondary">
            Build grounded Q&A suites, inspect gold passages, and export benchmarks
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => handleExport("json")}
            disabled={!currentDataset}
            className="btn-secondary"
          >
            <Download className="w-4 h-4 text-ink-muted" strokeWidth={1.5} />
            JSON
          </button>
          <button
            type="button"
            onClick={() => handleExport("csv")}
            disabled={!currentDataset}
            className="btn-secondary"
          >
            <Download className="w-4 h-4 text-ink-muted" strokeWidth={1.5} />
            CSV
          </button>
          <button
            type="button"
            onClick={() => setShowGenModal(true)}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            New dataset
          </button>
        </div>
      </div>

      {/* Active Dataset Selector Bar */}
      <div className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Database className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.5} />
          <div className="min-w-0 flex-1">
            <div className="text-[12px] text-ink-muted mb-1">Active dataset</div>
            <div className="flex items-center gap-2 relative" ref={dropdownRef}>
              {datasets.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setDropdownOpen((prev) => !prev)}
                    className="input-field flex items-center justify-between gap-3 w-full sm:w-auto sm:min-w-[260px] max-w-[380px] text-left"
                  >
                    <span className="truncate font-medium">
                      {currentDataset?.name
                        ? `${currentDataset.name} (${currentDataset.example_count || currentDataset.examples?.length || 0})`
                        : "Select dataset"}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-ink-muted shrink-0 transition-transform duration-150 ${
                        dropdownOpen ? "rotate-180" : ""
                      }`}
                      strokeWidth={1.5}
                    />
                  </button>

                  {dropdownOpen && (
                    <div className="absolute left-0 top-full mt-2 w-80 sm:w-96 popover-panel z-50 overflow-hidden divide-y divide-hairline animate-fade-in">
                      <div className="px-3 py-2.5 bg-raised/50 flex items-center justify-between gap-2 text-[12px]">
                        <label className="flex items-center gap-2 cursor-pointer select-none text-ink-secondary hover:text-ink">
                          <input
                            type="checkbox"
                            checked={datasets.length > 0 && selectedForDelete.length === datasets.length}
                            onChange={handleSelectAll}
                            className="w-3.5 h-3.5 rounded cursor-pointer"
                          />
                          <span>
                            {selectedForDelete.length === datasets.length
                              ? "Deselect all"
                              : `Select all (${datasets.length})`}
                          </span>
                        </label>
                        {selectedForDelete.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowBatchDeleteModal(true)}
                            className="btn-danger !h-7 !px-2.5 !text-[12px]"
                          >
                            Delete ({selectedForDelete.length})
                          </button>
                        )}
                      </div>

                      <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                        {datasets.map((d) => {
                          const isCurrent = d.id === selectedDatasetId;
                          const isChecked = selectedForDelete.includes(d.id);
                          return (
                            <div
                              key={d.id}
                              onClick={() => {
                                setSelectedDatasetId(d.id);
                                loadDatasetDetails(d.id);
                                setDropdownOpen(false);
                              }}
                              className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                                isCurrent
                                  ? "bg-raised text-ink"
                                  : "hover:bg-raised/60 text-ink-secondary"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    e.stopPropagation();
                                    toggleSelectForDelete(d.id);
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-3.5 h-3.5 rounded cursor-pointer shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[13px] font-medium truncate text-ink">
                                      {d.name}
                                    </span>
                                    {isCurrent && (
                                      <span className="citation-tag shrink-0">Active</span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-mono tabular-nums text-ink-muted mt-0.5">
                                    {d.example_count} questions · {d.is_approved ? "Approved" : "Draft"}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedDatasetId(d.id);
                                  loadDatasetDetails(d.id);
                                  setShowDeleteModal(true);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md text-ink-muted hover:text-negative hover:bg-[var(--semantic-negative-soft)] transition-opacity shrink-0"
                                aria-label={`Delete ${d.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <span className="text-[13px] text-ink-muted">
                  {loading ? "Loading..." : "No datasets yet"}
                </span>
              )}
            </div>
          </div>
        </div>

        {currentDataset && (
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <span
              className={`status-pill ${
                currentDataset.is_approved ? "status-pill-positive" : "status-pill-warning"
              }`}
            >
              {currentDataset.is_approved ? (
                <>
                  <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} />
                  Approved
                </>
              ) : (
                "Draft"
              )}
            </span>

            {!currentDataset.is_approved && (
              <button type="button" onClick={handleApprove} className="btn-secondary !h-8 !px-3">
                <FileCheck className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.5} />
                Approve
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-ink-muted hover:text-negative hover:bg-[var(--semantic-negative-soft)] transition-colors"
              title="Delete dataset"
              aria-label="Delete dataset"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>

      {/* Examples Table */}
      <div className="surface-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-2">
          <h2 className="text-[14px] font-medium text-ink">
            Examples{" "}
            <span className="font-mono text-[12px] text-ink-muted tabular-nums ml-1">
              {currentDataset?.examples?.length || 0}
            </span>
          </h2>
          <span className="text-[12px] text-ink-muted">Gold passages and reference answers</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-hairline text-[12px] text-ink-muted">
                <th className="py-2.5 px-5 font-normal">Type</th>
                <th className="py-2.5 px-4 font-normal">Question</th>
                <th className="py-2.5 px-4 font-normal">Reference answer</th>
                <th className="py-2.5 px-4 font-normal">Difficulty</th>
                <th className="py-2.5 px-4 font-normal">Passage</th>
                <th className="py-2.5 px-5 font-normal text-right">Answerable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-[13px]">
              {currentDataset?.examples?.map((ex: EvaluationExample) => (
                <tr key={ex.id} className="hover:bg-raised/40 transition-colors duration-150">
                  <td className="py-3 px-5">
                    <span className="status-pill">{ex.question_type}</span>
                  </td>
                  <td className="py-3 px-4 font-medium text-ink max-w-sm">
                    {ex.question}
                  </td>
                  <td className="py-3 px-4 text-ink-secondary font-mono text-[12px] max-w-xs truncate">
                    {ex.reference_answer}
                  </td>
                  <td className="py-3 px-4 font-mono text-[12px] text-ink-muted">
                    {ex.difficulty}
                  </td>
                  <td className="py-3 px-4 font-mono text-[12px] text-accent truncate max-w-[140px]">
                    {ex.relevant_chunk_ids?.[0] || "—"}
                  </td>
                  <td className="py-3 px-5 text-right">
                    <span
                      className={`status-pill ${
                        ex.answerable ? "status-pill-positive" : "status-pill-warning"
                      }`}
                    >
                      {ex.answerable ? "Yes" : "Abstention"}
                    </span>
                  </td>
                </tr>
              ))}
              {(!currentDataset?.examples || currentDataset.examples.length === 0) && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[13px] text-ink-muted">
                    No examples in this dataset. Create a dataset to synthesize questions
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Synthesis Modal */}
      {showGenModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-lg popover-panel p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <h2 className="text-[16px] font-medium text-ink">New synthetic dataset</h2>
              <button
                type="button"
                onClick={() => setShowGenModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-raised transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="ds-name" className="text-[13px] text-ink-secondary block">
                  Name
                </label>
                <input
                  id="ds-name"
                  type="text"
                  value={genName}
                  onChange={(e) => setGenName(e.target.value)}
                  className="input-field w-full"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="ds-count" className="text-[13px] text-ink-secondary block">
                    Questions
                  </label>
                  <input
                    id="ds-count"
                    type="number"
                    min="2"
                    max="30"
                    value={numQuestions}
                    onChange={(e) => setNumQuestions(Number(e.target.value))}
                    className="input-field w-full font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ds-diff" className="text-[13px] text-ink-secondary block">
                    Difficulty
                  </label>
                  <select
                    id="ds-diff"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value)}
                    className="input-field w-full"
                  >
                    <option value="easy">Easy (direct lookup)</option>
                    <option value="medium">Medium (synthesis)</option>
                    <option value="hard">Hard (multi-hop)</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 text-[13px] text-ink-secondary cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeUnanswerable}
                  onChange={(e) => setIncludeUnanswerable(e.target.checked)}
                  className="w-4 h-4 rounded cursor-pointer"
                />
                <span>Include unanswerable questions for abstention checks</span>
              </label>
            </div>

            <div className="pt-4 border-t border-hairline flex justify-end gap-2">
              <button type="button" onClick={() => setShowGenModal(false)} className="btn-secondary">
                Cancel
              </button>
              <button type="button" onClick={handleGenerate} disabled={generating} className="btn-primary">
                {generating ? "Generating..." : "Generate dataset"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Delete Modal */}
      {showDeleteModal && currentDataset && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-md popover-panel p-6 space-y-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-negative shrink-0 mt-0.5" strokeWidth={1.5} />
              <div className="space-y-1">
                <h2 className="text-[16px] font-medium text-ink">Delete dataset</h2>
                <p className="text-[13px] text-ink-secondary leading-relaxed">
                  Permanently remove <span className="font-mono text-ink">{currentDataset.name}</span>, all{" "}
                  <span className="font-mono tabular-nums text-ink">
                    {currentDataset.examples?.length || currentDataset.example_count || 0}
                  </span>{" "}
                  questions, and linked evaluation runs.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button type="button" onClick={() => setShowDeleteModal(false)} disabled={deleting} className="btn-secondary">
                Cancel
              </button>
              <button type="button" onClick={handleDeleteDataset} disabled={deleting} className="btn-danger">
                {deleting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                    Deleting...
                  </>
                ) : (
                  "Delete dataset"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Delete Modal */}
      {showBatchDeleteModal && selectedForDelete.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-md popover-panel p-6 space-y-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-negative shrink-0 mt-0.5" strokeWidth={1.5} />
              <div className="space-y-1">
                <h2 className="text-[16px] font-medium text-ink">
                  Delete {selectedForDelete.length} datasets
                </h2>
                <p className="text-[13px] text-ink-secondary leading-relaxed">
                  This removes all selected questions and their linked evaluation runs.
                </p>
              </div>
            </div>

            <div className="max-h-32 overflow-y-auto space-y-1.5 p-3 surface-raised">
              {datasets
                .filter((d) => selectedForDelete.includes(d.id))
                .map((d) => (
                  <div key={d.id} className="text-[12px] flex items-center justify-between gap-2 font-mono">
                    <span className="truncate text-ink">{d.name}</span>
                    <span className="text-ink-muted tabular-nums shrink-0">{d.example_count}</span>
                  </div>
                ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button type="button" onClick={() => setShowBatchDeleteModal(false)} disabled={batchDeleting} className="btn-secondary">
                Cancel
              </button>
              <button type="button" onClick={handleBatchDelete} disabled={batchDeleting} className="btn-danger">
                {batchDeleting ? "Deleting..." : `Delete ${selectedForDelete.length} datasets`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
