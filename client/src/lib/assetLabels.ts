import type { AssetCondition, AssetStatus } from "./assetsApi";

export const STATUS_LABELS: Record<AssetStatus, string> = {
  AVAILABLE: "Available",
  CHECKED_OUT: "Checked out",
  UNDER_REPAIR: "Under repair",
  RETIRED: "Retired",
};

export const CONDITION_LABELS: Record<AssetCondition, string> = {
  GOOD: "Good",
  FAIR: "Fair",
  DAMAGED: "Damaged",
  NEEDS_REPAIR: "Needs repair",
};
