import { secondaryButtonClass } from "./styles";

type Props = {
  page: number;
  totalPages: number;
  // True while another page is loading: both buttons wait, so clicks cannot pile up.
  busy: boolean;
  onPageChange: (page: number) => void;
};

export function Pagination({ page, totalPages, busy, onPageChange }: Props) {
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={busy || page <= 1}
        className={secondaryButtonClass}
      >
        Previous
      </button>
      <p className="text-sm text-gray-600" aria-live="polite">
        Page {page} of {totalPages}
      </p>
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={busy || page >= totalPages}
        className={secondaryButtonClass}
      >
        Next
      </button>
    </nav>
  );
}
