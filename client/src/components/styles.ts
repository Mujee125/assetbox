// Shared Tailwind classes for forms and buttons (no inline styles: the CSP will forbid them).
const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2";
const disabled = "disabled:cursor-not-allowed disabled:opacity-60";

export const inputClass =
  "block w-full rounded border border-gray-300 px-3 py-2 text-base focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 aria-[invalid=true]:border-red-600";

export const primaryButtonClass = `rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 ${focusRing} ${disabled}`;

export const secondaryButtonClass = `rounded border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 ${focusRing} ${disabled}`;

export const dangerButtonClass = `rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 ${disabled}`;

export const dangerOutlineButtonClass = `rounded border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 ${disabled}`;
