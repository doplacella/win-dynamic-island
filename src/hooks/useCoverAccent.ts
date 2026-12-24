import { useEffect, useState } from "react";
import {
  deriveCoverAccentPair,
  type AdaptedAccentPair,
} from "../utils/mediaAccentCore";

const MAX_COVER_CACHE_ENTRIES = 64;
const SAMPLE_SIZE = 24;
const coverAccentCache = new Map<string, AdaptedAccentPair | null>();

function rememberCoverAccent(key: string, value: AdaptedAccentPair | null): void {
  if (coverAccentCache.size >= MAX_COVER_CACHE_ENTRIES) {
    const oldest = coverAccentCache.keys().next().value;
    if (oldest !== undefined) {
      coverAccentCache.delete(oldest);
    }
  }
  coverAccentCache.set(key, value);
}

/**
 * Rileva se il nodo passato vive dentro una superficie scura (`dark` / `.wdi-surface-dark`),
 * aggiornandosi in tempo reale quando l'utente cambia tema o finish della barra.
 */
export function useIsDarkSurface(node: HTMLElement | null): boolean {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === "undefined") return true;
    return document.documentElement.classList.contains("dark");
  });

  useEffect(() => {
    const readTone = (): boolean => {
      if (node) {
        return node.closest(".dark, .wdi-surface-dark") !== null;
      }
      if (typeof document !== "undefined") {
        return document.documentElement.classList.contains("dark");
      }
      return true;
    };

    setIsDark(readTone());

    const observer = new MutationObserver(() => {
      setIsDark(readTone());
    });

    const surfaceHost = node?.closest(".wdi-surface-dark, .wdi-surface-light");
    if (surfaceHost) {
      observer.observe(surfaceHost, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }
    if (typeof document !== "undefined") {
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    return () => {
      observer.disconnect();
    };
  }, [node]);

  return isDark;
}

/**
 * Estrae una coppia di accenti leggibili (chiaro/scuro) dalla copertina tramite
 * campionamento 24×24 su `<canvas>` offscreen con cache in memoria.
 * Se l'immagine è protetta da CORS o monocromatica, restituisce `null`.
 */
export function useCoverAccent(
  imageSrc: string | null | undefined
): AdaptedAccentPair | null {
  const trimmed = imageSrc?.trim() || "";
  const [accent, setAccent] = useState<AdaptedAccentPair | null>(() => {
    if (!trimmed) return null;
    return coverAccentCache.get(trimmed) ?? null;
  });

  useEffect(() => {
    if (!trimmed) {
      setAccent(null);
      return;
    }

    if (coverAccentCache.has(trimmed)) {
      setAccent(coverAccentCache.get(trimmed) ?? null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    if (/^https?:\/\//i.test(trimmed)) {
      img.crossOrigin = "anonymous";
    }

    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          rememberCoverAccent(trimmed, null);
          setAccent(null);
          return;
        }
        ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const pair = deriveCoverAccentPair(data, 1);
        rememberCoverAccent(trimmed, pair);
        if (!cancelled) {
          setAccent(pair);
        }
      } catch {
        rememberCoverAccent(trimmed, null);
        if (!cancelled) {
          setAccent(null);
        }
      }
    };

    img.onerror = () => {
      rememberCoverAccent(trimmed, null);
      if (!cancelled) {
        setAccent(null);
      }
    };

    img.src = trimmed;

    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
    };
  }, [trimmed]);

  return accent;
}
