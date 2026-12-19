import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ContactNameFormat,
  ContactsPreferences,
  GoogleContactItem,
  GoogleContactsPayload,
  WhatsAppPreferences,
  WhatsAppStatePayload,
} from "../../types/plugins";

const AVATAR_PALETTE = [
  "#0284c7",
  "#4f46e5",
  "#7c3aed",
  "#0d9488",
  "#059669",
  "#d97706",
  "#e11d48",
  "#2563eb",
];

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function normalizeSearch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function shortFirstName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || name;
}

function formatContactName(
  c: GoogleContactItem,
  nameFormat: ContactNameFormat
): string {
  if (nameFormat === "lastFirst") {
    const dnlf = c.displayNameLastFirst?.trim();
    if (dnlf) return dnlf;
    const fam = c.familyName?.trim() ?? "";
    const giv = c.givenName?.trim() ?? "";
    if (fam || giv) {
      return [fam, giv].filter(Boolean).join(" ");
    }
  }
  return c.displayName;
}

function compactContactLabel(
  c: GoogleContactItem,
  nameFormat: ContactNameFormat
): string {
  if (nameFormat === "lastFirst") {
    const fam = c.familyName?.trim();
    if (fam) return fam;
    return shortFirstName(formatContactName(c, "lastFirst"));
  }
  const giv = c.givenName?.trim();
  if (giv) return giv;
  return shortFirstName(c.displayName);
}

const ContactAvatar: React.FC<{
  name: string;
  photoUrl: string | null;
  showPhoto: boolean;
  sizeClass?: string;
  textClass?: string;
}> = ({
  name,
  photoUrl,
  showPhoto,
  sizeClass = "h-8 w-8",
  textClass = "text-[10px]",
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  if (showPhoto && photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover ring-1 ring-black/10 dark:ring-white/15`}
      />
    );
  }

  return (
    <div
      style={{ backgroundColor: getAvatarColor(name) }}
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-2xs ${textClass}`}
    >
      {getInitials(name)}
    </div>
  );
};

interface ContactsExpandedCardProps {
  contacts: GoogleContactsPayload;
  contactsPrefs: ContactsPreferences;
  googleAuthenticated: boolean;
  hasGoogleCredentials: boolean;
  isRefreshingContacts?: boolean;
  onRefreshContacts: () => void;
  onConnectGoogle: () => void;
  onOpenGoogleSettings: () => void;
  onUpdateContactsPrefs: (patch: Partial<ContactsPreferences>) => void;
  onContactAction: (scheme: "whatsapp" | "mailto" | "tel", value: string) => void;
  // WhatsApp notifications (right column)
  whatsapp: WhatsAppStatePayload;
  whatsappPrefs: WhatsAppPreferences;
  isRefreshingWhatsApp?: boolean;
  onRefreshWhatsApp: () => void;
  onOpenWhatsApp: (messageId: string | null) => void;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onClearAll: () => void;
}

export const ContactsExpandedCard: React.FC<ContactsExpandedCardProps> = ({
  contacts,
  contactsPrefs,
  googleAuthenticated,
  hasGoogleCredentials,
  isRefreshingContacts = false,
  onRefreshContacts,
  onConnectGoogle,
  onOpenGoogleSettings,
  onUpdateContactsPrefs,
  onContactAction,
  whatsapp,
  whatsappPrefs,
  isRefreshingWhatsApp = false,
  onRefreshWhatsApp,
  onOpenWhatsApp,
  onMarkAsRead,
  onMarkAllAsRead,
  onClearAll,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<"all" | "phone" | "email">("all");
  const [copiedContactVal, setCopiedContactVal] = useState<string | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const tileRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dragSessionRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    activated: boolean;
    didReorder: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const nameFormat: ContactNameFormat = contactsPrefs.nameFormat ?? "lastFirst";
  const visibleMessages = whatsapp.items.slice(0, whatsappPrefs.maxItems);

  const isFavoriteContact = (c: GoogleContactItem): boolean => {
    if (contactsPrefs.addedFavoriteIds.includes(c.resourceName)) return true;
    return c.isStarred && !contactsPrefs.removedStarredIds.includes(c.resourceName);
  };

  const matchesChannel = (c: GoogleContactItem) => {
    if (channelFilter === "phone") return Boolean(c.phone);
    if (channelFilter === "email") return Boolean(c.email);
    return true;
  };

  const recentContacts = useMemo(() => {
    const ids = contactsPrefs.recentIds ?? [];
    const byId = new Map(contacts.items.map((c) => [c.resourceName, c]));
    return ids
      .map((id) => byId.get(id))
      .filter((c): c is GoogleContactItem => Boolean(c))
      .slice(0, 4);
  }, [contacts.items, contactsPrefs.recentIds]);

  const recordRecentContact = (id: string) => {
    const prev = contactsPrefs.recentIds ?? [];
    const next = [id, ...prev.filter((x) => x !== id)].slice(0, 4);
    onUpdateContactsPrefs({ recentIds: next });
  };

  const favorites = useMemo(() => {
    const favs = contacts.items.filter((c) => isFavoriteContact(c) && matchesChannel(c));
    const orderMap = new Map<string, number>();
    contactsPrefs.orderedFavoriteIds.forEach((id, idx) => orderMap.set(id, idx));

    return favs.sort((a, b) => {
      const ia = orderMap.get(a.resourceName);
      const ib = orderMap.get(b.resourceName);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return formatContactName(a, nameFormat)
        .toLowerCase()
        .localeCompare(formatContactName(b, nameFormat).toLowerCase(), "it");
    });
  }, [
    contacts.items,
    contactsPrefs.addedFavoriteIds,
    contactsPrefs.removedStarredIds,
    contactsPrefs.orderedFavoriteIds,
    channelFilter,
    nameFormat,
  ]);

  const favoritesRef = useRef<GoogleContactItem[]>(favorites);
  favoritesRef.current = favorites;
  const prefsRef = useRef<ContactsPreferences>(contactsPrefs);
  prefsRef.current = contactsPrefs;
  const updatePrefsRef = useRef(onUpdateContactsPrefs);
  updatePrefsRef.current = onUpdateContactsPrefs;

  const [localOrder, setLocalOrder] = useState<string[] | null>(null);
  const localOrderRef = useRef<string[] | null>(null);
  localOrderRef.current = localOrder;

  const displayedFavorites = useMemo(() => {
    if (!localOrder) return favorites;
    const byId = new Map(favorites.map((c) => [c.resourceName, c]));
    const ordered: GoogleContactItem[] = [];
    for (const id of localOrder) {
      const item = byId.get(id);
      if (item) {
        ordered.push(item);
        byId.delete(id);
      }
    }
    for (const rest of byId.values()) {
      ordered.push(rest);
    }
    return ordered;
  }, [favorites, localOrder]);

  const searchResults = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    if (!q) return [];
    return contacts.items
      .filter((c) => {
        const n = normalizeSearch(c.displayName);
        const nLast = normalizeSearch(c.displayNameLastFirst ?? "");
        const fam = normalizeSearch(c.familyName ?? "");
        const giv = normalizeSearch(c.givenName ?? "");
        const e = normalizeSearch(c.email ?? "");
        const p = normalizeSearch(c.phone ?? "");
        return (
          (n.includes(q) ||
            nLast.includes(q) ||
            fam.includes(q) ||
            giv.includes(q) ||
            e.includes(q) ||
            p.includes(q)) &&
          matchesChannel(c)
        );
      })
      .sort((a, b) =>
        formatContactName(a, nameFormat)
          .toLowerCase()
          .localeCompare(formatContactName(b, nameFormat).toLowerCase(), "it")
      )
      .slice(0, 40);
  }, [contacts.items, searchQuery, channelFilter, nameFormat]);

  const selectedContact = useMemo(
    () => contacts.items.find((c) => c.resourceName === selectedContactId) ?? null,
    [contacts.items, selectedContactId]
  );

  // Ordinamento contatti preferiti tramite trascinamento Pointer Events (compatibile con WebView2 dragDropEnabled)
  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const sess = dragSessionRef.current;
      if (!sess) return;

      if (e.buttons === 0) {
        if (sess.didReorder && localOrderRef.current) {
          updatePrefsRef.current({ orderedFavoriteIds: localOrderRef.current });
        }
        dragSessionRef.current = null;
        setDraggingId(null);
        setLocalOrder(null);
        return;
      }

      const dx = e.clientX - sess.startX;
      const dy = e.clientY - sess.startY;
      if (!sess.activated) {
        if (Math.hypot(dx, dy) < 6) return;
        sess.activated = true;
        setDraggingId(sess.id);
        setSelectedContactId(null);
        const seedIds = favoritesRef.current.map((c) => c.resourceName);
        localOrderRef.current = seedIds;
        setLocalOrder(seedIds);
      }

      const currentIds =
        localOrderRef.current ?? favoritesRef.current.map((c) => c.resourceName);
      const fromIdx = currentIds.indexOf(sess.id);
      if (fromIdx === -1) return;

      let targetIdx = -1;
      for (let i = 0; i < currentIds.length; i++) {
        const cid = currentIds[i];
        if (cid === sess.id) continue;
        const el = tileRefs.current[cid];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          targetIdx = i;
          break;
        }
      }

      if (targetIdx !== -1 && targetIdx !== fromIdx) {
        const nextOrder = [...currentIds];
        const [moved] = nextOrder.splice(fromIdx, 1);
        nextOrder.splice(targetIdx, 0, moved);
        sess.didReorder = true;
        localOrderRef.current = nextOrder;
        setLocalOrder(nextOrder);
      }
    };

    const handleUp = () => {
      const sess = dragSessionRef.current;
      if (!sess) return;

      if (sess.activated) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
        if (sess.didReorder && localOrderRef.current) {
          updatePrefsRef.current({ orderedFavoriteIds: localOrderRef.current });
        }
      }

      dragSessionRef.current = null;
      setDraggingId(null);
      setLocalOrder(null);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    window.addEventListener("blur", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      window.removeEventListener("blur", handleUp);
    };
  }, []);

  const toggleFavorite = (c: GoogleContactItem) => {
    const id = c.resourceName;
    const currentlyFav = isFavoriteContact(c);
    let nextAdded = [...contactsPrefs.addedFavoriteIds];
    let nextRemoved = [...contactsPrefs.removedStarredIds];
    let nextOrder = [...contactsPrefs.orderedFavoriteIds];

    if (currentlyFav) {
      nextAdded = nextAdded.filter((x) => x !== id);
      if (c.isStarred && !nextRemoved.includes(id)) {
        nextRemoved.push(id);
      }
      nextOrder = nextOrder.filter((x) => x !== id);
      if (selectedContactId === id) setSelectedContactId(null);
    } else {
      nextRemoved = nextRemoved.filter((x) => x !== id);
      if (!c.isStarred && !nextAdded.includes(id)) {
        nextAdded.push(id);
      }
      if (!nextOrder.includes(id)) {
        nextOrder.push(id);
      }
    }

    onUpdateContactsPrefs({
      addedFavoriteIds: nextAdded,
      removedStarredIds: nextRemoved,
      orderedFavoriteIds: nextOrder,
    });
  };

  const handleTileClick = (c: GoogleContactItem) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    recordRecentContact(c.resourceName);
    if (contactsPrefs.defaultClickAction === "whatsapp" && c.phone) {
      onContactAction("whatsapp", c.phone);
      return;
    }
    if (contactsPrefs.defaultClickAction === "email" && c.email) {
      onContactAction("mailto", c.email);
      return;
    }
    setSelectedContactId((prev) =>
      prev === c.resourceName ? null : c.resourceName
    );
  };

  const isSearching = searchQuery.trim().length > 0;
  const gridColsClass =
    contactsPrefs.gridColumns === 4 ? "grid-cols-4" : "grid-cols-3";

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="grid grid-cols-2 items-stretch gap-2.5"
    >
      {/* SEZIONE DI SINISTRA: Contatti preferiti (Google Contacts) + Ricerca + Riordino drag-and-drop */}
      <div className="flex min-w-0 flex-col justify-between rounded-2xl border wdi-accent-card p-2.5">
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Intestazione */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <svg
                role="img"
                aria-label="Contatti preferiti"
                className="wdi-accent-icon h-3.5 w-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <title>Contatti preferiti Google</title>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="3.5" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.5a3.5 3.5 0 0 1 0 7" />
              </svg>
              {googleAuthenticated && favorites.length > 0 && (
                <span className="shrink-0 rounded wdi-accent-chip px-1.5 py-0.2 text-[8.5px] font-bold tabular-nums">
                  {favorites.length}
                </span>
              )}
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              {googleAuthenticated && (
                <button
                  type="button"
                  onClick={onRefreshContacts}
                  title="Sincronizza Google Contacts"
                  className="rounded-full p-1 opacity-75 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
                >
                  <svg
                    className={`h-3 w-3 ${
                      isRefreshingContacts ? "animate-spin wdi-accent-icon" : ""
                    }`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
                    />
                  </svg>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenGoogleSettings}
                title="Impostazioni Contatti & Google"
                className="rounded-full p-1 opacity-70 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
              >
                <svg
                  className="h-3 w-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <circle cx="12" cy="12" r="3" />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
                  />
                </svg>
              </button>
            </div>
          </div>

          {/* Contenuto: non autenticato / scope mancante / griglia preferiti + ricerca */}
          {!googleAuthenticated ? (
            <div className="my-auto flex flex-col items-center justify-center rounded-xl border border-dashed wdi-accent-dashed px-3 py-4 text-center">
              <div className="text-[10.5px] font-bold">Google Contacts</div>
              <div className="mt-0.5 text-[9px] opacity-65">
                Collega l'account Google per vedere i tuoi preferiti e cercare nella rubrica.
              </div>
              <button
                type="button"
                onClick={hasGoogleCredentials ? onConnectGoogle : onOpenGoogleSettings}
                className="wdi-accent-solid mt-2 rounded-lg px-2.5 py-1 text-[9.5px] font-bold shadow-2xs transition cursor-pointer"
              >
                {hasGoogleCredentials ? "Collega Google" : "Configura Google"}
              </button>
            </div>
          ) : !contacts.hasContactsAccess ? (
            <div className="my-auto flex flex-col items-center justify-center rounded-xl border border-dashed border-amber-500/40 bg-amber-500/[0.08] px-3 py-3.5 text-center">
              <div className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                Permesso Contatti richiesto
              </div>
              <div className="mt-0.5 break-words text-[9px] leading-snug opacity-80">
                {contacts.contactsError ||
                  "Ricollega Google e spunta la casella di lettura Contatti."}
              </div>
              <button
                type="button"
                onClick={onConnectGoogle}
                className="mt-2 rounded-lg bg-amber-500 px-2.5 py-1 text-[9.5px] font-bold text-zinc-950 shadow-2xs transition hover:bg-amber-400 cursor-pointer"
              >
                Ricollega Google
              </button>
            </div>
          ) : (
            <>
              {/* Barra ricerca altri contatti */}
              <div className="relative mt-1.5">
                <svg
                  className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 opacity-65"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca altri contatti..."
                  className="w-full rounded-lg border border-black/10 bg-white/75 py-1 pl-6 pr-6 text-[9.5px] font-medium outline-none transition wdi-accent-border-focus/60 dark:border-white/10 dark:bg-white/[0.06]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    title="Pulisci ricerca"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded px-1 text-[10px] font-bold opacity-60 hover:opacity-100 cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="mt-1 flex items-center justify-between gap-1">
                <div className="flex items-center gap-0.5">
                  {(
                    [
                      { id: "all", label: "Tutti" },
                      { id: "phone", label: "Tel" },
                      { id: "email", label: "Email" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setChannelFilter(f.id)}
                      className={`rounded px-1.5 py-0.2 text-[8px] font-bold transition cursor-pointer ${
                        channelFilter === f.id
                          ? "wdi-accent-solid"
                          : "bg-black/[0.05] opacity-75 hover:opacity-100 dark:bg-white/10"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {recentContacts.length > 0 && !isSearching && (
                  <div className="flex items-center gap-0.5 min-w-0">
                    {recentContacts.map((rc) => (
                      <button
                        key={rc.resourceName}
                        type="button"
                        title={`Recente: ${formatContactName(rc, nameFormat)}`}
                        onClick={() => setSelectedContactId(rc.resourceName)}
                        className="wdi-accent-chip wdi-accent-chip-hover rounded-full px-1.5 py-0.2 text-[7.5px] font-bold cursor-pointer"
                      >
                        {compactContactLabel(rc, nameFormat).slice(0, 6)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {contacts.truncated && !contacts.contactsError && (
                <div className="mt-1 rounded-md border wdi-accent-card px-1.5 py-0.5 text-[8px] font-medium wdi-accent-text">
                  Mostrati i primi {contacts.items.length.toLocaleString("it-IT")} contatti Google.
                </div>
              )}

              {contacts.contactsError && (
                <div className="mt-1 flex items-start justify-between gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/15 px-1.5 py-1 text-[8.5px] font-semibold leading-snug text-amber-900 dark:text-amber-200">
                  <span className="min-w-0 flex-1 break-words">
                    {contacts.contactsError}
                  </span>
                  <button
                    type="button"
                    disabled={isRefreshingContacts}
                    onClick={onRefreshContacts}
                    title="Riprova sincronizzazione Contatti"
                    className="shrink-0 rounded bg-amber-500/25 px-1.5 py-0.5 text-[8px] font-bold hover:bg-amber-500/40 disabled:opacity-50 cursor-pointer"
                  >
                    {isRefreshingContacts ? "…" : "Riprova"}
                  </button>
                </div>
              )}

              {/* Corpo: Risultati ricerca oppure Griglia icona Preferiti */}
              {isSearching ? (
                <div className="mt-1.5 max-h-[146px] flex-1 space-y-1 overflow-y-auto pr-0.5">
                  {searchResults.length === 0 ? (
                    <div className="py-5 text-center text-[9.5px] opacity-60">
                      Nessun contatto trovato
                    </div>
                  ) : (
                    searchResults.map((c) => {
                      const fav = isFavoriteContact(c);
                      const label = formatContactName(c, nameFormat);
                      return (
                        <div
                          key={c.resourceName}
                          onClick={() => setSelectedContactId(c.resourceName)}
                          className="wdi-accent-row-hover group flex items-center justify-between gap-1.5 rounded-xl border border-black/5 bg-white/70 px-1.5 py-1 transition dark:border-white/10 dark:bg-white/[0.04] cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <ContactAvatar
                              name={label}
                              photoUrl={c.photoUrl}
                              showPhoto={contactsPrefs.showPhotos}
                              sizeClass="h-6 w-6"
                              textClass="text-[8.5px]"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[10px] font-bold leading-tight">
                                {label}
                              </div>
                              <div className="truncate text-[8.5px] opacity-60">
                                {c.phone || c.email || "Nessun recapito"}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            {c.phone && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onContactAction("whatsapp", c.phone!);
                                }}
                                title="Apri chat WhatsApp"
                                className="rounded px-1 py-0.5 text-[8.5px] font-bold text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-300 cursor-pointer"
                              >
                                WA
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavorite(c);
                              }}
                              title={
                                fav
                                  ? "Rimuovi dai Preferiti"
                                  : "Aggiungi alla griglia Preferiti"
                              }
                              className={`rounded px-1 py-0.5 text-[11px] leading-none transition cursor-pointer ${
                                fav
                                  ? "text-amber-500 hover:bg-amber-500/15"
                                  : "opacity-65 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
                              }`}
                            >
                              {fav ? "★" : "☆"}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : displayedFavorites.length === 0 ? (
                <div className="my-1.5 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed wdi-accent-dashed px-2 py-4 text-center">
                  <div className="text-[10px] font-semibold opacity-80">
                    {contacts.items.length === 0
                      ? isRefreshingContacts
                        ? "Sincronizzazione contatti..."
                        : "Nessun contatto caricato"
                      : "Nessun contatto preferito"}
                  </div>
                  <div className="mt-0.5 text-[8.5px] opacity-65">
                    {contacts.items.length === 0
                      ? "Premi Aggiorna per sincronizzare i contatti da Google."
                      : `${contacts.items.length} contatti disponibili: cercali sopra e premi ☆ per fissarli qui.`}
                  </div>
                  {contacts.items.length === 0 && !isRefreshingContacts && (
                    <button
                      type="button"
                      onClick={onRefreshContacts}
                      className="wdi-accent-solid mt-2 rounded-lg px-2.5 py-1 text-[9px] font-bold shadow-2xs transition cursor-pointer"
                    >
                      Aggiorna
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className={`mt-1.5 grid ${gridColsClass} max-h-[146px] gap-1.5 overflow-y-auto pr-0.5 content-start`}
                >
                  {displayedFavorites.map((c) => {
                    const isDragging = draggingId === c.resourceName;
                    const isSelected = selectedContactId === c.resourceName;
                    const fullLabel = formatContactName(c, nameFormat);
                    const tileLabel = compactContactLabel(c, nameFormat);
                    return (
                      <div
                        key={c.resourceName}
                        ref={(el) => {
                          tileRefs.current[c.resourceName] = el;
                        }}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          if ((e.target as HTMLElement).closest("button")) return;
                          e.stopPropagation();
                          dragSessionRef.current = {
                            id: c.resourceName,
                            startX: e.clientX,
                            startY: e.clientY,
                            activated: false,
                            didReorder: false,
                          };
                        }}
                        onClick={() => handleTileClick(c)}
                        style={
                          isDragging
                            ? {
                                boxShadow: "0 0 0 1.5px var(--wdi-accent)",
                              }
                            : isSelected
                            ? {
                                boxShadow: "0 0 0 1.5px var(--wdi-accent)",
                              }
                            : undefined
                        }
                        title={`${fullLabel}${
                          c.phone ? `\nTel: ${c.phone}` : ""
                        }${c.email ? `\nEmail: ${c.email}` : ""}\nTrascina per riordinare`}
                        className={`group relative flex min-w-0 select-none flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center transition ${
                          isDragging
                            ? "wdi-accent-soft z-20 scale-105 border-transparent opacity-85 cursor-grabbing"
                            : isSelected
                            ? "wdi-accent-soft border-transparent cursor-pointer"
                            : "border-black/5 bg-white/65 hover:bg-white/95 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.1] cursor-grab"
                        }`}
                      >
                        <ContactAvatar
                          name={fullLabel}
                          photoUrl={c.photoUrl}
                          showPhoto={contactsPrefs.showPhotos}
                          sizeClass={
                            contactsPrefs.gridColumns === 4
                              ? "h-7 w-7"
                              : "h-8 w-8"
                          }
                          textClass={
                            contactsPrefs.gridColumns === 4
                              ? "text-[9px]"
                              : "text-[10px]"
                          }
                        />
                        <span className="mt-1 w-full truncate text-[8.5px] font-semibold leading-tight">
                          {tileLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Barra azioni rapide per il contatto selezionato */}
        {selectedContact && (
          <div className="mt-1.5 rounded-xl border wdi-accent-border-strong bg-white/85 px-2 py-1.5 dark:bg-zinc-900/80">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[9.5px] font-bold">
                {formatContactName(selectedContact, nameFormat)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedContactId(null)}
                className="rounded px-1 text-[10px] font-bold opacity-60 hover:opacity-100 cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="mt-1 flex items-center gap-1">
              {selectedContact.phone && (
                <button
                  type="button"
                  onClick={() =>
                    onContactAction("whatsapp", selectedContact.phone!)
                  }
                  className="flex-1 rounded-lg bg-emerald-500 px-1.5 py-0.5 text-[8.5px] font-bold text-white transition hover:bg-emerald-400 cursor-pointer"
                >
                  WhatsApp
                </button>
              )}
              {selectedContact.email && (
                <button
                  type="button"
                  onClick={() =>
                    onContactAction("mailto", selectedContact.email!)
                  }
                  className="wdi-accent-solid flex-1 rounded-lg px-1.5 py-0.5 text-[8.5px] font-bold transition cursor-pointer"
                >
                  Email
                </button>
              )}
              {selectedContact.phone && (
                <button
                  type="button"
                  onClick={() => onContactAction("tel", selectedContact.phone!)}
                  className="rounded-lg border border-black/10 bg-black/[0.04] px-1.5 py-0.5 text-[8.5px] font-bold transition hover:bg-black/10 dark:border-white/15 dark:bg-white/[0.06] cursor-pointer"
                >
                  Tel
                </button>
              )}
              {(selectedContact.phone || selectedContact.email) && (
                <button
                  type="button"
                  onClick={() => {
                    const val = selectedContact.phone || selectedContact.email || "";
                    navigator.clipboard?.writeText(val).catch(() => {});
                    setCopiedContactVal(selectedContact.resourceName);
                    window.setTimeout(() => setCopiedContactVal(null), 1400);
                  }}
                  title="Copia numero o email negli appunti"
                  className="rounded-lg border border-black/10 bg-black/[0.04] px-1.5 py-0.5 text-[8.5px] font-bold transition hover:bg-black/10 dark:border-white/15 dark:bg-white/[0.06] cursor-pointer"
                >
                  {copiedContactVal === selectedContact.resourceName ? "OK!" : "Copia"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* SEZIONE DI DESTRA: Notifiche WhatsApp */}
      <div className="flex min-w-0 flex-col justify-between rounded-2xl border wdi-accent-card p-2.5">
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Intestazione */}
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 min-w-0">
              <svg
                role="img"
                aria-label="Notifiche WhatsApp"
                className="wdi-accent-icon h-3.5 w-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <title>Notifiche WhatsApp</title>
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"
                />
              </svg>
              {whatsapp.unreadCount > 0 && (
                <span className="shrink-0 rounded bg-emerald-500 px-1.5 py-0.2 text-[8px] font-bold tabular-nums text-white shadow-2xs">
                  {whatsapp.unreadCount}
                </span>
              )}
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              {whatsapp.unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllAsRead}
                  title="Segna tutti i messaggi come letti"
                  className="rounded-lg px-1 py-0.5 text-[8.5px] font-semibold text-emerald-700 transition hover:bg-emerald-500/15 dark:text-emerald-300 cursor-pointer"
                >
                  Letti
                </button>
              )}

              {whatsapp.items.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  title="Svuota notifiche dalla linguetta"
                  className="rounded-lg px-1 py-0.5 text-[8.5px] font-semibold text-rose-600 opacity-80 transition hover:bg-rose-500/15 hover:opacity-100 dark:text-rose-400 cursor-pointer"
                >
                  Pulisci
                </button>
              )}

              <button
                type="button"
                onClick={onRefreshWhatsApp}
                title="Aggiorna notifiche WhatsApp"
                className="rounded-full p-1 opacity-75 transition wdi-accent-row-hover hover:opacity-100 cursor-pointer"
              >
                <svg
                  className={`h-3 w-3 ${
                    isRefreshingWhatsApp ? "animate-spin wdi-accent-icon" : ""
                  }`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0 0 19.95 13M18.36 5.64A9 9 0 0 0 4.05 11"
                  />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => onOpenWhatsApp(null)}
                title="Apri WhatsApp"
                className="rounded-lg wdi-accent-solid px-1.5 py-0.5 text-[8.5px] font-bold shadow-xs transition cursor-pointer"
              >
                Apri
              </button>
            </div>
          </div>

          {/* Elenco notifiche WhatsApp */}
          {visibleMessages.length === 0 ? (
            <div className="my-auto flex flex-col items-center justify-center rounded-xl border border-dashed wdi-accent-dashed px-3 py-4 text-center">
              <div className="text-[10.5px] font-semibold opacity-80">
                Nessun messaggio WhatsApp
              </div>
              <div className="mt-0.5 text-[9px] opacity-60">
                I nuovi messaggi ricevuti da WhatsApp Desktop o Web appariranno qui in tempo reale.
              </div>
            </div>
          ) : (
            <div className="mt-1.5 max-h-[178px] flex-1 space-y-1 overflow-y-auto pr-0.5">
              {visibleMessages.map((item) => (
                <div
                  key={item.id}
                  onClick={() => onOpenWhatsApp(item.id)}
                  title="Clicca per aprire WhatsApp e segnare come letto"
                  className={`group flex items-start justify-between gap-1.5 rounded-xl border px-2 py-1.5 transition cursor-pointer ${
                    item.unread
                      ? "wdi-accent-border-strong wdi-accent-soft wdi-accent-soft-hover"
                      : "wdi-accent-row-hover border-black/5 bg-white/65 dark:border-white/10 dark:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-start gap-1.5 min-w-0 flex-1">
                    <div
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[8.5px] font-bold ${
                        item.unread
                          ? "bg-emerald-500 text-white"
                          : "bg-black/10 text-zinc-700 dark:bg-white/15 dark:text-zinc-200"
                      }`}
                    >
                      {getInitials(item.sender)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="truncate text-[10px] font-bold leading-tight">
                          {item.sender}
                        </span>
                        {item.groupName && (
                          <span className="truncate max-w-[70px] rounded wdi-accent-chip px-1 py-0.2 text-[7.5px] font-semibold">
                            {item.groupName}
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 line-clamp-2 break-words text-[9.5px] leading-snug opacity-80">
                        {whatsappPrefs.showPreview
                          ? item.message
                          : "Nuovo messaggio (anteprima nascosta)"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end justify-between gap-1 shrink-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[8px] tabular-nums opacity-60">
                        {item.timeLabel}
                      </span>
                      {item.unread && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      )}
                    </div>

                    {item.unread && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMarkAsRead(item.id);
                        }}
                        title="Segna come letto"
                        className="rounded px-1 py-0.2 text-[8.5px] font-bold text-emerald-700 opacity-0 transition hover:bg-emerald-500/20 group-hover:opacity-100 dark:text-emerald-300 cursor-pointer"
                      >
                        ✓
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
