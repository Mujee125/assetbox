export function LoadingScreen() {
  return (
    <div role="status" className="flex min-h-screen items-center justify-center bg-gray-50">
      <p className="text-gray-600">Loading...</p>
    </div>
  );
}

export function ServerUnavailableScreen({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div role="alert" className="max-w-sm rounded-lg bg-white p-6 text-center shadow">
        <h1 className="text-lg font-semibold text-gray-900">Server unavailable</h1>
        <p className="mt-2 text-sm text-gray-600">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
