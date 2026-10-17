import type { UserProfile } from '@coursehub/contracts';
import type { User } from './entities/user.entity.js';

export const toUserProfile = (user: User): UserProfile => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  role: user.role,
  notifFrequency: user.notifFrequency,
  createdAt: user.createdAt.toISOString(),
});
