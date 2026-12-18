import React, { useState, useEffect, useRef } from "react";
import {
  Upload,
  FileText,
  Trash2,
  Eye,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Search,
  X,
  AlertTriangle,
} from "lucide-react";
import { api } from "../services/api";
import { DocumentItem } from "../types";

const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

export const DocumentsScreen: React.FC = () => {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedDocPreview, setSelectedDocPreview] = useState<any>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [documentToDelete, setDocumentToDelete] = useState<DocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notification, setNotification] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [reindexingId, setReindexingId] = useState<string | null>(null);

  useEffect(() => {
    loadDocuments();
  }, []);

  const showNotification = (type: "success" | "error", text: string) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  };

  const loadDocuments = async () => {
    try {
      setLoading(true);
      const res = await api.getDocuments();
      setDocuments(res);
    } catch (e) {
      console.error(e);
      showNotification("error", "Failed to load documents");
    } finally {
      setLoading(false);
    }
  };

  const handleReindex = async (doc: DocumentItem) => {
    try {
      setReindexingId(doc.id);
      const res = await api.reindexDocument(doc.id);
      showNotification(
        "success",
        `Re-indexed "${doc.file_name}" (${res.reindexed_chunks} chunks)`
      );
      await loadDocuments();
    } catch (e: any) {
      console.error(e);
      showNotification("error", e.message || `Failed to re-index ${doc.file_name}`);
    } finally {
      setReindexingId(null);
    }
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      setUploading(true);
      const fileArray = Array.from(files);
      await api.uploadDocuments(fileArray);
      await loadDocuments();
      showNotification("success", `Uploaded ${fileArray.length} file${fileArray.length === 1 ? "" : "s"}`);
    } catch (e) {
      console.error(e);
      showNotification("error", "Upload failed. Check file format and size");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleOpenPreview = async (docId: string) => {
    try {
      setPreviewLoading(true);
      const preview = await api.getDocumentPreview(docId);
      setSelectedDocPreview(preview);
    } catch (e) {
      console.error(e);
      showNotification("error", "Failed to load document preview");
    } finally {
      setPreviewLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!documentToDelete) return;
    try {
      setDeleting(true);
      await api.deleteDocument(documentToDelete.id);
      showNotification("success", `Deleted "${documentToDelete.file_name}" and purged its vectors`);
      if (selectedDocPreview?.document_id === documentToDelete.id) {
        setSelectedDocPreview(null);
      }
      setDocumentToDelete(null);
      await loadDocuments();
    } catch (e: any) {
      console.error(e);
      showNotification("error", e.message || "Failed to delete document");
    } finally {
      setDeleting(false);
    }
  };

  const filteredDocs = documents.filter((d) =>
    d.file_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto space-y-6 animate-enter">
      {/* Inline Notification */}
      {notification && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border flex items-center justify-between gap-3 text-[13px] ${
            notification.type === "success"
              ? "bg-[var(--semantic-positive-soft)] border-[var(--semantic-positive-border)] text-positive"
              : "bg-[var(--semantic-negative-soft)] border-[var(--semantic-negative-border)] text-negative"
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            )}
            <span>{notification.text}</span>
          </div>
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
            Documents
          </h1>
          <p className="text-[14px] text-ink-secondary">
            Ingest PDF, Word, Markdown, CSV, Excel, or text files into the vector index
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            type="file"
            ref={fileInputRef}
            multiple
            accept=".pdf,.docx,.doc,.txt,.md,.markdown,.csv,.xlsx"
            className="hidden"
            onChange={(e) => handleFileUpload(e.target.files)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="btn-primary"
          >
            <Upload className="w-4 h-4" strokeWidth={1.5} />
            {uploading ? "Indexing..." : "Upload files"}
          </button>
        </div>
      </div>

      {/* Drop Zone */}
      <div
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFileUpload(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`rounded-xl border border-dashed p-6 sm:p-8 text-center cursor-pointer transition-[border-color,background-color] duration-150 ${
          isDragging
            ? "border-accent bg-accent-soft"
            : "border-hairline-strong bg-surface hover:bg-raised/40"
        }`}
      >
        <Upload className="w-5 h-5 text-ink-muted mx-auto mb-2.5" strokeWidth={1.5} />
        <p className="text-[14px] text-ink">
          Drop files here or <span className="text-accent font-medium">browse</span>
        </p>
        <p className="text-[12px] text-ink-muted mt-1 font-mono">
          pdf · docx · md · txt · csv · xlsx
        </p>
      </div>

      {/* Search & Count */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search"
            className="input-field w-full pl-9"
          />
        </div>
        <div className="text-[12px] text-ink-muted font-mono tabular-nums">
          {filteredDocs.length} of {documents.length} documents
        </div>
      </div>

      {/* Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-hairline text-[12px] text-ink-muted">
                <th className="py-3 px-5 font-normal">Name</th>
                <th className="py-3 px-4 font-normal">Format</th>
                <th className="py-3 px-4 font-normal text-right">Pages</th>
                <th className="py-3 px-4 font-normal text-right">Size</th>
                <th className="py-3 px-4 font-normal">Status</th>
                <th className="py-3 px-5 font-normal text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-[13px]">
              {!loading &&
                filteredDocs.map((doc) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-raised/40 transition-colors duration-150"
                  >
                    <td className="py-3 px-5 font-medium text-ink">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.5} />
                        <span className="truncate max-w-xs sm:max-w-sm">{doc.file_name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] text-ink-muted">
                      {String(doc.file_type || "").toLowerCase()}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] tabular-nums text-ink-secondary text-right">
                      {doc.page_count}
                    </td>
                    <td className="py-3 px-4 font-mono text-[12px] tabular-nums text-ink-secondary text-right">
                      {formatFileSize(doc.file_size)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`status-pill ${
                          doc.processing_status === "Ready"
                            ? "status-pill-positive"
                            : doc.processing_status === "Failed"
                            ? "status-pill-negative"
                            : "status-pill-accent"
                        }`}
                      >
                        {doc.processing_status}
                      </span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleReindex(doc)}
                          disabled={reindexingId === doc.id}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-raised transition-colors disabled:opacity-45"
                          title="Re-index document"
                          aria-label={`Re-index ${doc.file_name}`}
                        >
                          <RefreshCw
                            className={`w-4 h-4 ${reindexingId === doc.id ? "animate-spin text-accent" : ""}`}
                            strokeWidth={1.5}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPreview(doc.id)}
                          disabled={previewLoading}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-raised transition-colors disabled:opacity-45"
                          title="Inspect parsed chunks"
                          aria-label={`Inspect ${doc.file_name}`}
                        >
                          <Eye className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDocumentToDelete(doc)}
                          className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-ink-muted hover:text-negative hover:bg-[var(--semantic-negative-soft)] transition-colors"
                          title="Delete document"
                          aria-label={`Delete ${doc.file_name}`}
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

              {loading && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[13px] text-ink-muted">
                    Loading documents...
                  </td>
                </tr>
              )}

              {!loading && filteredDocs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[13px] text-ink-muted">
                    {searchQuery ? "No documents match this search" : "No documents uploaded yet"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {documentToDelete && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-md popover-panel p-6 space-y-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-negative shrink-0 mt-0.5" strokeWidth={1.5} />
              <div className="space-y-1">
                <h2 className="text-[16px] font-medium text-ink">Delete document</h2>
                <p className="text-[13px] text-ink-secondary leading-relaxed">
                  Permanently remove{" "}
                  <span className="font-mono text-ink">{documentToDelete.file_name}</span>, its{" "}
                  <span className="font-mono tabular-nums text-ink">
                    {documentToDelete.page_count}
                  </span>{" "}
                  page{documentToDelete.page_count === 1 ? "" : "s"}, and all vectors in Chroma DB.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => setDocumentToDelete(null)}
                disabled={deleting}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="btn-danger"
              >
                {deleting ? "Deleting..." : "Delete document"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chunk Preview Modal */}
      {selectedDocPreview && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-3xl max-h-[85dvh] popover-panel flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-[15px] font-medium text-ink truncate">
                  {selectedDocPreview.file_name}
                </h2>
                <p className="text-[12px] text-ink-muted">Sample indexed chunks</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDocPreview(null)}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-raised transition-colors shrink-0"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {selectedDocPreview.sample_chunks?.map((c: any) => (
                <div
                  key={c.chunk_id}
                  className="surface-raised p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px] font-mono">
                    <span className="citation-tag">[{c.chunk_index + 1}]</span>
                    <span className="text-ink-muted tabular-nums">
                      p.{c.page_number} · {c.section_path || "Main"} · {c.token_count} tok
                    </span>
                  </div>
                  <p className="text-[12px] font-mono text-ink-secondary leading-relaxed whitespace-pre-wrap">
                    {c.content}
                  </p>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 border-t border-hairline flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const doc = documents.find((d) => d.id === selectedDocPreview.document_id);
                  if (doc) setDocumentToDelete(doc);
                }}
                className="btn-danger-ghost"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                Delete
              </button>
              <button
                type="button"
                onClick={() => setSelectedDocPreview(null)}
                className="btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
