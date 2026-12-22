import React from "react";
import { ToggleSwitch } from "../shared";
import type { SettingsSectionsContext } from "../context";

{/* 13B. WIDGET: CONTATTI (GOOGLE CONTACTS + NOTIFICHE WHATSAPP) */}
export const ContactsSettingsSection: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    activeSection,
    selectedPluginObj,
    togglePlugin,
    google,
    googleContacts,
    isRefreshingContacts,
    refreshContacts,
    setShowGoogleModal,
    setEditingOauth,
    whatsapp,
    whatsappPrefs,
    updateWhatsAppPrefs,
    refreshWhatsApp,
    markAllWhatsAppRead,
    clearAllWhatsApp,
    openWhatsApp,
    contactsPrefs,
    updateContactsPrefs,
  } = ctx;

  if (activeSection !== "whatsapp" || !selectedPluginObj) return null;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold">Contatti</h1>
          <p className="text-xs opacity-65">
            Griglia preferiti da Google Contacts con ricerca e riordino tramite trascinamento a sinistra, e notifiche WhatsApp a destra.
          </p>
        </div>
        <button
          type="button"
          onClick={() => togglePlugin("whatsapp")}
          className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900 cursor-pointer"
        >
          <span>Mostra icona</span>
          <ToggleSwitch checked={selectedPluginObj.enabled} />
        </button>
      </div>

      {/* Card Google Contacts (sezione sinistra) */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
              Rubrica Preferiti (Sezione Sinistra)
            </h2>
            <p className="text-[11px] opacity-60">
              {!google.authenticated
                ? "Accedi con il pulsante globale in alto a sinistra per sincronizzare la rubrica."
                : googleContacts.items.length === 0
                ? isRefreshingContacts
                  ? "Sincronizzazione rubrica in corso..."
                  : "Nessun contatto caricato nella rubrica."
                : `${googleContacts.items.length} contatti in rubrica (${googleContacts.items.filter((c) => c.isStarred).length} preferiti).`}
            </p>
          </div>
          {google.authenticated && (
            <button
              type="button"
              onClick={() => {
                refreshContacts();
              }}
              disabled={isRefreshingContacts}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
            >
              {isRefreshingContacts ? "Aggiorno..." : "Aggiorna"}
            </button>
          )}
        </div>

        {google.authenticated &&
          (googleContacts.contactsError ||
            !googleContacts.hasContactsAccess) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-900 dark:text-amber-200">
              <span className="min-w-0 flex-1 wrap-break-word">
                {googleContacts.contactsError ||
                  "Permesso Contatti mancante: apri il pulsante account in alto a sinistra e premi Ricollega."}
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingOauth(false);
                  setShowGoogleModal(true);
                }}
                className="shrink-0 rounded-lg bg-amber-500/25 px-2 py-1 text-[10.5px] font-bold hover:bg-amber-500/40 cursor-pointer"
              >
                Apri account
              </button>
            </div>
          )}

        <div className="grid grid-cols-1 gap-3 border-t border-zinc-200 pt-3 sm:grid-cols-2 dark:border-zinc-800">
          <div>
            <div className="mb-1.5 text-xs font-semibold">
              Colonne griglia preferiti
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {([3, 4] as const).map((cols) => {
                const active = contactsPrefs.gridColumns === cols;
                return (
                  <button
                    key={cols}
                    type="button"
                    onClick={() => updateContactsPrefs({ gridColumns: cols })}
                    style={
                      active
                        ? { backgroundColor: "var(--wdi-accent)" }
                        : undefined
                    }
                    className={`rounded-xl py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "text-white shadow-xs"
                        : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                    }`}
                  >
                    {cols} colonne
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-xs font-semibold">
              Azione al clic sul contatto
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: "menu" as const, label: "Azioni" },
                { id: "whatsapp" as const, label: "WhatsApp" },
                { id: "email" as const, label: "Email" },
              ].map((opt) => {
                const active = contactsPrefs.defaultClickAction === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateContactsPrefs({ defaultClickAction: opt.id })
                    }
                    style={
                      active
                        ? { backgroundColor: "var(--wdi-accent)" }
                        : undefined
                    }
                    className={`rounded-xl py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? "text-white shadow-xs"
                        : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold">
                Formato nome contatti
              </div>
              <div className="text-[11px] opacity-60">
                Scegli come elencare, cercare e ordinare i contatti Google nella rubrica (i tile mostrano sempre Cognome Nome).
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: "lastFirst" as const, label: "Cognome Nome" },
                { id: "firstLast" as const, label: "Nome Cognome" },
              ].map((opt) => {
                const active =
                  (contactsPrefs.nameFormat ?? "lastFirst") === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateContactsPrefs({ nameFormat: opt.id })
                    }
                    style={
                      active
                        ? { backgroundColor: "var(--wdi-accent)" }
                        : undefined
                    }
                    className={`rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? "text-white shadow-xs"
                        : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
          {googleContacts.truncated && (
            <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10.5px] font-medium text-sky-900 dark:text-sky-200">
              Limite di sicurezza raggiunto: mostrati i primi{" "}
              <span className="font-bold">
                {googleContacts.items.length.toLocaleString("it-IT")}
              </span>{" "}
              contatti Google (fino a 10.000).
            </div>
          )}
          {(contactsPrefs.nameFormat ?? "lastFirst") === "lastFirst" &&
            googleContacts.items.length > 0 &&
            googleContacts.items.every(
              (c) => !c.displayNameLastFirst && !c.familyName
            ) && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] font-medium text-amber-900 dark:text-amber-200">
                La cache locale attuale precede questo aggiornamento: premi{" "}
                <span className="font-bold">Aggiorna</span> per caricare i nomi nel formato Cognome Nome.
              </div>
            )}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">
              Mostra foto profilo
            </div>
            <div className="text-[11px] opacity-60">
              Disattiva per usare sempre avatar monogramma ad alto contrasto.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateContactsPrefs({ showPhotos: !contactsPrefs.showPhotos })
            }
            className="cursor-pointer"
          >
            <ToggleSwitch checked={contactsPrefs.showPhotos} />
          </button>
        </div>

        <div className="flex items-center justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={() =>
              updateContactsPrefs({
                orderedFavoriteIds: [],
                addedFavoriteIds: [],
                removedStarredIds: [],
              })
            }
            className="shrink-0 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
          >
            Ripristina ordine e preferiti
          </button>
        </div>
      </section>

      {/* Card Notifiche WhatsApp (sezione destra) */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider opacity-75">
            Notifiche WhatsApp (Sezione Destra)
          </h2>
          <p className="text-[11px] opacity-60">
            Intercetta le notifiche di WhatsApp Desktop e Web da Windows nella colonna destra del widget Contatti.
          </p>
        </div>
        <div>
          <div className="mb-2 text-xs font-semibold">
            Numero di messaggi mostrati nella linguetta
          </div>
          <div className="grid grid-cols-5 gap-2">
            {[3, 4, 5, 8, 10].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => updateWhatsAppPrefs({ maxItems: count })}
                className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
                  whatsappPrefs.maxItems === count
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                }`}
              >
                {count}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div>
            <div className="text-xs font-semibold">
              Mostra anteprima testo del messaggio
            </div>
            <div className="text-[11px] opacity-60">
              Disattiva per mostrare solo il mittente e nascondere il contenuto del messaggio.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              updateWhatsAppPrefs({
                showPreview: !whatsappPrefs.showPreview,
              })
            }
            className="cursor-pointer"
          >
            <ToggleSwitch checked={whatsappPrefs.showPreview} />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="text-[11px] opacity-70">
            {whatsapp.unreadCount > 0
              ? `${whatsapp.unreadCount} messaggi non letti rilevati`
              : "Nessun messaggio non letto"}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refreshWhatsApp}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
            >
              Aggiorna
            </button>
            {whatsapp.unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllWhatsAppRead}
                className="rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300 cursor-pointer"
              >
                Segna letti
              </button>
            )}
            {whatsapp.items.length > 0 && (
              <button
                type="button"
                onClick={clearAllWhatsApp}
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/20 dark:text-rose-400 cursor-pointer"
              >
                Svuota
              </button>
            )}
            <button
              type="button"
              onClick={() => openWhatsApp(null)}
              className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-400 cursor-pointer"
            >
              Apri WhatsApp
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
