import bcrypt from 'bcryptjs';
import { BCRYPT_COST } from './auth.constants.js';

export const hashPassword = (password: string) =>
  bcrypt.hash(password, BCRYPT_COST);

export const verifyPassword = (password: string, hash: string) =>
  bcrypt.compare(password, hash);

let dummyHash: Promise<string> | undefined;

/** Compared against when the email is unknown, so both cases take the same time. */
export const timingSafeDummyCheck = async (password: string) => {
  dummyHash ??= hashPassword('dummy password for timing');
  await verifyPassword(password, await dummyHash);
};
