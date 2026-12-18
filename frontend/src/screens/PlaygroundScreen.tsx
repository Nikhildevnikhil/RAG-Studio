import React, { useState, useEffect, useRef } from "react";
import {
  Send,
  Layers,
  ChevronRight,
  Trash2,
  SquarePen,
  RefreshCw,
  PanelLeftClose,
  PanelLeftOpen,
  MessageSquare,
  Search,
  ChevronDown,
  X,
  AlertCircle,
} from "lucide-react";
import { api } from "../services/api";
import { ChatMessage, PipelineConfig, RetrievedChunk, Citation, ChatConversation } from "../types";

export const PlaygroundScreen: React.FC = () => {
  const [pipelines, setPipelines] = useState<PipelineConfig[]>([]);
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>("");
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputQuery, setInputQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [historyOpen, setHistoryOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 1024
  );
  const [historySearch, setHistorySearch] = useState("");
  const [targetDeleteConvId, setTargetDeleteConvId] = useState<string | null>(null);
  const [showClearAllModal, setShowClearAllModal] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  const [inspectorOpen, setInspectorOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 1280
  );

  const [genModels, setGenModels] = useState<any[]>([]);
  const [selectedGenModelKey, setSelectedGenModelKey] = useState<string>("auto");

  const [activeRetrievedChunks, setActiveRetrievedChunks] = useState<RetrievedChunk[]>([]);
  const [activeCitations, setActiveCitations] = useState<Citation[]>([]);
  const [activeRunMetadata, setActiveRunMetadata] = useState<any>(null);
  const [highlightedChunkId, setHighlightedChunkId] = useState<string | null>(null);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingConv, setDeletingConv] = useState(false);
  const [showDeletePipelineModal, setShowDeletePipelineModal] = useState(false);
  const [deletingPipeline, setDeletingPipeline] = useState(false);
  const [pipelineDropdownOpen, setPipelineDropdownOpen] = useState(false);
  const [selectedPipelinesForDelete, setSelectedPipelinesForDelete] = useState<string[]>([]);
  const [showBatchDeletePipelineModal, setShowBatchDeletePipelineModal] = useState(false);
  const [batchDeletingPipelines, setBatchDeletingPipelines] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pipelineDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (pipelineDropdownRef.current && !pipelineDropdownRef.current.contains(event.target as Node)) {
        setPipelineDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const loadInitialData = async () => {
    try {
      const [pipes, convs, models] = await Promise.all([
        api.getPipelines(),
        api.getConversations(),
        api.getGenerationModels(true).catch(() => []),
      ]);
      setPipelines(pipes);
      setGenModels(models || []);
      if (pipes.length > 0) {
        setSelectedPipelineId(pipes[0].id);
      }
      setConversations(convs);
      if (convs.length > 0) {
        const firstConvId = convs[0].conversation_id;
        setCurrentConversationId(firstConvId);
        const history = await api.getChatHistory(firstConvId);
        setMessages(history);
        const lastAsst = [...history].reverse().find((m) => m.role === "assistant");
        if (lastAsst) {
          setActiveRetrievedChunks(lastAsst.retrieved_chunks || []);
          setActiveCitations(lastAsst.citations || []);
          setActiveRunMetadata(lastAsst.run_metadata || null);
        }
      } else {
        handleNewChat();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleNewChat = () => {
    const newConvId =
      "conv-" + Date.now().toString(36) + "-" + Math.random().toString(36).substring(2, 7);
    setCurrentConversationId(newConvId);
    setMessages([]);
    setActiveRetrievedChunks([]);
    setActiveCitations([]);
    setActiveRunMetadata(null);
    setHighlightedChunkId(null);
    setInputQuery("");
    setErrorBanner(null);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
    inputRef.current?.focus();
  };

  const handleSelectConversation = async (convId: string) => {
    if (!convId || convId === "new") {
      handleNewChat();
      return;
    }
    setCurrentConversationId(convId);
    setErrorBanner(null);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
    setLoading(true);
    try {
      const history = await api.getChatHistory(convId);
      setMessages(history);
      const lastAsst = [...history].reverse().find((m) => m.role === "assistant");
      if (lastAsst) {
        setActiveRetrievedChunks(lastAsst.retrieved_chunks || []);
        setActiveCitations(lastAsst.citations || []);
        setActiveRunMetadata(lastAsst.run_metadata || null);
      } else {
        setActiveRetrievedChunks([]);
        setActiveCitations([]);
        setActiveRunMetadata(null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const toggleSelectPipelineForDelete = (id: string) => {
    setSelectedPipelinesForDelete((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllPipelines = () => {
    if (selectedPipelinesForDelete.length === pipelines.length) {
      setSelectedPipelinesForDelete([]);
    } else {
      setSelectedPipelinesForDelete(pipelines.map((p) => p.id));
    }
  };

  const executeBatchDeletePipelines = async () => {
    if (selectedPipelinesForDelete.length === 0) return;
    try {
      setBatchDeletingPipelines(true);
      await api.batchDeletePipelines(selectedPipelinesForDelete);
      const updatedPipes = await api.getPipelines();
      setPipelines(updatedPipes);
      setShowBatchDeletePipelineModal(false);
      setSelectedPipelinesForDelete([]);
      setPipelineDropdownOpen(false);
      setSelectedPipelineId(updatedPipes.length > 0 ? updatedPipes[0].id : "");
    } catch (err: any) {
      setErrorBanner(err.message || "Failed to delete pipelines");
    } finally {
      setBatchDeletingPipelines(false);
    }
  };

  const executeDeletePipeline = async () => {
    if (!selectedPipelineId) return;
    try {
      setDeletingPipeline(true);
      await api.deletePipeline(selectedPipelineId);
      const updatedPipes = await api.getPipelines();
      setPipelines(updatedPipes);
      setShowDeletePipelineModal(false);
      setSelectedPipelinesForDelete((prev) => prev.filter((id) => id !== selectedPipelineId));
      setSelectedPipelineId(updatedPipes.length > 0 ? updatedPipes[0].id : "");
    } catch (err: any) {
      setErrorBanner(err.message || "Failed to delete pipeline");
    } finally {
      setDeletingPipeline(false);
    }
  };

  const handleDeleteSession = (convId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setTargetDeleteConvId(convId);
    setShowDeleteModal(true);
  };

  const executeDeleteConversation = async () => {
    const idToDelete = targetDeleteConvId || currentConversationId;
    if (!idToDelete || idToDelete === "new") {
      handleNewChat();
      setShowDeleteModal(false);
      setTargetDeleteConvId(null);
      return;
    }
    try {
      setDeletingConv(true);
      await api.deleteConversation(idToDelete);
      const updated = await api.getConversations();
      setConversations(updated);
      setShowDeleteModal(false);
      if (currentConversationId === idToDelete) {
        if (updated.length > 0) {
          await handleSelectConversation(updated[0].conversation_id);
        } else {
          handleNewChat();
        }
      }
    } catch (err) {
      console.error(err);
      setShowDeleteModal(false);
      handleNewChat();
    } finally {
      setDeletingConv(false);
      setTargetDeleteConvId(null);
    }
  };

  const executeClearAllHistory = async () => {
    try {
      setClearingAll(true);
      await api.clearAllChatHistory();
      setConversations([]);
      setShowClearAllModal(false);
      handleNewChat();
    } catch (err: any) {
      setErrorBanner(err.message || "Failed to clear history");
    } finally {
      setClearingAll(false);
    }
  };

  const formatTime = (isoString?: string) => {
    if (!isoString) return "";
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMins / 60);
      if (diffMins < 1) return "now";
      if (diffMins < 60) return `${diffMins}m`;
      if (diffHours < 24) return `${diffHours}h`;
      return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    } catch {
      return "";
    }
  };

  const handleSendMessage = async (customQuery?: string) => {
    const query = (customQuery !== undefined ? customQuery : inputQuery).trim();
    if (!query || loading) return;
    setInputQuery("");
    setErrorBanner(null);

    const convId =
      currentConversationId ||
      "conv-" + Date.now().toString(36) + "-" + Math.random().toString(36).substring(2, 7);
    if (!currentConversationId) {
      setCurrentConversationId(convId);
    }

    const userMsg: ChatMessage = {
      id: "temp-" + Date.now(),
      conversation_id: convId,
      role: "user",
      content: query,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const chosenModel =
        selectedGenModelKey !== "auto"
          ? genModels.find((m) => `${m.provider}:${m.model_id}` === selectedGenModelKey)
          : null;

      const response = await api.sendChatMessage({
        query,
        pipeline_id: selectedPipelineId || undefined,
        conversation_id: convId,
        generation_provider: chosenModel ? chosenModel.provider : undefined,
        generation_model: chosenModel ? chosenModel.model_id : undefined,
      });

      const asstMsg: ChatMessage = {
        id: response.message_id,
        conversation_id: response.conversation_id || convId,
        role: "assistant",
        content: response.answer,
        citations: response.citations,
        retrieved_chunks: response.retrieved_chunks,
        run_metadata: response.run_metadata,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, asstMsg]);
      setActiveRetrievedChunks(response.retrieved_chunks || []);
      setActiveCitations(response.citations || []);
      setActiveRunMetadata(response.run_metadata || null);

      const updatedConvs = await api.getConversations();
      setConversations(updatedConvs);
    } catch (e: any) {
      console.error(e);
      setErrorBanner(e.message || "Request failed. Verify the backend is running");
    } finally {
      setLoading(false);
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleCitationClick = (citationId: number) => {
    const citation = activeCitations.find((c) => c.citation_id === citationId);
    if (citation) {
      setHighlightedChunkId(citation.chunk_id);
      setInspectorOpen(true);
    }
  };

  const renderMessageContent = (content: string) => {
    const parts = content.split(/(\[\d+\])/g);
    return parts.map((part, index) => {
      const match = part.match(/\[(\d+)\]/);
      if (match) {
        const citNum = parseInt(match[1], 10);
        return (
          <button
            key={index}
            type="button"
            onClick={() => handleCitationClick(citNum)}
            className="citation-tag mx-0.5 !py-0.5 !px-1.5 hover:bg-accent-soft hover:border-accent transition-colors cursor-pointer align-baseline"
            title={`Inspect citation [${citNum}]`}
          >
            [{citNum}]
          </button>
        );
      }
      return <span key={index}>{part}</span>;
    });
  };

  const activePipeline = pipelines.find((p) => p.id === selectedPipelineId);
  const targetConv = conversations.find(
    (c) => c.conversation_id === (targetDeleteConvId || currentConversationId)
  );
  const filteredConversations = conversations.filter((c) =>
    c.first_query.toLowerCase().includes(historySearch.toLowerCase())
  );

  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-canvas">
      {/* Left Rail: Sessions */}
      {historyOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-40 lg:hidden animate-fade-in"
            onClick={() => setHistoryOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] border-r border-hairline bg-shell flex flex-col shrink-0 lg:static lg:z-auto select-none animate-fade-in">
            <div className="h-12 px-3 border-b border-hairline flex items-center justify-between">
              <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
                <span>Sessions</span>
                <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                  {conversations.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="w-7 h-7 flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-raised transition-colors"
                title="Hide sessions"
                aria-label="Hide sessions"
              >
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-2.5 border-b border-hairline">
              <button
                type="button"
                onClick={handleNewChat}
                className="btn-secondary w-full !h-9 justify-start !px-3"
              >
                <SquarePen className="w-4 h-4 text-ink-muted" strokeWidth={1.5} />
                <span>New chat</span>
              </button>
            </div>

            {conversations.length >= 3 && (
              <div className="px-2.5 pt-2.5">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.5}
                  />
                  <input
                    type="text"
                    placeholder="Search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    className="input-field w-full !h-8 pl-8 text-[12px]"
                  />
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {filteredConversations.length > 0 ? (
                filteredConversations.map((c) => {
                  const isActive = currentConversationId === c.conversation_id;
                  return (
                    <div
                      key={c.conversation_id}
                      onClick={() => handleSelectConversation(c.conversation_id)}
                      className={`group relative px-2.5 py-2 rounded-lg cursor-pointer transition-colors flex items-start gap-2 ${
                        isActive
                          ? "bg-[var(--active-row-bg)] text-ink border border-hairline"
                          : "text-ink-secondary hover:bg-raised/60 hover:text-ink border border-transparent"
                      }`}
                    >
                      <MessageSquare
                        className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                          isActive ? "text-accent" : "text-ink-muted"
                        }`}
                        strokeWidth={1.5}
                      />
                      <div className="flex-1 min-w-0 pr-5">
                        <p className="text-[13px] truncate leading-snug">
                          {c.first_query || "New session"}
                        </p>
                        <div className="font-mono text-[11px] tabular-nums text-ink-muted mt-0.5">
                          {c.message_count} · {formatTime(c.last_active)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(c.conversation_id, e)}
                        className="opacity-0 group-hover:opacity-100 w-6 h-6 flex items-center justify-center rounded text-ink-muted hover:text-negative hover:bg-[var(--semantic-negative-soft)] transition-opacity absolute right-1.5 top-1.5"
                        title="Delete session"
                        aria-label="Delete session"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  );
                })
              ) : (
                <div className="px-3 py-8 text-center text-[12px] text-ink-muted">
                  {historySearch ? "No matching sessions" : "No saved sessions"}
                </div>
              )}
            </div>

            {conversations.length > 0 && (
              <div className="px-3 py-2.5 border-t border-hairline flex items-center justify-between text-[12px] text-ink-muted">
                <span className="font-mono tabular-nums">{conversations.length} saved</span>
                <button
                  type="button"
                  onClick={() => setShowClearAllModal(true)}
                  className="hover:text-negative transition-colors"
                >
                  Clear all
                </button>
              </div>
            )}
          </aside>
        </>
      )}

      {/* Center: Conversation */}
      <div className="flex-1 flex flex-col min-w-0 bg-canvas">
        {/* Toolbar */}
        <div className="min-h-12 px-3 sm:px-4 py-2 border-b border-hairline bg-surface flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {!historyOpen && (
              <>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-raised transition-colors shrink-0"
                  title="Show sessions"
                  aria-label="Show sessions"
                >
                  <PanelLeftOpen className="w-4 h-4" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="btn-secondary !h-8 !px-2.5 shrink-0"
                  title="New chat"
                >
                  <SquarePen className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.5} />
                  <span className="hidden sm:inline">New</span>
                </button>
              </>
            )}

            {/* Pipeline Dropdown */}
            <div className="relative" ref={pipelineDropdownRef}>
              <button
                type="button"
                onClick={() => setPipelineDropdownOpen((prev) => !prev)}
                className="input-field !h-8 !px-2.5 flex items-center gap-2 max-w-[200px] text-[12px]"
              >
                <span className="truncate text-ink font-medium">
                  {activePipeline ? activePipeline.name : "Select pipeline"}
                </span>
                {selectedPipelinesForDelete.length > 0 && (
                  <span className="status-pill status-pill-negative !py-0.5 !px-1.5">
                    {selectedPipelinesForDelete.length}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-ink-muted shrink-0 transition-transform duration-150 ${
                    pipelineDropdownOpen ? "rotate-180" : ""
                  }`}
                  strokeWidth={1.5}
                />
              </button>

              {pipelineDropdownOpen && (
                <div className="absolute left-0 mt-2 w-80 popover-panel z-50 overflow-hidden divide-y divide-hairline animate-fade-in">
                  <div className="px-3 py-2 bg-raised/50 flex items-center justify-between gap-2 text-[12px]">
                    <label className="flex items-center gap-2 cursor-pointer select-none text-ink-secondary hover:text-ink">
                      <input
                        type="checkbox"
                        checked={
                          pipelines.length > 0 &&
                          selectedPipelinesForDelete.length === pipelines.length
                        }
                        onChange={handleSelectAllPipelines}
                        className="w-3.5 h-3.5 rounded cursor-pointer"
                      />
                      <span>Select all ({pipelines.length})</span>
                    </label>
                    {selectedPipelinesForDelete.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPipelineDropdownOpen(false);
                          setShowBatchDeletePipelineModal(true);
                        }}
                        className="btn-danger !h-7 !px-2.5 !text-[12px]"
                      >
                        Delete ({selectedPipelinesForDelete.length})
                      </button>
                    )}
                  </div>

                  <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                    {pipelines.map((pipe) => {
                      const isSelected = selectedPipelinesForDelete.includes(pipe.id);
                      const isActive = pipe.id === selectedPipelineId;
                      return (
                        <div
                          key={pipe.id}
                          onClick={() => {
                            setSelectedPipelineId(pipe.id);
                            setPipelineDropdownOpen(false);
                          }}
                          className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                            isActive ? "bg-raised" : "hover:bg-raised/60"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectPipelineForDelete(pipe.id)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-3.5 h-3.5 rounded cursor-pointer shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[13px] font-medium truncate text-ink">
                                {pipe.name}
                              </span>
                              {isActive && <span className="citation-tag shrink-0">Active</span>}
                            </div>
                            <div className="text-[11px] font-mono text-ink-muted truncate mt-0.5">
                              {pipe.generation_provider} · {pipe.retrieval_mode} · k={pipe.top_k}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {pipelines.length === 0 && (
                      <div className="p-4 text-center text-[12px] text-ink-muted">
                        No pipelines configured
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Model Override */}
            <select
              value={selectedGenModelKey}
              onChange={(e) => setSelectedGenModelKey(e.target.value)}
              className="input-field !h-8 !px-2.5 text-[12px] font-mono max-w-[200px] truncate text-ink-secondary"
              aria-label="Generation model"
            >
              <option value="auto">
                {activePipeline
                  ? `Default (${activePipeline.generation_model.split("/").pop()})`
                  : "Auto model"}
              </option>
              {genModels
                .filter((m) => m.provider === "groq" || m.is_available)
                .map((m) => (
                  <option
                    key={`${m.provider}:${m.model_id}`}
                    value={`${m.provider}:${m.model_id}`}
                  >
                    {m.provider} · {m.name || m.model_id}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {selectedPipelinesForDelete.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowBatchDeletePipelineModal(true)}
                className="btn-danger-ghost !h-8 !px-2.5 !text-[12px]"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                Delete ({selectedPipelinesForDelete.length})
              </button>
            ) : (
              activePipeline &&
              pipelines.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDeletePipelineModal(true)}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-negative hover:bg-[var(--semantic-negative-soft)] transition-colors"
                  title={`Delete "${activePipeline.name}"`}
                  aria-label="Delete pipeline"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setInspectorOpen((prev) => !prev)}
              className={`h-8 px-2.5 rounded-lg border text-[12px] font-medium flex items-center gap-2 transition-colors ${
                inspectorOpen
                  ? "bg-accent-soft border-accent-border text-accent"
                  : "bg-raised border-hairline text-ink-secondary hover:text-ink"
              }`}
              title="Toggle evidence inspector"
            >
              <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Evidence</span>
              <span className="font-mono text-[11px] tabular-nums">
                {activeRetrievedChunks.length}
              </span>
            </button>
          </div>
        </div>

        {/* Inline error */}
        {errorBanner && (
          <div className="mx-4 mt-3 px-3.5 py-2.5 rounded-lg border bg-[var(--semantic-negative-soft)] border-[var(--semantic-negative-border)] text-negative text-[13px] flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              {errorBanner}
            </span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="p-0.5 hover:opacity-75"
              aria-label="Dismiss"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.length === 0 ? (
              <div className="min-h-[420px] flex flex-col items-center justify-center text-center py-12 space-y-6">
                <div className="space-y-2 max-w-md">
                  <h1 className="text-[24px] font-medium tracking-[-0.02em] text-ink">
                    Query your corpus
                  </h1>
                  <p className="text-[14px] text-ink-secondary leading-relaxed">
                    Answers cite retrieved passages inline with clickable{" "}
                    <span className="citation-tag mx-0.5">[1]</span> references linked to source chunks
                  </p>
                </div>

                {activePipeline && (
                  <div className="status-pill">
                    <span className="w-1.5 h-1.5 rounded-full bg-positive" />
                    <span>{activePipeline.name}</span>
                    <span className="text-ink-muted">·</span>
                    <span>k={activePipeline.top_k}</span>
                  </div>
                )}

                <div className="w-full max-w-lg divide-y divide-hairline surface-card overflow-hidden text-left">
                  {[
                    "What chunking strategies are supported by RAG Studio?",
                    "How does dense vector retrieval work in Chroma DB?",
                    "Which metrics evaluate retrieval quality?",
                  ].map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      onClick={() => handleSendMessage(promptText)}
                      className="w-full px-4 py-3 text-[13px] text-ink-secondary hover:text-ink hover:bg-raised/60 transition-colors flex items-center justify-between gap-3"
                    >
                      <span>{promptText}</span>
                      <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.5} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`space-y-2 ${
                      m.role === "user" ? "max-w-xl" : "max-w-2xl w-full"
                    }`}
                  >
                    <div
                      className={
                        m.role === "user"
                          ? "px-4 py-2.5 rounded-xl bg-raised border border-hairline text-[14px] text-ink leading-relaxed"
                          : "text-[14px] text-ink leading-[1.65] whitespace-pre-wrap"
                      }
                    >
                      {m.role === "assistant" ? renderMessageContent(m.content) : m.content}
                    </div>

                    {m.role === "assistant" && m.run_metadata && (
                      <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-ink-muted flex-wrap">
                        {m.run_metadata.provider && <span>{m.run_metadata.provider}</span>}
                        {m.run_metadata.model && (
                          <>
                            <span>·</span>
                            <span className="truncate max-w-[200px]">{m.run_metadata.model}</span>
                          </>
                        )}
                        {m.run_metadata.generation_latency_ms !== undefined && (
                          <>
                            <span>·</span>
                            <span>{m.run_metadata.generation_latency_ms}ms</span>
                          </>
                        )}
                        {m.run_metadata.is_fallback ? (
                          <span
                            className="status-pill status-pill-warning !py-0.5 !px-1.5"
                            title={m.run_metadata.generation_error || "Fallback used"}
                          >
                            Fallback
                          </span>
                        ) : (
                          <span className="status-pill status-pill-positive !py-0.5 !px-1.5">
                            Live
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2.5 text-[13px] text-ink-muted">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-accent" strokeWidth={1.5} />
                <span>Retrieving passages and drafting answer...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-hairline bg-surface shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="max-w-3xl mx-auto flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder="Ask a question"
              className="input-field flex-1 !h-10 !px-3.5 text-[14px]"
            />
            <button
              type="submit"
              disabled={loading || !inputQuery.trim()}
              className="btn-primary !h-10 !w-10 !px-0 shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </form>
        </div>
      </div>

      {/* Right Rail: Evidence Inspector (Signature Moment) */}
      {inspectorOpen && (
        <>
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-40 xl:hidden animate-fade-in"
            onClick={() => setInspectorOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 right-0 z-50 w-80 sm:w-96 max-w-[92vw] flex flex-col bg-shell border-l border-hairline xl:static xl:z-auto xl:w-[360px] shrink-0 animate-fade-in">
            <div className="h-12 px-4 border-b border-hairline flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-ink">Evidence</span>
                {activeRunMetadata?.total_latency_ms !== undefined && (
                  <span className="font-mono text-[11px] tabular-nums text-accent">
                    {activeRunMetadata.total_latency_ms}ms
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                className="w-7 h-7 flex items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-raised transition-colors"
                aria-label="Close evidence inspector"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {activeRunMetadata && (
              <div className="px-4 py-3 border-b border-hairline grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div className="surface-raised px-2.5 py-2">
                  <div className="text-[11px] text-ink-muted">Embed</div>
                  <div className="text-[12px] font-medium text-ink mt-0.5">
                    {activeRunMetadata.embedding_latency_ms ?? 0}ms
                  </div>
                </div>
                <div className="surface-raised px-2.5 py-2">
                  <div className="text-[11px] text-ink-muted">Retrieve</div>
                  <div className="text-[12px] font-medium text-accent mt-0.5">
                    {activeRunMetadata.retrieval_latency_ms ?? 0}ms
                  </div>
                </div>
                <div className="surface-raised px-2.5 py-2">
                  <div className="text-[11px] text-ink-muted">Generate</div>
                  <div className="text-[12px] font-medium text-ink mt-0.5">
                    {activeRunMetadata.generation_latency_ms ?? 0}ms
                  </div>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="flex items-center justify-between text-[12px] text-ink-muted">
                <span>Retrieved passages</span>
                <span className="font-mono tabular-nums">{activeRetrievedChunks.length}</span>
              </div>

              {activeRetrievedChunks.length > 0 ? (
                activeRetrievedChunks.map((chunk, idx) => {
                  const rankNum = idx + 1;
                  const isCited = activeCitations.some((c) => c.citation_id === rankNum);
                  const isHighlighted = highlightedChunkId === chunk.chunk_id;
                  const simPct = chunk.score ? Math.min(100, Math.max(0, Math.round(chunk.score * 100))) : null;

                  return (
                    <div
                      key={chunk.chunk_id || idx}
                      className={`p-3.5 rounded-xl border space-y-2.5 transition-[background-color,border-color] duration-150 ${
                        isHighlighted
                          ? "bg-accent-soft border-accent"
                          : isCited
                          ? "bg-surface border-accent-border"
                          : "bg-surface border-hairline"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="citation-tag">[{rankNum}]</span>
                          {isCited && (
                            <span className="text-[11px] font-mono text-accent">Cited</span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-ink-secondary">
                          {simPct !== null ? `${simPct}%` : "—"}
                        </span>
                      </div>

                      {simPct !== null && (
                        <div className="w-full h-1 rounded-full bg-raised overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isCited || isHighlighted ? "bg-accent" : "bg-[var(--chart-neutral)]"
                            }`}
                            style={{ width: `${simPct}%` }}
                          />
                        </div>
                      )}

                      <div className="text-[11px] font-mono text-ink-muted truncate tabular-nums">
                        {chunk.metadata?.file_name || "Document"} · p.{chunk.metadata?.page || 1}
                      </div>

                      <p className="text-[12px] font-mono text-ink-secondary leading-relaxed line-clamp-5">
                        {chunk.content}
                      </p>
                    </div>
                  );
                })
              ) : (
                <div className="py-12 text-center text-[12px] text-ink-muted">
                  Submit a question to inspect retrieved chunks and similarity scores
                </div>
              )}
            </div>
          </aside>
        </>
      )}

      {/* Delete Conversation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px] animate-fade-in">
          <div className="popover-panel max-w-md w-full p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-[16px] font-medium text-ink">Delete session</h2>
              <p className="text-[13px] text-ink-secondary">
                Remove{" "}
                <span className="text-ink font-medium">
                  {targetConv?.first_query || "this conversation"}
                </span>{" "}
                and its retrieved evidence history.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                disabled={deletingConv}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDeleteConversation}
                disabled={deletingConv}
                className="btn-danger"
              >
                {deletingConv ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All History Modal */}
      {showClearAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px] animate-fade-in">
          <div className="popover-panel max-w-md w-full p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-[16px] font-medium text-ink">Clear all sessions</h2>
              <p className="text-[13px] text-ink-secondary">
                Permanently delete all {conversations.length} saved chat sessions.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => setShowClearAllModal(false)}
                disabled={clearingAll}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeClearAllHistory}
                disabled={clearingAll}
                className="btn-danger"
              >
                {clearingAll ? "Clearing..." : "Clear all"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Pipeline Modal */}
      {showDeletePipelineModal && activePipeline && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4 animate-fade-in">
          <div className="popover-panel max-w-sm w-full p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-[16px] font-medium text-ink">Delete pipeline</h2>
              <p className="text-[13px] text-ink-secondary">
                Remove <span className="font-mono text-ink">{activePipeline.name}</span> and its
                linked evaluation runs.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => setShowDeletePipelineModal(false)}
                disabled={deletingPipeline}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDeletePipeline}
                disabled={deletingPipeline}
                className="btn-danger"
              >
                {deletingPipeline ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Delete Pipelines Modal */}
      {showBatchDeletePipelineModal && selectedPipelinesForDelete.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4 animate-fade-in">
          <div className="popover-panel max-w-sm w-full p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-[16px] font-medium text-ink">
                Delete {selectedPipelinesForDelete.length} pipelines
              </h2>
              <p className="text-[13px] text-ink-secondary">
                Removes selected configurations and linked evaluation runs.
              </p>
            </div>
            <div className="max-h-32 overflow-y-auto space-y-1 p-3 surface-raised font-mono text-[12px]">
              {pipelines
                .filter((p) => selectedPipelinesForDelete.includes(p.id))
                .map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-ink">{p.name}</span>
                    <span className="text-ink-muted shrink-0">{p.generation_provider}</span>
                  </div>
                ))}
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => setShowBatchDeletePipelineModal(false)}
                disabled={batchDeletingPipelines}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeBatchDeletePipelines}
                disabled={batchDeletingPipelines}
                className="btn-danger"
              >
                {batchDeletingPipelines
                  ? "Deleting..."
                  : `Delete ${selectedPipelinesForDelete.length}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
