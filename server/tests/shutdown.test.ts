import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLogSink } from "../src/utils/logger";
import { createShutdown } from "../src/utils/shutdown";

beforeEach(() => setLogSink(() => {}));
afterEach(() => setLogSink(null));

type Behavior = "ok" | "error" | "hang";

function fakeServer(events: string[], behavior: Behavior = "ok") {
  return {
    close: vi.fn((callback?: (error?: Error) => void) => {
      events.push("server");
      if (behavior === "ok") callback?.();
      if (behavior === "error") callback?.(new Error("Server is not running"));
      // "hang" never calls back, like a connection that never ends.
    }),
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("createShutdown", () => {
  it("closes the server, then the other resources in order, then exits 0", async () => {
    const events: string[] = [];
    const exit = vi.fn();
    const shutdown = createShutdown({
      server: fakeServer(events),
      closers: [
        { name: "a", close: () => void events.push("a") },
        { name: "b", close: async () => void events.push("b") },
      ],
      exit,
    });

    await shutdown("SIGTERM");

    expect(events).toEqual(["server", "a", "b"]);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("does nothing the second time it is called", async () => {
    const events: string[] = [];
    const exit = vi.fn();
    const server = fakeServer(events);
    const shutdown = createShutdown({ server, exit });

    await shutdown("SIGINT");
    await shutdown("SIGTERM");

    expect(server.close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("still runs the other closers when one fails, and exits 1", async () => {
    const events: string[] = [];
    const exit = vi.fn();
    const shutdown = createShutdown({
      server: fakeServer(events),
      closers: [
        { name: "broken", close: () => { throw new Error("boom"); } },
        { name: "after", close: () => void events.push("after") },
      ],
      exit,
    });

    await shutdown("SIGTERM");

    expect(events).toEqual(["server", "after"]);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("still closes the other resources when the server cannot close, and exits 1", async () => {
    const events: string[] = [];
    const exit = vi.fn();
    const shutdown = createShutdown({
      server: fakeServer(events, "error"),
      closers: [{ name: "db", close: () => void events.push("db") }],
      exit,
    });

    await shutdown("SIGTERM");

    expect(events).toEqual(["server", "db"]);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("forces exit 1 when the server never finishes closing", async () => {
    const exit = vi.fn();
    const shutdown = createShutdown({
      server: fakeServer([], "hang"),
      timeoutMs: 20,
      exit,
    });

    void shutdown("SIGTERM");
    await wait(80);

    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
  });
});
