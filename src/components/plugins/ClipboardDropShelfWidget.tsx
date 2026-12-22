import React from "react";
import {
  ClipboardPreferences,
  ClipboardStatePayload,
  DropShelfStatePayload,
  LanShareStatusPayload,
} from "../../types/plugins";
import { ClipboardExpandedCard } from "./ClipboardWidget";
import { DropShelfExpandedCard } from "./DropShelfWidget";

interface ClipboardDropShelfExpandedCardProps {
  clipboard: ClipboardStatePayload;
  clipboardPrefs: ClipboardPreferences;
  clipboardFeedbackId: string | null;
  onTriggerClipboardItem: (id: string, autoPaste: boolean) => void;
  onTogglePinClipboard: (id: string) => void;
  onDeleteClipboardItem: (id: string) => void;
  onClearClipboardHistory: () => void;
  onSendClipboardToNotes?: (text: string) => void;
  onSendClipboardImageToShelf?: (filePath: string) => void;
  shelf: DropShelfStatePayload;
  isDragOverBar: boolean;
  isDropShelfBusy: boolean;
  dropShelfFeedbackMsg: string | null;
  dropShelfErrorMsg: string | null;
  onPickFiles: () => void;
  onRemoveShelfItem: (id: string) => void;
  onClearShelf: () => void;
  onOpenShelfItem: (filePath: string) => void;
  onRevealShelfItem: (filePath: string) => void;
  onCopyFilesToClipboard: (filePaths: string[] | null) => void;
  onCreateZipArchive: () => void;
  onSendToFileTools?: (filePaths: string[]) => void;
  lanShareStatus?: LanShareStatusPayload;
  lanShareBusy?: boolean;
  lanShareError?: string | null;
  lanShareRemainingSec?: number;
  onStartLanShare?: (durationMinutes: number) => void;
  onStopLanShare?: () => void;
}

export const ClipboardDropShelfExpandedCard: React.FC<
  ClipboardDropShelfExpandedCardProps
> = ({
  clipboard,
  clipboardPrefs,
  clipboardFeedbackId,
  onTriggerClipboardItem,
  onTogglePinClipboard,
  onDeleteClipboardItem,
  onClearClipboardHistory,
  onSendClipboardToNotes,
  onSendClipboardImageToShelf,
  shelf,
  isDragOverBar,
  isDropShelfBusy,
  dropShelfFeedbackMsg,
  dropShelfErrorMsg,
  onPickFiles,
  onRemoveShelfItem,
  onClearShelf,
  onOpenShelfItem,
  onRevealShelfItem,
  onCopyFilesToClipboard,
  onCreateZipArchive,
  onSendToFileTools,
  lanShareStatus,
  lanShareBusy,
  lanShareError,
  lanShareRemainingSec,
  onStartLanShare,
  onStopLanShare,
}) => {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="grid grid-cols-2 items-stretch gap-2.5"
    >
      {/* SEZIONE DI SINISTRA: Cronologia Appunti (testi copiati) */}
      <ClipboardExpandedCard
        clipboard={clipboard}
        prefs={clipboardPrefs}
        feedbackId={clipboardFeedbackId}
        onTriggerItem={onTriggerClipboardItem}
        onTogglePin={onTogglePinClipboard}
        onDeleteItem={onDeleteClipboardItem}
        onClearHistory={onClearClipboardHistory}
        onSendToNotes={onSendClipboardToNotes}
        onSendImageToShelf={onSendClipboardImageToShelf}
      />

      {/* SEZIONE DI DESTRA: Area di Appoggio File (Drop Shelf) */}
      <DropShelfExpandedCard
        shelf={shelf}
        isDragOverBar={isDragOverBar}
        isBusy={isDropShelfBusy}
        feedbackMsg={dropShelfFeedbackMsg}
        errorMsg={dropShelfErrorMsg}
        onPickFiles={onPickFiles}
        onRemoveItem={onRemoveShelfItem}
        onClearShelf={onClearShelf}
        onOpenItem={onOpenShelfItem}
        onRevealItem={onRevealShelfItem}
        onCopyFilesToClipboard={onCopyFilesToClipboard}
        onCreateZipArchive={onCreateZipArchive}
        onSendToFileTools={onSendToFileTools}
        lanShareStatus={lanShareStatus}
        lanShareBusy={lanShareBusy}
        lanShareError={lanShareError}
        lanShareRemainingSec={lanShareRemainingSec}
        onStartLanShare={onStartLanShare}
        onStopLanShare={onStopLanShare}
      />
    </div>
  );
};
