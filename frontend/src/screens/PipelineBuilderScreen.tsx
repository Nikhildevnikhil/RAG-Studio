import React, { useState, useEffect, useRef } from "react";
import {
  CheckCircle2,
  RefreshCw,
  Trash2,
  Plus,
  AlertTriangle,
  Copy,
  Edit3,
  X,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { api } from "../services/api";
import { ChunkStats, PipelineConfig } from "../types";

const STEPS = [
  { step: 1, label: "Chunking" },
  { step: 2, label: "Embeddings" },
  { step: 3, label: "Vector index" },
  { step: 4, label: "Retrieval" },
  { step: 5, label: "Generator" },
];

export const PipelineBuilderScreen: React.FC = () => {
  const [pipelines, setPipelines] = useState<PipelineConfig[]>([]);
  const [selectedPipelineId, setSelectedPipelineId] = useState<string | null>(null);
  const [embeddingCatalog, setEmbeddingCatalog] = useState<any[]>([]);
  const [generationCatalog, setGenerationCatalog] = useState<any[]>([]);

  const builderSectionRef = useRef<HTMLDivElement>(null);
  const [activeStep, setActiveStep] = useState<number>(1);
  const [name, setName] = useState("Production Semantic Pipeline");
  const [description, setDescription] = useState("Configured for precision technical search");

  // 1. Chunking
  const [chunkingStrategy, setChunkingStrategy] = useState("recursive_character");
  const [chunkSize, setChunkSize] = useState(500);
  const [chunkOverlap, setChunkOverlap] = useState(50);
  const [separators, setSeparators] = useState("\\n\\n,\\n, ,");
  const [chunkStats, setChunkStats] = useState<ChunkStats | null>(null);
  const [previewingChunks, setPreviewingChunks] = useState(false);

  // 2. Embedding
  const [embeddingModel, setEmbeddingModel] = useState("BAAI/bge-small-en-v1.5");
  const [embeddingDimension, setEmbeddingDimension] = useState(384);
  const [onlyAvailableModels, setOnlyAvailableModels] = useState(true);

  // 3. Vector DB & Retrieval
  const [vectorStore, setVectorStore] = useState("chroma");
  const [retrievalMode, setRetrievalMode] = useState("dense");
  const [topK, setTopK] = useState(5);
  const [similarityThreshold, setSimilarityThreshold] = useState(0.0);
  const [mmrDiversity, setMmrDiversity] = useState(0.5);

  // 4. Generation
  const [generationModel, setGenerationModel] = useState("HuggingFaceH4/zephyr-7b-beta");
  const [temperature, setTemperature] = useState(0.2);
  const [systemPrompt, setSystemPrompt] = useState(
    "You are an expert RAG research assistant. Answer questions using only the provided retrieved contexts and format all factual statements with source citations [1], [2], etc."
  );

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Creation / Naming Prompt Modal state
  const [namePromptOpen, setNamePromptOpen] = useState(false);
  const [pendingSaveAsNew, setPendingSaveAsNew] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [pipelineToRename, setPipelineToRename] = useState<PipelineConfig | null>(null);
  const [promptName, setPromptName] = useState("");
  const [promptDescription, setPromptDescription] = useState("");
  const [promptError, setPromptError] = useState("");

  // Deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [pipelineToDelete, setPipelineToDelete] = useState<PipelineConfig | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadMetadata();
  }, []);

  const selectPipeline = (pipe: PipelineConfig | null) => {
    if (pipe) {
      setSelectedPipelineId(pipe.id);
      setName(pipe.name || "");
      setDescription(pipe.description || "");
      setChunkingStrategy(pipe.chunking_strategy || "recursive_character");
      setChunkSize(pipe.chunk_size || 500);
      setChunkOverlap(pipe.chunk_overlap || 50);
      setSeparators(pipe.separators || "\\n\\n,\\n, ,");
      setEmbeddingModel(pipe.embedding_model || "BAAI/bge-small-en-v1.5");
      setEmbeddingDimension(pipe.embedding_dimension || 384);
      setVectorStore(pipe.vector_store || "chroma");
      setRetrievalMode(pipe.retrieval_mode || "dense");
      setTopK(pipe.top_k || 5);
      setSimilarityThreshold(pipe.similarity_threshold || 0.0);
      setMmrDiversity(pipe.mmr_diversity || 0.5);
      setGenerationModel(pipe.generation_model || "HuggingFaceH4/zephyr-7b-beta");
      setTemperature(pipe.temperature !== undefined ? pipe.temperature : 0.2);
      setSystemPrompt(
        pipe.system_prompt ||
          "You are an expert RAG research assistant. Answer questions using only the provided retrieved contexts and format all factual statements with source citations [1], [2], etc."
      );
    } else {
      setSelectedPipelineId(null);
      setName("Custom Pipeline " + (pipelines.length + 1));
      setDescription("Semantic retrieval pipeline");
      setChunkingStrategy("recursive_character");
      setChunkSize(500);
      setChunkOverlap(50);
      setSeparators("\\n\\n,\\n, ,");
      setEmbeddingModel("BAAI/bge-small-en-v1.5");
      setEmbeddingDimension(384);
      setVectorStore("chroma");
      setRetrievalMode("dense");
      setTopK(5);
      setSimilarityThreshold(0.0);
      setMmrDiversity(0.5);
      setGenerationModel("HuggingFaceH4/zephyr-7b-beta");
      setTemperature(0.2);
    }
    setSuccessMsg("");
    setErrorMsg("");
  };

  const handleStartNewPipeline = () => {
    selectPipeline(null);
    setActiveStep(1);
    setTimeout(() => {
      builderSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const loadMetadata = async (preferredId?: string) => {
    try {
      const [embeds, gens, pipes] = await Promise.all([
        api.getEmbeddingModels(false),
        api.getGenerationModels(false),
        api.getPipelines(),
      ]);
      setEmbeddingCatalog(embeds || []);
      setGenerationCatalog(gens || []);
      setPipelines(pipes || []);

      if (pipes.length > 0) {
        const target = preferredId
          ? pipes.find((p: PipelineConfig) => p.id === preferredId) || pipes[0]
          : pipes[0];
        selectPipeline(target);
      } else {
        selectPipeline(null);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handlePreviewChunks = async () => {
    try {
      setPreviewingChunks(true);
      const res = await api.previewChunks({
        chunking_strategy: chunkingStrategy,
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
        separators,
      });
      setChunkStats(res);
    } catch (e) {
      console.error(e);
    } finally {
      setPreviewingChunks(false);
    }
  };

  const activePipelineObj = pipelines.find((p) => p.id === selectedPipelineId);

  const openCreatePromptModal = (asNew = false) => {
    setIsRenaming(false);
    setPipelineToRename(null);
    setPendingSaveAsNew(asNew);
    if (asNew && selectedPipelineId) {
      setPromptName(name ? `${name} (Copy)` : "New Pipeline Copy");
      setPromptDescription(description || "");
    } else {
      setPromptName("");
      setPromptDescription("");
    }
    setPromptError("");
    setNamePromptOpen(true);
  };

  const openRenameModal = (pipe?: PipelineConfig, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const target = pipe || activePipelineObj || null;
    setPipelineToRename(target);
    setIsRenaming(true);
    setPendingSaveAsNew(false);
    setPromptName(target?.name || name || "");
    setPromptDescription(target?.description || description || "");
    setPromptError("");
    setNamePromptOpen(true);
  };

  const handleConfirmPromptSave = async () => {
    const trimmed = promptName.trim();
    if (!trimmed) {
      setPromptError("Pipeline name is required");
      return;
    }

    setPromptError("");
    setSaving(true);

    try {
      const selectedEmbed = embeddingCatalog.find((m) => m.model_id === embeddingModel);
      const selectedGen = generationCatalog.find((g) => g.model_id === generationModel);

      const payload = {
        name: trimmed,
        description: promptDescription.trim(),
        chunking_strategy: chunkingStrategy,
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
        separators,
        embedding_provider: selectedEmbed?.provider || "huggingface",
        embedding_model: embeddingModel,
        embedding_dimension: embeddingDimension,
        vector_store: vectorStore,
        retrieval_mode: retrievalMode,
        top_k: topK,
        similarity_threshold: similarityThreshold,
        mmr_diversity: mmrDiversity,
        generation_provider: selectedGen?.provider || "huggingface",
        generation_model: generationModel,
        system_prompt: systemPrompt,
        temperature,
      };

      if (isRenaming) {
        const targetId = pipelineToRename?.id || selectedPipelineId;
        if (!targetId) return;
        const updated = await api.updatePipeline(targetId, {
          name: trimmed,
          description: promptDescription.trim(),
        });
        if (selectedPipelineId === targetId) {
          setName(updated.name);
          setDescription(updated.description);
        }
        setSuccessMsg(`Renamed to "${updated.name}"`);
        setNamePromptOpen(false);
        await loadMetadata(targetId);
      } else {
        const created = await api.createPipeline(payload);
        setNamePromptOpen(false);
        setSuccessMsg(`Created and indexed "${created.name}"`);
        await loadMetadata(created.id);
      }
    } catch (e: any) {
      console.error(e);
      setPromptError(e.message || "Failed to save pipeline");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateExistingPipeline = async () => {
    if (!selectedPipelineId) return;
    try {
      setSaving(true);
      setErrorMsg("");
      setSuccessMsg("");

      const selectedEmbed = embeddingCatalog.find((m) => m.model_id === embeddingModel);
      const selectedGen = generationCatalog.find((g) => g.model_id === generationModel);

      const payload = {
        name,
        description,
        chunking_strategy: chunkingStrategy,
        chunk_size: chunkSize,
        chunk_overlap: chunkOverlap,
        separators,
        embedding_provider: selectedEmbed?.provider || "huggingface",
        embedding_model: embeddingModel,
        embedding_dimension: embeddingDimension,
        vector_store: vectorStore,
        retrieval_mode: retrievalMode,
        top_k: topK,
        similarity_threshold: similarityThreshold,
        mmr_diversity: mmrDiversity,
        generation_provider: selectedGen?.provider || "huggingface",
        generation_model: generationModel,
        system_prompt: systemPrompt,
        temperature,
      };

      const updated = await api.updatePipeline(selectedPipelineId, payload);
      await api.reindexPipeline(updated.id);
      setSuccessMsg(`Updated and re-indexed "${updated.name}"`);
      await loadMetadata(updated.id);
    } catch (e: any) {
      console.error(e);
      setErrorMsg(e.message || "Failed to update pipeline");
    } finally {
      setSaving(false);
    }
  };

  const requestDeletePipeline = (pipe: PipelineConfig, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setPipelineToDelete(pipe);
    setDeleteModalOpen(true);
  };

  const confirmDeletePipeline = async () => {
    if (!pipelineToDelete) return;
    try {
      setDeleting(true);
      await api.deletePipeline(pipelineToDelete.id);
      setSuccessMsg(`Deleted "${pipelineToDelete.name}"`);
      setDeleteModalOpen(false);

      const updatedPipes = await api.getPipelines();
      setPipelines(updatedPipes);

      if (selectedPipelineId === pipelineToDelete.id) {
        if (updatedPipes.length > 0) {
          selectPipeline(updatedPipes[0]);
        } else {
          selectPipeline(null);
        }
      }
      setPipelineToDelete(null);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to delete pipeline");
    } finally {
      setDeleting(false);
    }
  };

  const goToStep = (step: number) => {
    setActiveStep(step);
    builderSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const activeStepLabel = STEPS.find((s) => s.step === activeStep)?.label || "";

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto space-y-6 animate-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-ink">
            Pipelines
          </h1>
          <p className="text-[14px] text-ink-secondary">
            Configure chunking, embeddings, vector storage, retrieval mode, and generation
          </p>
        </div>

        <button
          type="button"
          onClick={handleStartNewPipeline}
          className="btn-primary shrink-0"
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          New pipeline
        </button>
      </div>

      {/* Status Messages */}
      {(successMsg || errorMsg) && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border flex items-center justify-between gap-3 text-[13px] ${
            errorMsg
              ? "bg-[var(--semantic-negative-soft)] border-[var(--semantic-negative-border)] text-negative"
              : "bg-[var(--semantic-positive-soft)] border-[var(--semantic-positive-border)] text-positive"
          }`}
        >
          <div className="flex items-center gap-2">
            {errorMsg ? (
              <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            )}
            <span>{errorMsg || successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSuccessMsg("");
              setErrorMsg("");
            }}
            className="p-1 rounded hover:opacity-75 transition-opacity"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Saved Pipelines Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-medium text-ink">
            Saved pipelines{" "}
            <span className="font-mono text-[12px] text-ink-muted tabular-nums ml-1">
              {pipelines.length}
            </span>
          </h2>
        </div>

        {pipelines.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pipelines.map((pipe) => {
              const isSelected = selectedPipelineId === pipe.id;
              return (
                <div
                  key={pipe.id}
                  onClick={() => selectPipeline(pipe)}
                  className={`group p-4 rounded-xl border cursor-pointer transition-[background-color,border-color] duration-150 flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "bg-accent-soft border-accent-border"
                      : "bg-surface border-hairline hover:border-hairline-strong hover:bg-raised/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[14px] font-medium text-ink truncate">
                          {pipe.name}
                        </span>
                        {isSelected && <span className="citation-tag shrink-0">Active</span>}
                      </div>
                      {pipe.description && (
                        <p className="text-[12px] text-ink-muted line-clamp-1">
                          {pipe.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => openRenameModal(pipe, e)}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-raised transition-colors"
                        title={`Rename "${pipe.name}"`}
                        aria-label={`Rename ${pipe.name}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => requestDeletePipeline(pipe, e)}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-md text-ink-muted hover:text-negative hover:bg-[var(--semantic-negative-soft)] transition-colors"
                        title={`Delete "${pipe.name}"`}
                        aria-label={`Delete ${pipe.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-mono text-ink-muted pt-2.5 border-t border-hairline tabular-nums">
                    <span className="truncate max-w-[130px]">{pipe.chunking_strategy}</span>
                    <span>·</span>
                    <span className="truncate max-w-[110px]">
                      {pipe.embedding_model.split("/").pop()}
                    </span>
                    <span className="ml-auto shrink-0">k={pipe.top_k}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="surface-card p-8 text-center">
            <p className="text-[13px] text-ink-muted">
              No saved pipelines yet. Configure the steps below and save your first pipeline
            </p>
          </div>
        )}
      </section>

      {/* Configuration Workspace */}
      <div ref={builderSectionRef} className="scroll-mt-20 space-y-5 pt-2 border-t border-hairline">
        {/* Context Row + Step Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="citation-tag shrink-0">
              {selectedPipelineId ? "Editing" : "Draft"}
            </span>
            <h2 className="text-[16px] font-medium text-ink truncate">
              {selectedPipelineId
                ? name || activePipelineObj?.name
                : name || `Custom Pipeline ${pipelines.length + 1}`}
            </h2>
            {selectedPipelineId && (
              <button
                type="button"
                onClick={() => openRenameModal()}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-raised transition-colors shrink-0"
                title="Rename pipeline"
                aria-label="Rename pipeline"
              >
                <Edit3 className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
          <div className="text-[12px] font-mono tabular-nums text-ink-muted shrink-0">
            Step {activeStep}/5 · {activeStepLabel}
          </div>
        </div>

        {/* Underline Step Tabs */}
        <div className="flex overflow-x-auto no-scrollbar border-b border-hairline gap-1">
          {STEPS.map((s) => {
            const isCurrent = activeStep === s.step;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => setActiveStep(s.step)}
                className={`relative px-3.5 py-2.5 text-[13px] whitespace-nowrap transition-colors duration-150 shrink-0 ${
                  isCurrent ? "text-ink font-medium" : "text-ink-muted hover:text-ink-secondary"
                }`}
              >
                <span className="font-mono text-[11px] mr-1.5 text-ink-muted tabular-nums">
                  {s.step}
                </span>
                {s.label}
                {isCurrent && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-accent rounded-full" />
                )}
              </button>
            );
          })}
        </div>

        {/* Step 1: Chunking */}
        {activeStep === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="surface-card p-6 space-y-5">
                <h3 className="text-[15px] font-medium text-ink">Chunking strategy</h3>

                <div className="space-y-1.5">
                  <label htmlFor="chunk-strategy" className="text-[13px] text-ink-secondary block">
                    Strategy
                  </label>
                  <select
                    id="chunk-strategy"
                    value={chunkingStrategy}
                    onChange={(e) => setChunkingStrategy(e.target.value)}
                    className="input-field w-full"
                  >
                    <option value="recursive_character">Recursive character</option>
                    <option value="fixed_size">Fixed-size window</option>
                    <option value="token_based">Token-based</option>
                    <option value="sentence_based">Sentence-based</option>
                    <option value="paragraph_based">Paragraph-based</option>
                    <option value="markdown_aware">Markdown-aware</option>
                    <option value="semantic">Semantic shifts</option>
                    <option value="parent_child">Parent-child hierarchy</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[13px]">
                      <label htmlFor="chunk-size" className="text-ink-secondary">
                        Chunk size
                      </label>
                      <span className="font-mono text-[12px] tabular-nums text-accent">
                        {chunkSize} chars
                      </span>
                    </div>
                    <input
                      id="chunk-size"
                      type="range"
                      min="100"
                      max="2000"
                      step="50"
                      value={chunkSize}
                      onChange={(e) => setChunkSize(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[13px]">
                      <label htmlFor="chunk-overlap" className="text-ink-secondary">
                        Overlap
                      </label>
                      <span className="font-mono text-[12px] tabular-nums text-accent">
                        {chunkOverlap} chars
                      </span>
                    </div>
                    <input
                      id="chunk-overlap"
                      type="range"
                      min="0"
                      max={chunkSize / 2}
                      step="10"
                      value={chunkOverlap}
                      onChange={(e) => setChunkOverlap(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="chunk-sep" className="text-[13px] text-ink-secondary block">
                    Separators
                  </label>
                  <input
                    id="chunk-sep"
                    type="text"
                    value={separators}
                    onChange={(e) => setSeparators(e.target.value)}
                    className="input-field w-full font-mono"
                  />
                  <p className="text-[12px] text-ink-muted">Comma-separated fallback order</p>
                </div>

                <button
                  type="button"
                  onClick={handlePreviewChunks}
                  disabled={previewingChunks}
                  className="btn-secondary w-full"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${previewingChunks ? "animate-spin" : ""}`}
                    strokeWidth={1.5}
                  />
                  {previewingChunks ? "Analyzing..." : "Preview chunks"}
                </button>
              </div>

              <div className="surface-card p-6 space-y-5">
                <h3 className="text-[15px] font-medium text-ink">Distribution preview</h3>

                {chunkStats ? (
                  <div className="space-y-5">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="surface-raised p-3.5">
                        <div className="text-[12px] text-ink-muted">Chunks</div>
                        <div className="font-mono text-[20px] font-medium tabular-nums text-ink mt-1">
                          {chunkStats.total_chunks.toLocaleString()}
                        </div>
                      </div>
                      <div className="surface-raised p-3.5">
                        <div className="text-[12px] text-ink-muted">Avg length</div>
                        <div className="font-mono text-[20px] font-medium tabular-nums text-accent mt-1">
                          {chunkStats.avg_length}
                        </div>
                      </div>
                      <div className="surface-raised p-3.5">
                        <div className="text-[12px] text-ink-muted">Est. tokens</div>
                        <div className="font-mono text-[20px] font-medium tabular-nums text-ink mt-1">
                          {chunkStats.estimated_tokens.toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-[12px] text-ink-muted font-mono">Sample [1]</div>
                      <div className="surface-raised p-3.5 text-[12px] font-mono text-ink-secondary leading-relaxed max-h-44 overflow-y-auto whitespace-pre-wrap">
                        {chunkStats.sample_chunks[0]?.content || "No chunks generated"}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="min-h-[200px] rounded-lg border border-dashed border-hairline flex items-center justify-center p-6 text-center text-[13px] text-ink-muted">
                    Run a preview to simulate chunking across your uploaded documents
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end pt-2">
              <button type="button" onClick={() => goToStep(2)} className="btn-primary">
                Embeddings
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Embeddings */}
        {activeStep === 2 && (
          <div className="surface-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-hairline">
              <div>
                <h3 className="text-[15px] font-medium text-ink">Embedding model</h3>
                <p className="text-[13px] text-ink-muted mt-0.5">
                  Dense vector encoder for document passages and queries
                </p>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-[13px] text-ink-secondary select-none">
                <input
                  type="checkbox"
                  checked={onlyAvailableModels}
                  onChange={(e) => setOnlyAvailableModels(e.target.checked)}
                  className="w-4 h-4 rounded cursor-pointer"
                />
                <span>Available only</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {embeddingCatalog
                .filter((m) => !onlyAvailableModels || Boolean(m.is_available))
                .map((m) => {
                  const isSelected = embeddingModel === m.model_id;
                  const isAvail = Boolean(m.is_available);
                  return (
                    <button
                      key={m.model_id}
                      type="button"
                      disabled={!isAvail}
                      onClick={() => {
                        setEmbeddingModel(m.model_id);
                        setEmbeddingDimension(m.dimension);
                      }}
                      className={`p-4 rounded-xl border text-left transition-[background-color,border-color] duration-150 ${
                        !isAvail
                          ? "opacity-45 cursor-not-allowed bg-surface border-hairline"
                          : isSelected
                          ? "bg-accent-soft border-accent-border"
                          : "bg-raised/30 border-hairline hover:border-hairline-strong hover:bg-raised/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[13px] font-medium text-ink truncate">
                          {m.name}
                        </span>
                        <span
                          className={`status-pill shrink-0 ${
                            isAvail ? "status-pill-positive" : ""
                          }`}
                        >
                          {isAvail ? "Ready" : "Key req."}
                        </span>
                      </div>
                      <p className="text-[12px] text-ink-muted line-clamp-2 mb-3">
                        {m.description}
                      </p>
                      <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-ink-muted">
                        <span>{m.dimension}d</span>
                        <span>·</span>
                        <span>{m.max_tokens} max tok</span>
                      </div>
                    </button>
                  );
                })}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-hairline">
              <button type="button" onClick={() => goToStep(1)} className="btn-secondary">
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                Chunking
              </button>
              <button type="button" onClick={() => goToStep(3)} className="btn-primary">
                Vector index
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Vector Store */}
        {activeStep === 3 && (
          <div className="surface-card p-6 space-y-5">
            <div className="pb-4 border-b border-hairline">
              <h3 className="text-[15px] font-medium text-ink">Vector index</h3>
              <p className="text-[13px] text-ink-muted mt-0.5">
                Chroma DB persists collections on disk; in-memory runs with zero external setup
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  id: "chroma",
                  name: "Chroma DB",
                  desc: "Persistent on-disk vector store with HNSW cosine lookup and metadata filtering",
                  isReady: true,
                },
                {
                  id: "memory",
                  name: "In-memory NumPy",
                  desc: "Lightweight cosine index with no persistence overhead",
                  isReady: true,
                },
                {
                  id: "pgvector",
                  name: "PostgreSQL pgvector",
                  desc: "Relational persistence with HNSW and IVFFlat indexes",
                  isReady: false,
                },
                {
                  id: "qdrant",
                  name: "Qdrant",
                  desc: "External Rust vector database for large-scale collections",
                  isReady: false,
                },
              ]
                .filter((v) => !onlyAvailableModels || v.isReady)
                .map((v) => {
                  const isSelected = vectorStore === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={!v.isReady}
                      onClick={() => setVectorStore(v.id)}
                      className={`p-4 rounded-xl border text-left transition-[background-color,border-color] duration-150 ${
                        !v.isReady
                          ? "opacity-45 cursor-not-allowed bg-surface border-hairline"
                          : isSelected
                          ? "bg-accent-soft border-accent-border"
                          : "bg-raised/30 border-hairline hover:border-hairline-strong hover:bg-raised/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[13px] font-medium text-ink">{v.name}</span>
                        <span className={`status-pill ${v.isReady ? "status-pill-positive" : ""}`}>
                          {v.isReady ? "Ready" : "Server req."}
                        </span>
                      </div>
                      <p className="text-[12px] text-ink-muted">{v.desc}</p>
                    </button>
                  );
                })}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-hairline">
              <button type="button" onClick={() => goToStep(2)} className="btn-secondary">
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                Embeddings
              </button>
              <button type="button" onClick={() => goToStep(4)} className="btn-primary">
                Retrieval
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Retrieval */}
        {activeStep === 4 && (
          <div className="surface-card p-6 space-y-5">
            <h3 className="text-[15px] font-medium text-ink">Retrieval and ranking</h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  id: "dense",
                  name: "Dense cosine",
                  desc: "Semantic similarity over dense vector embeddings",
                },
                {
                  id: "mmr",
                  name: "MMR diversity",
                  desc: "Balances query relevance with passage diversity",
                },
                {
                  id: "hybrid",
                  name: "Hybrid (dense + BM25)",
                  desc: "Combines lexical keyword matching with vector score",
                },
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRetrievalMode(r.id)}
                  className={`p-4 rounded-xl border text-left transition-[background-color,border-color] duration-150 ${
                    retrievalMode === r.id
                      ? "bg-accent-soft border-accent-border"
                      : "bg-raised/30 border-hairline hover:border-hairline-strong hover:bg-raised/70"
                  }`}
                >
                  <div className="text-[13px] font-medium text-ink mb-1">{r.name}</div>
                  <p className="text-[12px] text-ink-muted">{r.desc}</p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-hairline">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[13px]">
                  <label htmlFor="top-k" className="text-ink-secondary">
                    Top-K passages
                  </label>
                  <span className="font-mono text-[12px] tabular-nums text-accent">k={topK}</span>
                </div>
                <input
                  id="top-k"
                  type="range"
                  min="1"
                  max="20"
                  value={topK}
                  onChange={(e) => setTopK(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              {retrievalMode === "mmr" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <label htmlFor="mmr-lambda" className="text-ink-secondary">
                      Diversity lambda
                    </label>
                    <span className="font-mono text-[12px] tabular-nums text-accent">
                      {mmrDiversity.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="mmr-lambda"
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={mmrDiversity}
                    onChange={(e) => setMmrDiversity(Number(e.target.value))}
                    className="w-full"
                  />
                  <p className="text-[12px] text-ink-muted">
                    Higher values favor relevance; lower values widen passage diversity
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-hairline">
              <button type="button" onClick={() => goToStep(3)} className="btn-secondary">
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                Vector index
              </button>
              <button type="button" onClick={() => goToStep(5)} className="btn-primary">
                Generator
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {/* Step 5: Generation */}
        {activeStep === 5 && (
          <div className="surface-card p-6 space-y-5">
            <h3 className="text-[15px] font-medium text-ink">Generator model and prompt</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="gen-model" className="text-[13px] text-ink-secondary block">
                    Model
                  </label>
                  <select
                    id="gen-model"
                    value={generationModel}
                    onChange={(e) => setGenerationModel(e.target.value)}
                    className="input-field w-full"
                  >
                    {generationCatalog
                      .filter((g) => !onlyAvailableModels || Boolean(g.is_available))
                      .map((g) => (
                        <option key={g.model_id} value={g.model_id}>
                          {g.name} {Boolean(g.is_available) ? "(ready)" : "(key required)"}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[13px]">
                    <label htmlFor="gen-temp" className="text-ink-secondary">
                      Temperature
                    </label>
                    <span className="font-mono text-[12px] tabular-nums text-accent">
                      {temperature.toFixed(2)}
                    </span>
                  </div>
                  <input
                    id="gen-temp"
                    type="range"
                    min="0.0"
                    max="1.0"
                    step="0.05"
                    value={temperature}
                    onChange={(e) => setTemperature(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sys-prompt" className="text-[13px] text-ink-secondary block">
                  System prompt
                </label>
                <textarea
                  id="sys-prompt"
                  rows={5}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full rounded-lg bg-raised border border-hairline p-3 text-[12px] font-mono text-ink leading-relaxed focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_var(--accent)]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-hairline">
              <button type="button" onClick={() => goToStep(4)} className="btn-secondary">
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                Retrieval
              </button>
              <span className="text-[12px] text-ink-muted">Save changes below</span>
            </div>
          </div>
        )}

        {/* Persistent Save / Update Bar */}
        <div className="surface-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[14px] font-medium text-ink truncate">
              {selectedPipelineId
                ? name || activePipelineObj?.name || "Active pipeline"
                : "Save new pipeline"}
            </div>
            <div className="text-[12px] font-mono text-ink-muted mt-0.5 tabular-nums flex flex-wrap gap-2">
              <span>{chunkingStrategy}</span>
              <span>·</span>
              <span>
                {chunkSize}c / {chunkOverlap}o
              </span>
              <span>·</span>
              <span>{embeddingModel.split("/").pop()}</span>
              <span>·</span>
              <span>
                {vectorStore} ({retrievalMode}, k={topK})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {selectedPipelineId && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const p = pipelines.find((x) => x.id === selectedPipelineId);
                    if (p) requestDeletePipeline(p);
                  }}
                  disabled={saving}
                  className="btn-danger-ghost"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => openCreatePromptModal(true)}
                  disabled={saving}
                  className="btn-secondary"
                >
                  <Copy className="w-4 h-4 text-ink-muted" strokeWidth={1.5} />
                  Save copy
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                if (selectedPipelineId) {
                  handleUpdateExistingPipeline();
                } else {
                  openCreatePromptModal(false);
                }
              }}
              disabled={saving}
              className="btn-primary"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                  Indexing...
                </>
              ) : selectedPipelineId ? (
                "Update and re-index"
              ) : (
                "Save and index"
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Name / Rename Modal */}
      {namePromptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4 animate-fade-in">
          <div className="max-w-md w-full popover-panel p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-hairline">
              <div>
                <h2 className="text-[16px] font-medium text-ink">
                  {isRenaming
                    ? "Rename pipeline"
                    : pendingSaveAsNew
                    ? "Save copy"
                    : "Name pipeline"}
                </h2>
                <p className="text-[13px] text-ink-muted mt-0.5">
                  {isRenaming ? pipelineToRename?.name || name : "Provide a name to create the index"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNamePromptOpen(false);
                  setPipelineToRename(null);
                }}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-raised transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="pipe-name" className="text-[13px] text-ink-secondary block">
                  Name
                </label>
                <input
                  id="pipe-name"
                  autoFocus
                  type="text"
                  value={promptName}
                  onChange={(e) => {
                    setPromptName(e.target.value);
                    if (promptError) setPromptError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleConfirmPromptSave();
                  }}
                  placeholder="Semantic hybrid v2"
                  className="input-field w-full"
                />
                {promptError && (
                  <p className="text-[12px] text-negative mt-1">{promptError}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="pipe-desc" className="text-[13px] text-ink-secondary block">
                  Notes (optional)
                </label>
                <input
                  id="pipe-desc"
                  type="text"
                  value={promptDescription}
                  onChange={(e) => setPromptDescription(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleConfirmPromptSave();
                  }}
                  placeholder="Dense retrieval for technical docs"
                  className="input-field w-full"
                />
              </div>

              {!isRenaming && (
                <div className="surface-raised p-3 text-[12px] font-mono text-ink-muted space-y-1 tabular-nums">
                  <div className="text-ink-secondary">
                    {chunkingStrategy} · {chunkSize}c / {chunkOverlap}o
                  </div>
                  <div>
                    {embeddingModel.split("/").pop()} · {vectorStore} ({retrievalMode}, k={topK})
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => {
                  setNamePromptOpen(false);
                  setPipelineToRename(null);
                }}
                disabled={saving}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPromptSave}
                disabled={saving}
                className="btn-primary"
              >
                {saving ? "Saving..." : isRenaming ? "Save name" : "Create pipeline"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Pipeline Modal */}
      {deleteModalOpen && pipelineToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4 animate-fade-in">
          <div className="max-w-md w-full popover-panel p-6 space-y-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-negative shrink-0 mt-0.5" strokeWidth={1.5} />
              <div className="space-y-1">
                <h2 className="text-[16px] font-medium text-ink">Delete pipeline</h2>
                <p className="text-[13px] text-ink-secondary leading-relaxed">
                  Permanently remove{" "}
                  <span className="font-mono text-ink">{pipelineToDelete.name}</span> and its
                  linked evaluation runs. This cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => {
                  setDeleteModalOpen(false);
                  setPipelineToDelete(null);
                }}
                disabled={deleting}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeletePipeline}
                disabled={deleting}
                className="btn-danger"
              >
                {deleting ? "Deleting..." : "Delete pipeline"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
