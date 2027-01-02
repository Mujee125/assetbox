// Path to the asset list. Used by back links, Cancel buttons, and post-delete redirect.
export const ASSET_LIST_PATH = "/assets";

export function assetDetailPath(id: number): string {
  return `/assets/${id}`;
}

export function assetEditPath(id: number): string {
  return `/assets/${id}/edit`;
}
