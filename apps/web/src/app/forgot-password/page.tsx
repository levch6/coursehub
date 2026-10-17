import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/components/password-forms';

export const metadata: Metadata = { title: 'Відновлення пароля' };

export default function Page() {
  return (
    <main className="px-4 py-12">
      <ForgotPasswordForm />
    </main>
  );
}
