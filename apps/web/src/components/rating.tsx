import { formatCount, formatRating } from '@/lib/format';
import { StarIcon } from './icons';

export function Rating({
  rating,
  count,
}: {
  rating: number | null;
  count: number | null;
}) {
  if (rating === null) {
    return <span className="text-sm text-muted">Без оцінок</span>;
  }
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      <StarIcon size={15} className="text-warning" />
      <span className="font-bold">{formatRating(rating)}</span>
      {count !== null && (
        <span className="text-muted">
          ({formatCount(count)}
          <span className="sr-only"> оцінок</span>)
        </span>
      )}
    </span>
  );
}
