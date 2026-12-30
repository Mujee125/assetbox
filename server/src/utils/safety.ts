// Guards that stop tests and seeds from touching the wrong database.
// They only read the URL. Error messages never include the URL itself,
// because it contains the password.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

type Target = { host: string; database: string };

function parseTarget(url: string): Target {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Refusing to continue: the database URL is not valid.");
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error("Refusing to continue: the database URL must start with postgresql://");
  }

  // The Postgres driver lets ?host=... replace the real host, so we do not allow it.
  if (parsed.searchParams.has("host") || parsed.searchParams.has("hostaddr")) {
    throw new Error("Refusing to continue: the database URL must not contain a host parameter.");
  }

  let database = "";
  try {
    database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  } catch {
    // leave it empty, the check below refuses it
  }
  if (database === "" || database.includes("/")) {
    throw new Error("Refusing to continue: the database name is missing or not valid.");
  }

  // Host names in a URL are not always lowercased by Node, so we do it ourselves.
  return { host: parsed.hostname.toLowerCase(), database };
}

function assertLocalHost(host: string): void {
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to continue: host "${host}" is not local.`);
  }
}

/** Tests may only run on a local database whose name ends with _test. */
export function assertSafeTestTarget(url: string): void {
  const { host, database } = parseTarget(url);
  assertLocalHost(host);
  if (!database.endsWith("_test") || database.length <= "_test".length) {
    throw new Error(`Refusing to continue: database "${database}" is not a test database (name must end with _test).`);
  }
}

/** Seeds run on a local database, unless the caller explicitly allows a remote one. */
export function assertSafeSeedTarget(url: string, options: { allowRemote: boolean }): void {
  const { host } = parseTarget(url);
  if (!options.allowRemote) assertLocalHost(host);
}

/** What create-admin may show on screen: host and database name, never the URL. */
export function describeTarget(url: string): { host: string; database: string; isLocal: boolean } {
  const { host, database } = parseTarget(url);
  return { host, database, isLocal: LOCAL_HOSTS.has(host) };
}

/** The typed answer must be exactly the (lowercase) host name. No trimming, no guessing. */
export function isHostConfirmed(typed: string, host: string): boolean {
  return host !== "" && typed === host;
}
