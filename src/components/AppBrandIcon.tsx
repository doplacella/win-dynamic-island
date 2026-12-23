import React, { useId } from "react";

export const AppBrandIcon: React.FC<{ className?: string }> = ({
  className = "h-8 w-8 shrink-0",
}) => {
  const clipId = `wdi-brand-cut-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 1024 1024" className={className} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <path d="M 0 -176.13 L 204.03 -176.13 L 512.00 304.36 L 819.97 -176.13 L 1024 -176.13 L 1024 1024 L 0 1024 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <circle cx="512" cy="512" r="491.52" fill="#0EA5E9" />
        <circle cx="512" cy="512" r="368.64" fill="#FFFFFF" />
      </g>
      <circle cx="512" cy="429.44" r="288" fill="#0EA5E9" />
      <rect
        x="348.32"
        y="266"
        width="327.36"
        height="163.68"
        rx="81.84"
        ry="81.84"
        fill="#09090B"
      />
    </svg>
  );
};
