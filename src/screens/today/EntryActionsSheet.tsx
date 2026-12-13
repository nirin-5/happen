// Aktionen für einen Eintrag (lange drücken): bearbeiten, kopieren, als Vorlage speichern, löschen.
import { BottomSheet } from '../../components/BottomSheet';
import { Bookmark, Copy, PencilSimple, Trash, type Icon } from '../../components/icons';
import type { DiaryEntry } from '../../db/types';

export function EntryActionsSheet({
  open,
  entry,
  onClose,
  onEdit,
  onCopy,
  onSaveTemplate,
  onDelete,
}: {
  open: boolean;
  entry: DiaryEntry;
  onClose: () => void;
  onEdit?: () => void;
  onCopy?: () => void;
  onSaveTemplate?: () => void;
  onDelete: () => void;
}) {
  const actions: { label: string; icon: Icon; onClick?: () => void; neutral?: boolean }[] = [
    { label: entry.type === 'food' ? 'Menge bearbeiten' : entry.type === 'recipe' ? 'Portionen bearbeiten' : 'Bearbeiten', icon: PencilSimple, onClick: onEdit },
    { label: 'Kopieren', icon: Copy, onClick: onCopy },
    { label: 'Als Vorlage speichern', icon: Bookmark, onClick: onSaveTemplate },
    { label: 'Löschen', icon: Trash, onClick: onDelete, neutral: true },
  ];
  return (
    <BottomSheet open={open} onClose={onClose} title={entry.label}>
      <div className="list-group__items action-list">
        {actions
          .filter((a) => a.onClick)
          .map((a) => {
            const I = a.icon;
            return (
              <button
                key={a.label}
                type="button"
                className="list-row list-row--icon"
                onClick={() => {
                  onClose();
                  a.onClick!();
                }}
              >
                <span className={`list-row__icon ${a.neutral ? 'list-row__icon--neutral' : ''}`}>
                  <I size={18} weight="fill" />
                </span>
                <span className="list-row__main">{a.label}</span>
              </button>
            );
          })}
      </div>
    </BottomSheet>
  );
}
