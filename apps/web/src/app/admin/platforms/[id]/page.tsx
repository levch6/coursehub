import type { AdminPlatform } from '@coursehub/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PlatformForm } from '@/components/admin/platform-form';
import { ScenarioPanel } from '@/components/admin/scenario-panel';
import { requireAdmin } from '@/lib/admin';
import { getAsViewer } from '@/lib/session';

export const metadata: Metadata = { title: 'Джерело даних' };

export default function PlatformPage({
  params,
}: PageProps<'/admin/platforms/[id]'>) {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-card" />}
    >
      <Platform params={params} />
    </Suspense>
  );
}

async function Platform({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin(`/admin/platforms/${id}`);
  const platform =
    id === 'new'
      ? undefined
      : (await getAsViewer<AdminPlatform[]>('/admin/platforms'))?.find(
          (p) => String(p.id) === id,
        );
  if (id !== 'new' && !platform) notFound();
  return (
    <>
      <div className="max-w-xl rounded-xl border border-border bg-card p-6">
        <h2 className="mb-4 text-2xl font-bold">
          {platform ? `Джерело: ${platform.name}` : 'Нове джерело даних'}
        </h2>
        <PlatformForm platform={platform} />
      </div>
      {platform && (
        <ScenarioPanel
          code={platform.code}
          live={platform.lastRun?.stats?.mode === 'live'}
        />
      )}
    </>
  );
}
