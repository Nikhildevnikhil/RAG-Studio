import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { api } from "../services/api";
import { ActivityLogItem, ActivityLogSummary } from "../types";

const EVENT_TYPE_OPTIONS = [
  "all",
  "register",
  "login_success",
  "login_failed",
  "google_login_success",
  "google_login_failed",
  "logout",
  "logout_all",
  "document_upload",
  "document_delete",
  "document_reindex",
  "pipeline_create",
  "pipeline_update",
  "pipeline_delete",
  "pipeline_reindex",
  "chat_query",
  "chat_conversation_delete",
  "chat_history_clear",
  "dataset_generate",
  "dataset_create",
  "dataset_approve",
  "dataset_delete",
  "eval_run_start",
  "settings_update",
];

function getEventPillClass(eventType: string): string {
  if (eventType.includes("failed")) return "status-pill status-pill-negative";
  if (
    eventType.includes("login_success") ||
    eventType === "register" ||
    eventType === "dataset_approve"
  ) {
    return "status-pill status-pill-positive";
  }
  if (eventType.includes("delete") || eventType.includes("clear")) {
    return "status-pill status-pill-warning";
  }
  if (eventType.includes("settings") || eventType.includes("eval")) {
    return "status-pill status-pill-accent";
  }
  return "status-pill";
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export const ActivityLogsScreen: React.FC = () => {
  const [items, setItems] = useState<ActivityLogItem[]>([]);
  const [summary, setSummary] = useState<ActivityLogSummary | null>(null);
  const [isAdminView, setIsAdminView] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState("");
  const [eventType, setEventType] = useState("all");
  const [userEmail, setUserEmail] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [logsRes, sumRes] = await Promise.all([
        api.getActivityLogs({
          page,
          page_size: 25,
          event_type: eventType,
          search: search.trim() || undefined,
          user_email: isAdminView && userEmail.trim() ? userEmail.trim() : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        }),
        api.getActivityLogSummary(24),
      ]);
      setItems(logsRes.items || []);
      setTotal(logsRes.total || 0);
      setTotalPages(logsRes.total_pages || 1);
      setIsAdminView(Boolean(logsRes.is_admin_view));
      setSummary(sumRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load activity logs.");
    } finally {
      setLoading(false);
    }
  }, [page, eventType, search, userEmail, dateFrom, dateTo, isAdminView]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExport = () => {
    const url = api.getActivityLogsExportUrl({
      event_type: eventType,
      search: search.trim() || undefined,
      user_email: isAdminView && userEmail.trim() ? userEmail.trim() : undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
    });
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5 animate-enter">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">
            Activity Logs
          </h1>
          <p className="text-[13px] text-ink-secondary mt-0.5">
            {isAdminView
              ? "Audit trail across all users, sign-ins, and workspace mutations."
              : "Your sign-in history and workspace actions."}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            className="btn-secondary !h-9"
            disabled={loading}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              strokeWidth={1.5}
            />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="btn-primary !h-9"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: "Events (24h)",
            value: summary?.total_events ?? 0,
            icon: Activity,
            accent: "text-accent",
          },
          {
            label: "Successful Logins",
            value: summary?.login_success ?? 0,
            icon: ShieldCheck,
            accent: "text-[var(--semantic-positive)]",
          },
          {
            label: "Failed Logins",
            value: summary?.login_failed ?? 0,
            icon: ShieldAlert,
            accent: "text-[var(--semantic-negative)]",
          },
          {
            label: "Active Sessions",
            value: summary?.active_sessions ?? 0,
            icon: Users,
            accent: "text-ink-secondary",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="surface-card p-4">
              <div className="flex items-center justify-between text-[12px] text-ink-muted mb-2">
                <span>{card.label}</span>
                <Icon className={`w-4 h-4 ${card.accent}`} strokeWidth={1.5} />
              </div>
              <div className="text-[24px] font-semibold tracking-[-0.02em] font-mono tabular-nums text-ink">
                {card.value.toLocaleString()}
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter bar */}
      <div className="surface-card p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="relative lg:col-span-2">
          <Search
            className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search event, email, path, IP..."
            className="input-field w-full pl-8"
          />
        </div>

        <select
          value={eventType}
          onChange={(e) => {
            setPage(1);
            setEventType(e.target.value);
          }}
          className="input-field w-full"
          aria-label="Filter by event type"
        >
          {EVENT_TYPE_OPTIONS.map((ev) => (
            <option key={ev} value={ev}>
              {ev === "all" ? "All events" : ev}
            </option>
          ))}
        </select>

        {isAdminView ? (
          <input
            type="text"
            value={userEmail}
            onChange={(e) => {
              setPage(1);
              setUserEmail(e.target.value);
            }}
            placeholder="Filter by user email"
            className="input-field w-full"
          />
        ) : (
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPage(1);
              setDateFrom(e.target.value);
            }}
            className="input-field w-full"
            aria-label="From date"
          />
        )}

        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setPage(1);
            setDateTo(e.target.value);
          }}
          className="input-field w-full"
          aria-label="To date"
        />
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg bg-[var(--semantic-negative-soft)] border border-[var(--semantic-negative-border)] text-[var(--semantic-negative)] text-[13px]">
          {error}
        </div>
      )}

      {/* Logs table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-hairline bg-raised/50 text-[12px] text-ink-muted">
                <th className="py-2.5 px-4 font-medium whitespace-nowrap">Timestamp</th>
                <th className="py-2.5 px-4 font-medium whitespace-nowrap">User</th>
                <th className="py-2.5 px-4 font-medium whitespace-nowrap">Event</th>
                <th className="py-2.5 px-4 font-medium whitespace-nowrap">Path / Resource</th>
                <th className="py-2.5 px-4 font-medium whitespace-nowrap">IP</th>
                <th className="py-2.5 px-4 font-medium whitespace-nowrap">Status</th>
                <th className="py-2.5 px-4 font-medium text-right whitespace-nowrap">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-ink-muted">
                    Loading activity logs...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-ink-muted">
                    No activity logs match your current filters.
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const isExpanded = expandedId === row.id;
                  return (
                    <React.Fragment key={row.id}>
                      <tr className="hover:bg-raised/40 transition-colors">
                        <td className="py-2.5 px-4 font-mono text-[12px] text-ink-secondary whitespace-nowrap tabular-nums">
                          {formatDateTime(row.created_at)}
                        </td>
                        <td className="py-2.5 px-4 text-ink whitespace-nowrap">
                          {row.user_email || <span className="text-ink-muted">anonymous</span>}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className={getEventPillClass(row.event_type)}>
                            {row.event_type}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[12px] text-ink-secondary whitespace-nowrap max-w-[260px] truncate">
                          {row.method ? `${row.method} ` : ""}
                          {row.path || row.resource_type || "—"}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[12px] text-ink-muted whitespace-nowrap">
                          {row.ip_address || "—"}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[12px] whitespace-nowrap">
                          <span
                            className={
                              row.status_code && row.status_code >= 400
                                ? "text-[var(--semantic-negative)]"
                                : "text-[var(--semantic-positive)]"
                            }
                          >
                            {row.status_code ?? "—"}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : row.id)}
                            className="btn-ghost !h-7 !px-2 text-[12px]"
                          >
                            <span>{isExpanded ? "Hide" : "View"}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.5} />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.5} />
                            )}
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-raised/30">
                          <td colSpan={7} className="p-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
                              <div className="space-y-1">
                                <div>
                                  <span className="text-ink-muted">Resource: </span>
                                  <span className="font-mono text-ink">
                                    {row.resource_type || "—"}
                                    {row.resource_id ? ` / ${row.resource_id}` : ""}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-ink-muted">User-Agent: </span>
                                  <span className="font-mono text-ink-secondary break-all">
                                    {row.user_agent || "—"}
                                  </span>
                                </div>
                              </div>
                              <div>
                                <div className="text-ink-muted mb-1">Sanitized Metadata</div>
                                <pre className="p-2.5 rounded-lg bg-canvas border border-hairline font-mono text-[11px] text-ink-secondary overflow-x-auto max-h-40">
                                  {JSON.stringify(row.details || {}, null, 2)}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        <div className="border-t border-hairline px-4 py-3 flex items-center justify-between text-[12px] text-ink-muted">
          <span>
            Showing {items.length} of {total.toLocaleString()} events (Page {page} of {totalPages})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="btn-secondary !h-8 !px-2.5"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="btn-secondary !h-8 !px-2.5"
              aria-label="Next page"
            >
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
