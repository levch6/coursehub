import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthPanel } from '@/components/auth-panel';

export const metadata: Metadata = { title: 'Реєстрація' };

export default function Page() {
  return (
    <main className="px-4 py-12">
      <Suspense>
        <AuthPanel mode="register" />
      </Suspense>
    </main>
  );
}
