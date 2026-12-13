// Aktionen für einen Eintrag (lange drücken): bearbeiten, kopieren, als Mahlzeit speichern, löschen.
import { BottomSheet } from '../../components/BottomSheet';
import { PencilSimple, Trash } from '../../components/icons';
import type { DiaryEntry } from '../../db/types';

export function EntryActionsSheet({
  open,
  entry,
  onClose,
  onEdit,
  onDelete,
}: {
  open: boolean;
  entry: DiaryEntry;
  onClose: () => void;
  onEdit?: () => void;
  onDelete: () => void;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} title={entry.label}>
      <div className="list-group__items action-list">
        {onEdit && (
          <button
            type="button"
            className="list-row list-row--icon"
            onClick={() => {
              onClose();
              onEdit();
            }}
          >
            <span className="list-row__icon">
              <PencilSimple size={18} weight="fill" />
            </span>
            <span className="list-row__main">Menge bearbeiten</span>
          </button>
        )}
        <button
          type="button"
          className="list-row list-row--icon"
          onClick={() => {
            onClose();
            onDelete();
          }}
        >
          <span className="list-row__icon list-row__icon--neutral">
            <Trash size={18} weight="fill" />
          </span>
          <span className="list-row__main">Löschen</span>
        </button>
      </div>
    </BottomSheet>
  );
}
