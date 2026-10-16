const LABELS: Record<string, string> = {
  postgres: 'PostgreSQL',
  redis: 'Redis',
  elasticsearch: 'Elasticsearch',
};

interface HealthResponse {
  status: string;
  details: Record<string, { status: string }>;
}

/** Placeholder for Phase 0: shows the API's /health. Replaced by the catalog in Phase 1. */
export async function ServiceStatus() {
  const apiUrl = process.env.API_URL ?? 'http://localhost:4000';
  let health: HealthResponse;
  try {
    // /health answers 503 with the same body when something is down
    const res = await fetch(`${apiUrl}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    health = (await res.json()) as HealthResponse;
  } catch {
    return <p className="text-sm text-red-600">API недоступний ({apiUrl})</p>;
  }

  return (
    <ul className="space-y-1 text-sm">
      {Object.entries(health.details).map(([key, { status }]) => (
        <li key={key} className="flex gap-2">
          <span>{status === 'up' ? '🟢' : '🔴'}</span>
          <span>{LABELS[key] ?? key}</span>
          <span className="text-foreground/60">
            {status === 'up' ? 'працює' : 'недоступний'}
          </span>
        </li>
      ))}
    </ul>
  );
}
