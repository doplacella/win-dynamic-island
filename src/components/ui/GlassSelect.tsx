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
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const highlightIdxRef = useRef(0);

  const [open, setOpen] = useState(false);
  const [isDarkContext, setIsDarkContext] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  highlightIdxRef.current = highlightIdx;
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

    const estHeight = Math.min(240, optionsRef.current.length * 32 + 12);
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < estHeight && spaceAbove > spaceBelow;
    const width = Math.max(rect.width, 148);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const maxHeight = Math.min(240, Math.max(120, openUp ? spaceAbove - 4 : spaceBelow - 4));

    setMenuStyle({
      position: "fixed",
      left,
      width,
      maxHeight,
      top: openUp ? undefined : rect.bottom + 5,
      bottom: openUp ? window.innerHeight - rect.top + 5 : undefined,
      zIndex: 9999,
      opacity: 1,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const idx = optionsRef.current.findIndex((o) => o.value === value);
    const nextIdx = idx >= 0 ? idx : 0;
    setHighlightIdx(nextIdx);
    highlightIdxRef.current = nextIdx;

    // Centra l'opzione corrente solo all'apertura per selezione rapida su elenchi lunghi (es. 00:00–23:00)
    const rafId = window.requestAnimationFrame(() => {
      const target = optionRefs.current[nextIdx];
      target?.scrollIntoView({ block: "center" });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, options.length, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target;
      if (target instanceof Node) {
        if (
          triggerRef.current?.contains(target) ||
          menuRef.current?.contains(target)
        ) {
          return;
        }
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      const opts = optionsRef.current;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (!opts.length) return;
        const next = (highlightIdxRef.current + 1) % opts.length;
        setHighlightIdx(next);
        optionRefs.current[next]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (!opts.length) return;
        const next = (highlightIdxRef.current - 1 + opts.length) % opts.length;
        setHighlightIdx(next);
        optionRefs.current[next]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const chosen = opts[highlightIdxRef.current];
        if (chosen) {
          onChangeRef.current(chosen.value);
          setOpen(false);
        }
      }
    };
    const onScroll = (e: Event) => {
      const target = e.target;
      // Non chiudere quando l'utente sta scorrendo il menu interno (es. tendine orarie 00:00–23:00)
      if (
        target instanceof Node &&
        menuRef.current &&
        (menuRef.current === target || menuRef.current.contains(target))
      ) {
        return;
      }
      const trigger = triggerRef.current;
      if (!trigger) {
        setOpen(false);
        return;
      }
      const rect = trigger.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setOpen(false);
        return;
      }
      updatePosition();
    };
    const onResize = () => updatePosition();

    window.addEventListener("mousedown", onPointerDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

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
        className={`wdi-accent-focus-ring flex min-w-0 items-center justify-between gap-1.5 border border-black/12 bg-white/75 font-semibold text-zinc-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] outline-none transition hover:border-black/22 hover:bg-white/95 disabled:opacity-45 dark:border-white/12 dark:bg-zinc-900/75 dark:text-zinc-100 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:border-white/22 dark:hover:bg-zinc-900/95 cursor-pointer ${sizeClass} ${className}`}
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
            className={`wdi-glass-popover overflow-y-auto overscroll-contain rounded-xl border p-1 transition-opacity duration-100 ${
              isDarkContext
                ? "dark border-white/14 bg-zinc-900/95 text-zinc-100"
                : "border-zinc-900/12 bg-white/95 text-zinc-900"
            }`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightIdx;
              return (
                <button
                  key={opt.value}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseMove={() => {
                    if (highlightIdxRef.current !== idx) {
                      setHighlightIdx(idx);
                    }
                  }}
                  onClick={() => {
                    onChangeRef.current(opt.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition cursor-pointer ${
                    size === "xs" ? "text-[9.5px]" : size === "md" ? "text-xs" : "text-[10.5px]"
                  } ${
                    isSelected
                      ? "wdi-accent-chip font-bold"
                      : isHighlighted
                      ? isDarkContext
                        ? "bg-white/10"
                        : "bg-black/6"
                      : "hover:bg-black/5 dark:hover:bg-white/8"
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
