import { logger } from "./logger";

type Closable = { close(callback?: (error?: Error) => void): unknown };

export type Closer = { name: string; close: () => Promise<void> | void };

export type ShutdownOptions = {
  server: Closable;
  // Things to close after the HTTP server, in order (database, mail, and so on).
  closers?: Closer[];
  timeoutMs?: number;
  exit: (code: number) => void;
};

/**
 * Returns a shutdown function. It stops taking new requests, lets running
 * ones finish, closes the other resources, then exits. If this takes too
 * long, it forces the exit. Calling it twice does nothing the second time.
 */
export function createShutdown({ server, closers = [], timeoutMs = 10_000, exit }: ShutdownOptions) {
  let started = false;

  return async function shutdown(signal: string): Promise<void> {
    if (started) return;
    started = true;
    logger.info("Shutting down", { signal });

    // unref: this timer alone must not keep the process alive.
    const timer = setTimeout(() => {
      logger.error("Shutdown took too long, forcing exit");
      exit(1);
    }, timeoutMs);
    timer.unref();

    let failed = false;

    try {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    } catch (error) {
      failed = true;
      logger.error("Could not close the HTTP server", { reason: String((error as Error).message).slice(0, 200) });
    }

    // One failing closer must not stop the others.
    for (const closer of closers) {
      try {
        await closer.close();
      } catch (error) {
        failed = true;
        logger.error("Could not close a resource", {
          name: closer.name,
          reason: String((error as Error).message).slice(0, 200),
        });
      }
    }

    clearTimeout(timer);
    exit(failed ? 1 : 0);
  };
}
