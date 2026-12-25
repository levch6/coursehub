import { hash, verify } from '@node-rs/bcrypt';
import { BCRYPT_COST } from './auth.constants.js';

/*
 * Native bcrypt: it works in Node's thread pool. The one in JavaScript took the only
 * thread for half a second per password, and every other request waited for it.
 */
export const hashPassword = (password: string) =>
  hash(password, { cost: BCRYPT_COST });

export const verifyPassword = (password: string, stored: string) =>
  verify(password, stored);

let dummyHash: Promise<string> | undefined;

/** Compared against when the email is unknown, so both cases take the same time. */
export const timingSafeDummyCheck = async (password: string) => {
  dummyHash ??= hashPassword('dummy password for timing');
  await verifyPassword(password, await dummyHash);
};
