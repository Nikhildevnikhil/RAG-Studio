import React from "react";

interface RagLogoProps {
  className?: string;
  size?: number;
}

/**
 * Flat geometric mark representing ranked retrieval passages
 * indexed beside a vertical citation spine. Single-color ink + teal accent.
 */
export const RagLogo: React.FC<RagLogoProps> = ({ className = "", size = 28 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="RAG Studio"
    >
      <rect
        width="32"
        height="32"
        rx="8"
        fill="var(--bg-surface-elevated)"
        stroke="var(--border-default)"
        strokeWidth="1"
      />
      <rect x="7" y="9" width="18" height="2.5" rx="1.25" fill="var(--accent)" />
      <rect x="7" y="14.75" width="12.5" height="2.5" rx="1.25" fill="var(--text-primary)" fillOpacity="0.82" />
      <rect x="7" y="20.5" width="8.5" height="2.5" rx="1.25" fill="var(--text-muted)" />
      <rect x="22.5" y="14.75" width="2.5" height="8.25" rx="1.25" fill="var(--text-muted)" fillOpacity="0.55" />
    </svg>
  );
};

export default RagLogo;
