// Options for createApp in tests. The hash below is a bcrypt hash (cost 4) of a
// throwaway string. It is not a secret. Cost 4 keeps the tests fast.
export const TEST_BCRYPT_ROUNDS = 4;
export const TEST_DUMMY_HASH = "$2b$04$cQGYssJLLgX.PWAaeGtGS.d667gHExgY532QS8Pm0iCgw.JdTxZo.";

export function testAppOptions(extra: { logRequests?: boolean } = {}) {
  return { dummyHash: TEST_DUMMY_HASH, bcryptRounds: TEST_BCRYPT_ROUNDS, ...extra };
}
