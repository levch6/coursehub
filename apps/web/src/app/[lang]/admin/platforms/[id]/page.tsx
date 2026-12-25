import type { AdminPlatform } from '@coursehub/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PlatformForm } from '@/components/admin/platform-form';
import { SampleRunPanel } from '@/components/admin/sample-run-panel';
import { ScenarioPanel } from '@/components/admin/scenario-panel';
import { platformName } from '@/i18n/locales';
import { messages } from '@/i18n/messages';
import { getLocale } from '@/i18n/server';
import { requireAdmin } from '@/lib/admin';
import { getAsViewer } from '@/lib/session';

export async function generateMetadata(): Promise<Metadata> {
  return { title: messages[await getLocale()].admin.platform.title };
}

export default function PlatformPage({
  params,
}: PageProps<'/[lang]/admin/platforms/[id]'>) {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-[4px] bg-surface" />}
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
  const locale = await getLocale();
  const t = messages[locale].admin.platform;
  return (
    <>
      <div className="max-w-xl rounded-2xl border border-line bg-surface p-6">
        <h2 className="mb-4 text-2xl font-semibold">
          {platform ? t.heading(platformName(platform, locale)) : t.newHeading}
        </h2>
        <PlatformForm platform={platform} />
      </div>
      {platform && (
        <>
          <SampleRunPanel code={platform.code} />
          <ScenarioPanel
            code={platform.code}
            live={platform.lastRun?.stats?.mode === 'live'}
          />
        </>
      )}
    </>
  );
}
