import type { UserProfile } from '@coursehub/contracts';
import { localeOf } from '../i18n/letters.js';
import type { User } from './entities/user.entity.js';

export const toUserProfile = (user: User): UserProfile => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  role: user.role,
  notifFrequency: user.notifFrequency,
  locale: localeOf(user.locale),
  createdAt: user.createdAt.toISOString(),
});
