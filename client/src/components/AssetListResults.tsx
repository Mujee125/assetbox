import { Link } from "react-router";
import { CONDITION_LABELS, STATUS_LABELS } from "../lib/assetLabels";
import { assetDetailPath } from "../lib/assetPaths";
import type { AssetListItem } from "../lib/assetsApi";

// One list, two layouts: a table from the md breakpoint up, stacked cards below it.
// Both are built from the same items, so they always show the same information.
// Only an admin gets a serial number from the API; showSerial follows the role.

const badgeClass = "inline-block rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700";
const linkClass =
  "break-words font-medium text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

function serialText(item: AssetListItem): string {
  return item.serialNumber ?? "\u2014";
}

export function AssetListResults({ items, showSerial }: { items: AssetListItem[]; showSerial: boolean }) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg bg-white shadow md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Assets</caption>
          <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-600">
            <tr>
              <th scope="col" className="px-4 py-3">Tag</th>
              <th scope="col" className="px-4 py-3">Name</th>
              <th scope="col" className="px-4 py-3">Category</th>
              {showSerial && (
                <th scope="col" className="px-4 py-3">Serial number</th>
              )}
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Condition</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="whitespace-nowrap px-4 py-3 align-top text-gray-600">{item.assetTag}</td>
                <td className="px-4 py-3 align-top">
                  <Link to={assetDetailPath(item.id)} className={linkClass}>
                    {item.name}
                  </Link>
                </td>
                <td className="break-words px-4 py-3 align-top">{item.category.name}</td>
                {showSerial && <td className="break-words px-4 py-3 align-top">{serialText(item)}</td>}
                <td className="px-4 py-3 align-top">
                  <span className={badgeClass}>{STATUS_LABELS[item.status]}</span>
                </td>
                <td className="px-4 py-3 align-top">{CONDITION_LABELS[item.condition]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {items.map((item) => (
          <li key={item.id} className="rounded-lg bg-white p-4 shadow">
            <Link to={assetDetailPath(item.id)} className={linkClass}>
              {item.name}
            </Link>
            <p className="mt-1 text-xs text-gray-500">{item.assetTag}</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-gray-500">Category</dt>
              <dd className="break-words">{item.category.name}</dd>
              {showSerial && (
                <>
                  <dt className="text-gray-500">Serial number</dt>
                  <dd className="break-words">{serialText(item)}</dd>
                </>
              )}
              <dt className="text-gray-500">Status</dt>
              <dd>
                <span className={badgeClass}>{STATUS_LABELS[item.status]}</span>
              </dd>
              <dt className="text-gray-500">Condition</dt>
              <dd>{CONDITION_LABELS[item.condition]}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
