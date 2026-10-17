import { formatCount, formatRating } from '@/lib/format';

export function Rating({
  rating,
  count,
}: {
  rating: number | null;
  count: number | null;
}) {
  if (rating === null) {
    return <span className="text-xs text-muted">Без оцінок</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <span aria-hidden className="text-warning">
        ★
      </span>
      <span className="font-medium">{formatRating(rating)}</span>
      {count !== null && (
        <span className="text-muted">({formatCount(count)})</span>
      )}
    </span>
  );
}
