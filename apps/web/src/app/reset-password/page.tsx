import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ResetPasswordForm } from '@/components/password-forms';

export const metadata: Metadata = { title: 'Новий пароль' };

export default function Page() {
  return (
    <main className="px-4 py-12">
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </main>
  );
}
