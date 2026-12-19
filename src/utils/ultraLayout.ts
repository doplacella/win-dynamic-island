export type UltraSidePillId =
  | "media"
  | "pomodoro"
  | "weather"
  | "mail"
  | "calendar"
  | "whatsapp"
  | "battery";

export type UltraSlotId = UltraSidePillId | "privacy" | "expand";

export const ULTRA_SIDE_ORDER: readonly UltraSidePillId[] = [
  "media",
  "pomodoro",
  "weather",
  "mail",
  "calendar",
  "whatsapp",
  "battery",
];

const ULTRA_SIDE_META: Record<
  UltraSidePillId,
  { weight: number; preferSide: "left" | "right" }
> = {
  media: { weight: 120, preferSide: "left" },
  calendar: { weight: 105, preferSide: "right" },
  pomodoro: { weight: 50, preferSide: "left" },
  battery: { weight: 48, preferSide: "right" },
  weather: { weight: 44, preferSide: "left" },
  mail: { weight: 38, preferSide: "right" },
  whatsapp: { weight: 38, preferSide: "right" },
};

const ULTRA_ORDER_INDEX: Record<UltraSidePillId, number> = {
  media: 0,
  pomodoro: 1,
  weather: 2,
  mail: 3,
  calendar: 4,
  whatsapp: 5,
  battery: 6,
};

export const ULTRA_EXPAND_EST_WIDTH = 38;

export function getDefaultUltraSideOrder(id: UltraSidePillId): number {
  const meta = ULTRA_SIDE_META[id];
  const idx = ULTRA_ORDER_INDEX[id];
  return meta.preferSide === "left" ? 10 + idx : 60 + idx;
}

/**
 * Divide le pillole attive ai lati sinistro e destro dei LED privacy centrali
 * mantenendo il bilanciamento visivo (peso stimato statico per evitare salti
 * durante i testi live/karaoke) e un ordine canonico coerente per ciascun lato.
 */
export function partitionUltraSidePills(
  activeIds: readonly UltraSidePillId[],
  includeExpandOnRight = true
): { left: UltraSidePillId[]; right: UltraSidePillId[] } {
  const unique = ULTRA_SIDE_ORDER.filter((id) => activeIds.includes(id));
  const byWeightDesc = [...unique].sort((a, b) => {
    const wa = ULTRA_SIDE_META[a].weight;
    const wb = ULTRA_SIDE_META[b].weight;
    if (wb !== wa) return wb - wa;
    const pa = ULTRA_SIDE_META[a].preferSide === "left" ? 0 : 1;
    const pb = ULTRA_SIDE_META[b].preferSide === "left" ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return ULTRA_ORDER_INDEX[a] - ULTRA_ORDER_INDEX[b];
  });

  let leftSum = 0;
  let rightSum = includeExpandOnRight ? ULTRA_EXPAND_EST_WIDTH : 0;
  const left: UltraSidePillId[] = [];
  const right: UltraSidePillId[] = [];

  for (const id of byWeightDesc) {
    const meta = ULTRA_SIDE_META[id];
    const putLeft =
      meta.preferSide === "left" ? leftSum <= rightSum : leftSum < rightSum;
    if (putLeft) {
      left.push(id);
      leftSum += meta.weight;
    } else {
      right.push(id);
      rightSum += meta.weight;
    }
  }

  left.sort((a, b) => ULTRA_ORDER_INDEX[a] - ULTRA_ORDER_INDEX[b]);
  right.sort((a, b) => ULTRA_ORDER_INDEX[a] - ULTRA_ORDER_INDEX[b]);
  return { left, right };
}
