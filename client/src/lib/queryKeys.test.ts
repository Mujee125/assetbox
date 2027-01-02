import { describe, expect, it } from "vitest";
import { queryKeys } from "./queryKeys";

describe("queryKeys.assets", () => {
  it("every asset key starts with the all key, so one invalidation reaches them", () => {
    const [root] = queryKeys.assets.all;
    expect(queryKeys.assets.list({ page: 1, pageSize: 10 })[0]).toBe(root);
    expect(queryKeys.assets.detail(5)[0]).toBe(root);
  });

  it("the list key carries the params, so each page and filter has its own cache entry", () => {
    const first = queryKeys.assets.list({ page: 1, pageSize: 10 });
    const second = queryKeys.assets.list({ page: 2, pageSize: 10 });
    expect(first[2]).toEqual({ page: 1, pageSize: 10 });
    expect(second[2]).toEqual({ page: 2, pageSize: 10 });
  });
});
