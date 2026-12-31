import { useRef } from "react";
import type { Category } from "../lib/categoriesApi";
import { CategoryRenameForm } from "./CategoryRenameForm";
import { dangerOutlineButtonClass, secondaryButtonClass } from "./styles";

type CategoryRowProps = {
  category: Category;
  editing: boolean;
  onEdit: () => void;
  onStopEditing: () => void;
  onDelete: () => void;
};

function assetsText(count: number): string {
  return count === 1 ? "1 asset" : `${count} assets`;
}

export function CategoryRow({ category, editing, onEdit, onStopEditing, onDelete }: CategoryRowProps) {
  const renameButton = useRef<HTMLButtonElement>(null);
  const hintId = `category-${category.id}-hint`;
  const inUse = category.assetCount > 0;

  function stopEditing() {
    onStopEditing();
    // Put the focus back on the Rename button as soon as it is on the screen again.
    window.setTimeout(() => renameButton.current?.focus(), 0);
  }

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      {editing ? (
        <CategoryRenameForm category={category} onClose={stopEditing} />
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <p className="break-words font-medium text-gray-900">{category.name}</p>
            <p id={hintId} className="text-xs text-gray-500">
              {inUse
                ? `Used by ${assetsText(category.assetCount)}, so it cannot be deleted.`
                : "Not used by any asset."}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              ref={renameButton}
              type="button"
              onClick={onEdit}
              aria-label={`Rename ${category.name}`}
              className={secondaryButtonClass}
            >
              Rename
            </button>
            <button
              type="button"
              onClick={onDelete}
              disabled={inUse}
              aria-label={`Delete ${category.name}`}
              aria-describedby={hintId}
              className={dangerOutlineButtonClass}
            >
              Delete
            </button>
          </div>
        </>
      )}
    </li>
  );
}
