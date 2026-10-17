import type { CourseCard } from '@coursehub/contracts';
import { formatUah } from '@/lib/format';

type PriceFields = Pick<CourseCard, 'accessType' | 'priceUah' | 'listPriceUah'>;

/** Price as shown on cards and the course page: the meaning depends on the access type. */
export function CoursePrice({
  course,
  size = 'md',
}: {
  course: PriceFields;
  size?: 'md' | 'lg';
}) {
  const main = size === 'lg' ? 'text-2xl font-semibold' : 'font-semibold';
  const { accessType, priceUah, listPriceUah } = course;

  if (accessType === 'free' || accessType === 'free_audit') {
    return (
      <div>
        <div className={`${main} text-success`}>Безкоштовно</div>
        {accessType === 'free_audit' && priceUah !== null && (
          <div className="text-xs text-muted">
            сертифікат: {formatUah(priceUah)}
          </div>
        )}
      </div>
    );
  }

  if (priceUah === null) {
    return <div className="text-sm text-muted">Ціна на сайті платформи</div>;
  }

  if (accessType === 'subscription') {
    return (
      <div>
        <div className={main}>
          {formatUah(priceUah)}
          <span className="text-sm font-normal text-muted">/міс</span>
        </div>
        <div className="text-xs text-muted">за підпискою</div>
      </div>
    );
  }

  const discount =
    listPriceUah !== null && listPriceUah > priceUah
      ? Math.round((1 - priceUah / listPriceUah) * 100)
      : 0;
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <span className={main}>{formatUah(priceUah)}</span>
      {discount > 0 && listPriceUah !== null && (
        <>
          <span className="text-sm text-muted line-through">
            {formatUah(listPriceUah)}
          </span>
          <span className="rounded bg-success/10 px-1.5 text-xs font-medium text-success">
            −{discount}%
          </span>
        </>
      )}
    </div>
  );
}
