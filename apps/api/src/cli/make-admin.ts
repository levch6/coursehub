/**
 * Gives a registered user the admin role (there is no self-service way to become one).
 *
 * Usage: pnpm user:admin <email>
 */
import '../config/load-env.js';
import dataSource from '../database/data-source.js';
import { User } from '../users/entities/user.entity.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: pnpm user:admin <email>');
  process.exit(1);
}
await dataSource.initialize();
try {
  const result = await dataSource
    .getRepository(User)
    .update({ email }, { role: 'admin' });
  console.log(
    result.affected
      ? `${email} is now an admin (sign in again to refresh the session)`
      : `No user with email ${email}: register first`,
  );
  if (!result.affected) process.exitCode = 1;
} finally {
  await dataSource.destroy();
}
