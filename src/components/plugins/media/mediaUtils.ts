export function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function formatOffsetLabel(offsetMs: number): string {
  if (offsetMs === 0) return "0.0s";
  const sec = (offsetMs / 1000).toFixed(1);
  return offsetMs > 0 ? `+${sec}s` : `${sec}s`;
}

export function isHlsStreamUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const low = url.trim().toLowerCase();
  return low.includes(".m3u8");
}

export function isLegacyPlaylistUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const low = url.trim().toLowerCase();
  return low.includes(".pls") || low.endsWith(".asx");
}
