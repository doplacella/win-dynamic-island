import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface GlassSelectOption {
  value: string;
  label: string;
  description?: string;
}

export interface GlassSelectProps {
  value: string;
  options: GlassSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  size?: "xs" | "sm" | "md";
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export const GlassSelect: React.FC<GlassSelectProps> = ({
  value,
  options,
  onChange,
  disabled = false,
  size = "sm",
  placeholder = "Seleziona...",
  ariaLabel,
  className = "",
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [isDarkContext, setIsDarkContext] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({
    opacity: 0,
  });

  const selectedOption = options.find((o) => o.value === value) ?? null;

  const updatePosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const dark = Boolean(
      trigger.closest(".wdi-surface-dark") ||
        (trigger.closest(".wdi-surface-light")
          ? false
          : document.documentElement.classList.contains("dark"))
    );
    setIsDarkContext(dark);

    const estHeight = Math.min(220, options.length * 32 + 12);
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const openUp = spaceBelow < estHeight && rect.top > estHeight;

    setMenuStyle({
      position: "fixed",
      left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 160) - 8)),
      width: Math.max(rect.width, 148),
      maxHeight: Math.min(220, Math.max(120, openUp ? rect.top - 12 : spaceBelow)),
      top: openUp ? undefined : rect.bottom + 5,
      bottom: openUp ? window.innerHeight - rect.top + 5 : undefined,
      zIndex: 9999,
      opacity: 1,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const idx = options.findIndex((o) => o.value === value);
    setHighlightIdx(idx >= 0 ? idx : 0);
  }, [open, options.length, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightIdx((p) => (options.length ? (p + 1) % options.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightIdx((p) =>
          options.length ? (p - 1 + options.length) % options.length : 0
        );
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const chosen = options[highlightIdx];
        if (chosen) {
          onChange(chosen.value);
          setOpen(false);
        }
      }
    };
    const onClose = () => setOpen(false);

    window.addEventListener("mousedown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", onClose, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [open, options, highlightIdx, onChange]);

  const sizeClass =
    size === "xs"
      ? "px-2 py-0.5 text-[9px] rounded-lg"
      : size === "md"
      ? "px-2.5 py-1.5 text-xs rounded-xl"
      : "px-2 py-1 text-[10px] rounded-lg";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled) setOpen((v) => !v);
        }}
        className={`flex min-w-0 items-center justify-between gap-1.5 border border-black/12 bg-white/75 font-semibold text-zinc-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] outline-none transition hover:border-black/22 hover:bg-white/95 focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:opacity-45 dark:border-white/12 dark:bg-zinc-900/75 dark:text-zinc-100 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:border-white/22 dark:hover:bg-zinc-900/95 cursor-pointer ${sizeClass} ${className}`}
      >
        <span className="min-w-0 flex-1 truncate text-left">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          className={`h-3 w-3 shrink-0 opacity-65 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={menuStyle}
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className={`wdi-glass-popover overflow-y-auto rounded-xl border p-1 transition-opacity duration-100 ${
              isDarkContext
                ? "dark border-white/14 bg-zinc-900/92 text-zinc-100"
                : "border-zinc-900/12 bg-white/92 text-zinc-900"
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightIdx;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  style={
                    isSelected
                      ? { backgroundColor: "var(--wdi-accent-soft)", color: "var(--wdi-accent)" }
                      : undefined
                  }
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition cursor-pointer ${
                    size === "xs" ? "text-[9.5px]" : size === "md" ? "text-xs" : "text-[10.5px]"
                  } ${
                    isSelected
                      ? "font-bold"
                      : isHighlighted
                      ? isDarkContext
                        ? "bg-white/10"
                        : "bg-black/[0.06]"
                      : "hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{opt.label}</div>
                    {opt.description && (
                      <div className="truncate text-[9px] font-normal opacity-65">
                        {opt.description}
                      </div>
                    )}
                  </div>
                  {isSelected && (
                    <svg
                      className="h-3 w-3 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
};
