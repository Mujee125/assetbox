// Where "back to the list" goes. The asset list page arrives with US3 (step 3);
// until then the admin lands on the dashboard. Step 3 changes only this line to "/assets".
export const ASSET_LIST_PATH = "/dashboard";

export function assetDetailPath(id: number): string {
  return `/assets/${id}`;
}

export function assetEditPath(id: number): string {
  return `/assets/${id}/edit`;
}
