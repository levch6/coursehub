import type { CourseCard, CourseInfo, PricePoint } from './catalog.js';

export const USER_ROLES = ['user', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** How often price alerts are emailed. */
export const NOTIFICATION_FREQUENCIES = [
  'instant',
  'daily',
  'weekly',
  'never',
] as const;
export type NotificationFrequency = (typeof NOTIFICATION_FREQUENCIES)[number];

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  notifFrequency: NotificationFrequency;
  /** The language of the emails (the site's language when signing up, then the profile's). */
  locale: 'uk' | 'en';
  /** ISO 8601. */
  createdAt: string;
}

export interface WishlistEntry {
  course: CourseCard;
  /** ISO 8601. */
  addedAt: string;
  /** Price when the course was added: price alerts compare against it. */
  basePriceUah: number | null;
  alertEnabled: boolean;
  /** Price snapshots, oldest first. */
  history: PricePoint[];
  /** The course is stale (see CourseInfo.stale): its price is not followed any more. */
  stale: boolean;
  /** The platform is not read now (see CourseInfo.paused). */
  paused: boolean;
  /** ISO 8601: when a sync last saw the course. */
  lastSeenAt: string;
}

export interface WishlistResponse {
  items: WishlistEntry[];
}

/** Courses side by side in the comparison matrix. */
export const COMPARE_LIMIT = 4;

export type ComparedCourse = CourseInfo;

/** Session cookies: the API sets them, the web proxy and server components read them. */
export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
