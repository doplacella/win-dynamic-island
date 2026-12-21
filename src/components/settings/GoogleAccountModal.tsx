import React from "react";
import { GoogleBrandIcon } from "./shared";
import type { SettingsSectionsContext } from "./context";

export const GoogleAccountModal: React.FC<{ ctx: SettingsSectionsContext }> = ({ ctx }) => {
  const {
    google,
    googleContacts,
    isGoogleSyncing,
    isRefreshingContacts,
    refreshGoogle,
    refreshContacts,
    connectGoogle,
    disconnectGoogle,
    resetLocalCredentials,
    saveCredentialsAndConnect,
    showGoogleModal,
    setShowGoogleModal,
    profileImgFailed,
    setProfileImgFailed,
    oauthClientId,
    setOauthClientId,
    oauthClientSecret,
    setOauthClientSecret,
    editingOauth,
    setEditingOauth
  } = ctx;

  return (
    <>
      {/* Modale centralizzato di gestione account / credenziali Google */}
      {showGoogleModal && (
        <div
          onClick={() => setShowGoogleModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {google.authenticated ? (
                  google.pictureUrl && !profileImgFailed ? (
                    <img
                      src={google.pictureUrl}
                      alt={google.displayName ?? google.email ?? "Profilo Google"}
                      referrerPolicy="no-referrer"
                      onError={() => setProfileImgFailed(true)}
                      className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-emerald-500/30"
                    />
                  ) : (
                    <span
                      style={{ backgroundColor: "var(--wdi-accent)" }}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-white"
                    >
                      {(
                        google.displayName?.trim()[0] ||
                        google.email?.trim()[0] ||
                        "G"
                      ).toUpperCase()}
                    </span>
                  )
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800">
                    <GoogleBrandIcon className="h-6 w-6" />
                  </div>
                )}

                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold">
                    {google.authenticated
                      ? google.displayName || "Account Google"
                      : "Accesso servizi Google"}
                  </h2>
                  <p className="truncate text-[11px] opacity-65">
                    {google.authenticated
                      ? google.email || "Accesso eseguito"
                      : "Condiviso per Calendar, Drive e Contatti"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                aria-label="Chiudi"
                className="rounded-lg px-2 py-1 text-sm font-bold opacity-60 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10 cursor-pointer"
              >
                ×
              </button>
            </div>

            {/* Riepilogo sempre visibile di Progetto Google Cloud e Sorgente del Client ID */}
            {(() => {
              const hasProjectMismatch =
                google.authenticated &&
                Boolean(google.tokenProjectNumber) &&
                Boolean(google.configuredProjectNumber) &&
                google.tokenProjectNumber !== google.configuredProjectNumber;

              return (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/90 p-3 text-[11px] space-y-1.5 dark:border-zinc-800 dark:bg-zinc-950/70">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold opacity-70">Progetto Google</span>
                    <span className="font-mono font-bold tabular-nums">
                      {google.hasClientCredentials
                        ? google.configuredProjectNumber ?? "Non rilevato"
                        : "Non configurato"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold opacity-70">Sorgente Client ID</span>
                    <span
                      className={`max-w-57.5 truncate rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        google.credentialsSource === "local_file"
                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          : google.hasClientCredentials
                          ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                      title={google.credentialsSourceLabel ?? "Nessuna credenziale"}
                    >
                      {google.credentialsSourceLabel ?? "Nessuna credenziale"}
                    </span>
                  </div>

                  {google.configuredClientIdPreview && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold opacity-70">Client ID</span>
                      <span className="font-mono text-[10.5px] opacity-85">
                        {google.configuredClientIdPreview}
                      </span>
                    </div>
                  )}

                  {google.authenticated && (
                    <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-1.5 dark:border-zinc-800">
                      <span className="font-semibold opacity-70">Progetto token</span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          hasProjectMismatch
                            ? "text-rose-600 dark:text-rose-400"
                            : "opacity-90"
                        }`}
                      >
                        {google.tokenProjectNumber ?? "Legacy (non registrato)"}
                      </span>
                    </div>
                  )}

                  {google.hasLocalOverride && (
                    <div className="flex items-center justify-end border-t border-zinc-200/80 pt-1.5 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => {
                          resetLocalCredentials();
                          setEditingOauth(false);
                        }}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800 transition hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                      >
                        Rimuovi file locale
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {google.lastError && (
              <div className="wrap-break-word rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-600 dark:text-rose-300">
                {google.lastError}
              </div>
            )}

            {google.authenticated && googleContacts.contactsError && (
              <div className="wrap-break-word rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                {googleContacts.contactsError}
              </div>
            )}

            {google.authenticated && (
              <div className="flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    refreshGoogle();
                    refreshContacts();
                  }}
                  style={{ backgroundColor: "var(--wdi-accent-soft)", color: "var(--wdi-accent)" }}
                  className="rounded-xl px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 cursor-pointer"
                >
                  {isGoogleSyncing || isRefreshingContacts
                    ? "Sincronizzo..."
                    : "Sincronizza tutto"}
                </button>
                <button
                  type="button"
                  disabled={google.authInProgress}
                  onClick={() => {
                    connectGoogle();
                  }}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold transition hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 cursor-pointer"
                >
                  Ricollega
                </button>
                <button
                  type="button"
                  onClick={() => {
                    disconnectGoogle();
                    setShowGoogleModal(false);
                  }}
                  className="ml-auto rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-600 cursor-pointer"
                >
                  Disconnetti
                </button>
              </div>
            )}

            {!google.authenticated && google.hasClientCredentials && !editingOauth && (
              <div className="flex items-center justify-end border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <button
                  type="button"
                  disabled={google.authInProgress}
                  onClick={() => {
                    connectGoogle();
                    setShowGoogleModal(false);
                  }}
                  style={{ backgroundColor: "var(--wdi-accent)" }}
                  className="shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  Accedi ora
                </button>
              </div>
            )}

            {!google.hasClientCredentials || editingOauth ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!oauthClientId.trim()) return;
                  saveCredentialsAndConnect(
                    oauthClientId.trim(),
                    oauthClientSecret.trim()
                  );
                  setEditingOauth(false);
                  setShowGoogleModal(false);
                }}
                className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div className="text-[11px] font-semibold">
                  Credenziali OAuth2 (App desktop Google Cloud)
                </div>
                <p className="text-[10.5px] opacity-60">
                  Abilita Google Calendar API, Google Drive API, People API e Gmail API nel progetto Google Cloud.
                </p>
                <input
                  type="text"
                  value={oauthClientId}
                  onChange={(e) => setOauthClientId(e.target.value)}
                  placeholder="Client ID (...apps.googleusercontent.com)"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
                <input
                  type="password"
                  value={oauthClientSecret}
                  onChange={(e) => setOauthClientSecret(e.target.value)}
                  placeholder="Client Secret (GOCSPX-...)"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs outline-none dark:border-zinc-700 dark:bg-zinc-900"
                />
                <div className="flex justify-end gap-2">
                  {google.hasClientCredentials && (
                    <button
                      type="button"
                      onClick={() => setEditingOauth(false)}
                      className="rounded-lg px-2.5 py-1 text-xs opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      Annulla
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!oauthClientId.trim()}
                    style={{ backgroundColor: "var(--wdi-accent)" }}
                    className="rounded-lg px-3 py-1 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    Salva e accedi
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setEditingOauth(true)}
                className="text-[11px] font-semibold opacity-70 hover:opacity-100 hover:underline cursor-pointer"
              >
                Modifica Client ID / Secret OAuth2
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};
