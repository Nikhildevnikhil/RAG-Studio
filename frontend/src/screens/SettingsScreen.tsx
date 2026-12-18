import React, { useState, useEffect, useRef } from "react";
import {
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Eye,
  EyeOff,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Search,
  Save,
  Sun,
  Moon,
  Laptop,
  Lock,
  X,
} from "lucide-react";
import { api } from "../services/api";
import { useTheme } from "../context/ThemeContext";

interface ProviderModel {
  provider: string;
  model_id: string;
  name: string;
  type: string;
  context_window?: number;
  dimension?: number;
  description?: string;
  is_available?: boolean;
}

interface ProviderMeta {
  id: string;
  name: string;
  envVar: string;
  description: string;
  tag: string;
  placeholder: string;
  docsUrl: string;
}

const PROVIDER_METAS: ProviderMeta[] = [
  {
    id: "huggingface",
    name: "Hugging Face",
    envVar: "HUGGINGFACE_API_KEY",
    description: "Open-weights embeddings and LLMs via Inference API (BGE, Zephyr, Llama, Mistral)",
    tag: "Open weights",
    placeholder: "hf_...",
    docsUrl: "https://huggingface.co/settings/tokens",
  },
  {
    id: "groq",
    name: "Groq",
    envVar: "GROQ_API_KEY",
    description: "Low-latency LPU inference (Llama 3.3 70B, Mixtral, DeepSeek)",
    tag: "Fast inference",
    placeholder: "gsk_...",
    docsUrl: "https://console.groq.com/keys",
  },
  {
    id: "openai",
    name: "OpenAI",
    envVar: "OPENAI_API_KEY",
    description: "GPT-4o, reasoning models, and text-embedding-3 vectors",
    tag: "Hosted",
    placeholder: "sk-...",
    docsUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    envVar: "GOOGLE_API_KEY",
    description: "Long-context Gemini models and text-embedding-004",
    tag: "Long context",
    placeholder: "AIzaSy...",
    docsUrl: "https://aistudio.google.com/app/apikey",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    envVar: "ANTHROPIC_API_KEY",
    description: "Claude reasoning and coding models",
    tag: "Hosted",
    placeholder: "sk-ant-...",
    docsUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "cohere",
    name: "Cohere",
    envVar: "COHERE_API_KEY",
    description: "Command R+ generation and Embed v3 multilingual vectors",
    tag: "RAG & embed",
    placeholder: "...",
    docsUrl: "https://dashboard.cohere.com/api-keys",
  },
];

export const SettingsScreen: React.FC = () => {
  const { theme, setTheme } = useTheme();

  const [keys, setKeys] = useState<Record<string, string>>({
    huggingface: "",
    groq: "",
    openai: "",
    gemini: "",
    anthropic: "",
    cohere: "",
  });
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [isKeyConfigured, setIsKeyConfigured] = useState<Record<string, boolean>>({});

  const [providerModels, setProviderModels] = useState<Record<string, ProviderModel[]>>({});
  const [loadingProvider, setLoadingProvider] = useState<string | null>(null);
  const [providerStatus, setProviderStatus] = useState<
    Record<string, { success?: string; error?: string }>
  >({});
  const [expandedModels, setExpandedModels] = useState<Record<string, boolean>>({});
  const [modelSearch, setModelSearch] = useState<Record<string, string>>({});
  const [copiedModelId, setCopiedModelId] = useState<string | null>(null);

  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434");
  const [chromaDirectory, setChromaDirectory] = useState("./storage/chromadb");
  const [globalSaving, setGlobalSaving] = useState(false);
  const [globalNotice, setGlobalNotice] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [hostedLlmReady, setHostedLlmReady] = useState(false);
  const [activeDemoProvider, setActiveDemoProvider] = useState<string | null>(null);

  const keysRef = useRef<Record<string, string>>(keys);
  const isKeyConfiguredRef = useRef<Record<string, boolean>>(isKeyConfigured);

  useEffect(() => {
    keysRef.current = keys;
  }, [keys]);

  useEffect(() => {
    isKeyConfiguredRef.current = isKeyConfigured;
  }, [isKeyConfigured]);

  useEffect(() => {
    loadSettings();
  }, []);

  const showNotice = (type: "success" | "error", text: string) => {
    setGlobalNotice({ type, text });
    setTimeout(() => setGlobalNotice(null), 3500);
  };

  const loadSettings = async () => {
    try {
      const data = await api.getSettings();
      if (data?.demo_mode !== undefined) setIsDemoMode(Boolean(data.demo_mode));
      if (data?.hosted_llm_ready !== undefined) setHostedLlmReady(Boolean(data.hosted_llm_ready));
      if (data?.active_demo_provider) setActiveDemoProvider(data.active_demo_provider);

      if (data?.providers) {
        const configuredMap: Record<string, boolean> = {};
        const keyValInit: Record<string, string> = {};

        for (const [pId, pInfo] of Object.entries(data.providers as Record<string, any>)) {
          const isSet = Boolean(pInfo.is_set);
          configuredMap[pId] = isSet;
          if (isSet && pInfo.masked_key) {
            keyValInit[pId] = pInfo.masked_key;
          } else if (!isSet) {
            keyValInit[pId] = "";
          }
        }
        setIsKeyConfigured(configuredMap);
        isKeyConfiguredRef.current = configuredMap;

        setKeys((prev) => {
          const next = { ...prev };
          for (const [pId, val] of Object.entries(keyValInit)) {
            if (!next[pId] || next[pId].includes("•")) {
              next[pId] = val;
            }
          }
          keysRef.current = next;
          return next;
        });

        if (data.cached_models) {
          const normalizedModels: Record<string, ProviderModel[]> = { ...data.cached_models };
          if (normalizedModels.google && !normalizedModels.gemini) {
            normalizedModels.gemini = normalizedModels.google;
          } else if (normalizedModels.gemini && !normalizedModels.google) {
            normalizedModels.google = normalizedModels.gemini;
          }
          setProviderModels(normalizedModels);
        }

        for (const [pId, pInfo] of Object.entries(data.providers as Record<string, any>)) {
          const hasCached = Boolean(
            data.cached_models?.[pId]?.length ||
              (pId === "gemini" && data.cached_models?.google?.length)
          );
          if (pInfo.is_set && pId !== "ollama" && !hasCached) {
            fetchModelsForProvider(pId, false, { isConfiguredOverride: true });
          }
        }
      }

      if (data.ollama_base_url) setOllamaUrl(data.ollama_base_url);
      if (data.chroma_persist_directory) setChromaDirectory(data.chroma_persist_directory);
    } catch (e) {
      console.error("Failed to load settings:", e);
    }
  };

  const toggleShowKey = (providerId: string) => {
    setShowKeys((prev) => ({ ...prev, [providerId]: !prev[providerId] }));
  };

  const handleKeyChange = (providerId: string, val: string) => {
    setKeys((prev) => {
      const next = { ...prev, [providerId]: val };
      keysRef.current = next;
      return next;
    });
    setProviderStatus((prev) => ({ ...prev, [providerId]: {} }));
  };

  const fetchModelsForProvider = async (
    providerId: string,
    expandAfter = true,
    options?: { isConfiguredOverride?: boolean; rawKeyOverride?: string }
  ) => {
    setLoadingProvider(providerId);
    setProviderStatus((prev) => ({ ...prev, [providerId]: {} }));

    try {
      const currentRawKey =
        options?.rawKeyOverride !== undefined
          ? options.rawKeyOverride
          : keys[providerId] ?? keysRef.current[providerId] ?? "";

      const isPlaceholder =
        !currentRawKey || currentRawKey.includes("•") || !/^[\x20-\x7E]+$/.test(currentRawKey);
      const keyToSend = isPlaceholder ? undefined : currentRawKey.trim();

      const currentlyConfigured =
        options?.isConfiguredOverride !== undefined
          ? options.isConfiguredOverride
          : Boolean(isKeyConfigured[providerId] || isKeyConfiguredRef.current[providerId]);

      if (!keyToSend && !currentlyConfigured && providerId !== "ollama") {
        setProviderStatus((prev) => ({
          ...prev,
          [providerId]: {
            error: `Enter a valid ${providerId} API key before fetching models`,
          },
        }));
        setLoadingProvider(null);
        return;
      }

      const res = await api.fetchProviderModels({
        provider: providerId,
        api_key: keyToSend,
        base_url: providerId === "ollama" ? ollamaUrl : undefined,
        save_key: Boolean(keyToSend && !isPlaceholder),
      });

      if (res.status === "success" && res.models) {
        setProviderModels((prev) => ({
          ...prev,
          [providerId]: res.models,
          ...(providerId === "gemini" ? { google: res.models } : {}),
          ...(providerId === "google" ? { gemini: res.models } : {}),
        }));
        setIsKeyConfigured((prev) => ({ ...prev, [providerId]: true }));
        isKeyConfiguredRef.current[providerId] = true;

        setProviderStatus((prev) => ({
          ...prev,
          [providerId]: {
            success: `Loaded ${res.models.length} models`,
          },
        }));
        if (expandAfter) {
          setExpandedModels((prev) => ({ ...prev, [providerId]: true }));
        }
      } else {
        setProviderStatus((prev) => ({
          ...prev,
          [providerId]: {
            error: res.message || "Failed to fetch models",
          },
        }));
      }
    } catch (err: any) {
      setProviderStatus((prev) => ({
        ...prev,
        [providerId]: {
          error: err.message || "Network error querying provider API",
        },
      }));
    } finally {
      setLoadingProvider(null);
    }
  };

  const handleSaveAll = async () => {
    if (isDemoMode) {
      showNotice("error", "Settings are locked in hosted demo mode");
      return;
    }

    setGlobalSaving(true);
    const sanitizeKey = (k?: string) => {
      if (!k) return undefined;
      if (k.includes("•") || !/^[\x20-\x7E]+$/.test(k)) return undefined;
      const trimmed = k.trim();
      return trimmed === "" ? "" : trimmed;
    };

    try {
      await api.updateSettings({
        hf_key: sanitizeKey(keys.huggingface),
        groq_key: sanitizeKey(keys.groq),
        openai_key: sanitizeKey(keys.openai),
        gemini_key: sanitizeKey(keys.gemini),
        anthropic_key: sanitizeKey(keys.anthropic),
        cohere_key: sanitizeKey(keys.cohere),
        ollama_url: ollamaUrl,
        chroma_directory: chromaDirectory,
      });
      showNotice("success", "Settings saved");
      loadSettings();
    } catch (e: any) {
      console.error(e);
      showNotice("error", e.message || "Failed to save settings");
    } finally {
      setGlobalSaving(false);
    }
  };

  const handleCopyModelId = (modelId: string) => {
    navigator.clipboard.writeText(modelId);
    setCopiedModelId(modelId);
    setTimeout(() => setCopiedModelId(null), 2000);
  };

  return (
    <div className="p-6 md:p-8 max-w-5xl mx-auto space-y-6 animate-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] sm:text-[32px] font-medium tracking-[-0.02em] leading-[1.15] text-ink">
            Settings
          </h1>
          <p className="text-[14px] text-ink-secondary">
            Theme preferences, model provider credentials, and storage paths
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveAll}
          disabled={globalSaving || isDemoMode}
          className="btn-primary shrink-0"
        >
          {isDemoMode ? (
            <>
              <Lock className="w-4 h-4" strokeWidth={1.5} />
              Locked in demo
            </>
          ) : globalSaving ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
              Saving...
            </>
          ) : (
            <>
              <Save className="w-4 h-4" strokeWidth={1.5} />
              Save changes
            </>
          )}
        </button>
      </div>

      {/* Inline Notice */}
      {globalNotice && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border text-[13px] flex items-center justify-between gap-3 ${
            globalNotice.type === "success"
              ? "bg-[var(--semantic-positive-soft)] border-[var(--semantic-positive-border)] text-positive"
              : "bg-[var(--semantic-negative-soft)] border-[var(--semantic-negative-border)] text-negative"
          }`}
        >
          <span>{globalNotice.text}</span>
          <button
            type="button"
            onClick={() => setGlobalNotice(null)}
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Hosted Demo Notice */}
      {(isDemoMode || hostedLlmReady) && (
        <div className="surface-card p-5 space-y-1.5 border-accent-border bg-accent-soft">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[14px] font-medium text-ink">Hosted demo mode</h2>
            {activeDemoProvider && (
              <span className="status-pill status-pill-accent">{activeDemoProvider}</span>
            )}
          </div>
          <p className="text-[13px] text-ink-secondary leading-relaxed">
            Inference credentials are pre-configured on the server. You can query documents and run evaluations without entering keys.
          </p>
        </div>
      )}

      {/* Appearance */}
      <section className="surface-card p-6 space-y-4">
        <div>
          <h2 className="text-[15px] font-medium text-ink">Appearance</h2>
          <p className="text-[13px] text-ink-muted mt-0.5">
            Choose light, dark, or match your system setting
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: "light" as const, label: "Light", desc: "Neutral paper surface", icon: Sun },
            { id: "dark" as const, label: "Dark", desc: "Low-glare graphite", icon: Moon },
            { id: "system" as const, label: "System", desc: "Follow OS preference", icon: Laptop },
          ].map((option) => {
            const Icon = option.icon;
            const isSelected = theme === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setTheme(option.id)}
                className={`p-4 rounded-xl border text-left transition-[background-color,border-color] duration-150 ${
                  isSelected
                    ? "bg-accent-soft border-accent-border"
                    : "bg-raised/30 border-hairline hover:border-hairline-strong hover:bg-raised/60"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <Icon
                      className={`w-4 h-4 ${isSelected ? "text-accent" : "text-ink-muted"}`}
                      strokeWidth={1.5}
                    />
                    <span className="text-[13px] font-medium text-ink">{option.label}</span>
                  </div>
                  {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-accent" />}
                </div>
                <p className="text-[12px] text-ink-muted">{option.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Model Providers (unified hairline-divided card) */}
      <section className="surface-card overflow-hidden">
        <div className="px-6 py-4 border-b border-hairline">
          <h2 className="text-[15px] font-medium text-ink">Model providers</h2>
          <p className="text-[13px] text-ink-muted mt-0.5">
            Add API keys and fetch live model catalogs for pipelines and playground
          </p>
        </div>

        <div className="divide-y divide-hairline">
          {PROVIDER_METAS.map((provider) => {
            const pKey = keys[provider.id] || "";
            const isVisible = Boolean(showKeys[provider.id]);
            const isConfigured = Boolean(isKeyConfigured[provider.id]);
            const models = providerModels[provider.id] || [];
            const isExpanded = Boolean(expandedModels[provider.id]);
            const isLoading = loadingProvider === provider.id;
            const status = providerStatus[provider.id] || {};
            const searchVal = (modelSearch[provider.id] || "").toLowerCase();

            const filteredModels = models.filter(
              (m) =>
                m.model_id.toLowerCase().includes(searchVal) ||
                m.name.toLowerCase().includes(searchVal) ||
                (m.description || "").toLowerCase().includes(searchVal)
            );

            return (
              <div key={provider.id} className="p-6 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 max-w-md min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[14px] font-medium text-ink">{provider.name}</h3>
                      <span className="status-pill">{provider.tag}</span>
                      {isConfigured && (
                        <span className="status-pill status-pill-positive">
                          <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} />
                          Configured
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] text-ink-secondary">{provider.description}</p>
                    <div className="flex items-center gap-2 text-[12px] font-mono text-ink-muted">
                      <span>{provider.envVar}</span>
                      <span>·</span>
                      <a
                        href={provider.docsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:text-ink transition-colors font-sans"
                      >
                        Get key
                        <ExternalLink className="w-3 h-3" strokeWidth={1.5} />
                      </a>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
                    <div className="relative w-full sm:w-60">
                      <input
                        id={`api-key-${provider.id}`}
                        type={isVisible ? "text" : "password"}
                        value={pKey}
                        onChange={(e) => handleKeyChange(provider.id, e.target.value)}
                        placeholder={provider.placeholder}
                        className="input-field w-full pr-9 font-mono text-[12px]"
                        aria-label={`${provider.name} API key`}
                      />
                      <button
                        type="button"
                        onClick={() => toggleShowKey(provider.id)}
                        aria-label={isVisible ? "Hide key" : "Show key"}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-md text-ink-muted hover:text-ink transition-colors"
                      >
                        {isVisible ? (
                          <EyeOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                        ) : (
                          <Eye className="w-3.5 h-3.5" strokeWidth={1.5} />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fetchModelsForProvider(provider.id, true)}
                        disabled={isLoading}
                        className="btn-secondary"
                      >
                        {isLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />}
                        {isLoading ? "Fetching..." : "Fetch models"}
                      </button>

                      {models.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedModels((prev) => ({
                              ...prev,
                              [provider.id]: !prev[provider.id],
                            }))
                          }
                          className="btn-secondary !px-2.5 font-mono tabular-nums text-[12px]"
                          aria-label={isExpanded ? "Collapse models" : "Expand models"}
                        >
                          <span>{models.length}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.5} />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.5} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {status.success && (
                  <div className="text-[12px] font-mono text-positive flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                    {status.success}
                  </div>
                )}

                {status.error && (
                  <div className="text-[12px] font-mono text-negative flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                    {status.error}
                  </div>
                )}

                {models.length > 0 && isExpanded && (
                  <div className="pt-4 border-t border-hairline space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-[12px] text-ink-muted font-mono tabular-nums">
                        {filteredModels.length} of {models.length} models
                      </span>
                      <div className="relative w-full sm:w-56">
                        <Search
                          className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
                          strokeWidth={1.5}
                        />
                        <input
                          type="text"
                          placeholder="Search"
                          value={modelSearch[provider.id] || ""}
                          onChange={(e) =>
                            setModelSearch((prev) => ({
                              ...prev,
                              [provider.id]: e.target.value,
                            }))
                          }
                          className="input-field w-full !h-8 pl-8 text-[12px]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                      {filteredModels.map((m) => {
                        const isCopied = copiedModelId === m.model_id;
                        const isEmbedding = m.type === "embedding";
                        const isAudio = m.type === "audio";
                        return (
                          <div
                            key={m.model_id}
                            className="surface-raised p-3 flex flex-col justify-between gap-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className="font-mono text-[12px] text-ink truncate"
                                title={m.model_id}
                              >
                                {m.model_id}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyModelId(m.model_id)}
                                className="text-ink-muted hover:text-ink transition-colors shrink-0"
                                title="Copy model ID"
                                aria-label={`Copy ${m.model_id}`}
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-positive" strokeWidth={1.5} />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                                )}
                              </button>
                            </div>
                            <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted tabular-nums">
                              <span>
                                {isEmbedding
                                  ? `Embed ${m.dimension || 768}d`
                                  : isAudio
                                  ? "Audio"
                                  : "Chat"}
                              </span>
                              {m.context_window && (
                                <span>
                                  {m.context_window >= 1000
                                    ? `${m.context_window / 1000}k ctx`
                                    : `${m.context_window} ctx`}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Local Infrastructure: Ollama + Chroma DB */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="surface-card p-6 space-y-4">
          <div>
            <h2 className="text-[15px] font-medium text-ink">Ollama local server</h2>
            <p className="text-[13px] text-ink-muted mt-0.5">
              Connect to local models without external API keys
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ollama-url" className="text-[12px] text-ink-secondary block">
              Base URL
            </label>
            <div className="flex items-center gap-2">
              <input
                id="ollama-url"
                type="text"
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
                className="input-field flex-1 font-mono text-[12px]"
              />
              <button
                type="button"
                onClick={() => fetchModelsForProvider("ollama", true)}
                disabled={loadingProvider === "ollama"}
                className="btn-secondary shrink-0"
              >
                {loadingProvider === "ollama" ? "Checking..." : "Discover"}
              </button>
            </div>
          </div>

          {providerStatus["ollama"]?.success && (
            <div className="text-[12px] font-mono text-positive">
              {providerStatus["ollama"].success}
            </div>
          )}
          {providerStatus["ollama"]?.error && (
            <div className="text-[12px] font-mono text-negative">
              {providerStatus["ollama"].error}
            </div>
          )}
        </section>

        <section className="surface-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-medium text-ink">Chroma DB storage</h2>
              <p className="text-[13px] text-ink-muted mt-0.5">
                Persistent on-disk vector store
              </p>
            </div>
            <span className="status-pill status-pill-positive shrink-0">Active</span>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="chroma-dir" className="text-[12px] text-ink-secondary block">
              Persist directory
            </label>
            <input
              id="chroma-dir"
              type="text"
              value={chromaDirectory}
              onChange={(e) => setChromaDirectory(e.target.value)}
              className="input-field w-full font-mono text-[12px]"
            />
            <p className="text-[12px] font-mono text-ink-muted">
              Collection: rag_studio_chunks (HNSW cosine)
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
