import { primaryButtonClass } from "./styles";

// The error state of a page that loads data: the message and a retry button.
export function QueryError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg bg-white p-6 text-center shadow">
      <p className="text-sm text-gray-700">{message}</p>
      <button type="button" onClick={onRetry} className={`mt-4 ${primaryButtonClass}`}>
        Try again
      </button>
    </div>
  );
}
