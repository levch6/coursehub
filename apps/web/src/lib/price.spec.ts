import { describe, expect, it } from 'vitest';
import { formatter } from './format';

const formatUah = formatter('uk').uah;
import { comparablePrice, priceView } from './price';

describe('priceView', () => {
  const paid = {
    accessType: 'paid' as const,
    priceUah: 443.79,
    listPriceUah: 665.74,
  };

  it('shows a discounted amount with the list price and the rounded percentage', () => {
    expect(priceView(paid, 'Udemy', 'uk')).toEqual({
      kind: 'amount',
      amount: 443.79,
      unit: 'за курс',
      listAmount: 665.74,
      discount: 33,
    });
  });

  it('drops a list price that is not higher than the price', () => {
    const view = priceView({ ...paid, listPriceUah: 443.79 }, 'Udemy', 'uk');
    expect(view).toMatchObject({
      kind: 'amount',
      listAmount: null,
      discount: 0,
    });
  });

  it('names a subscription price as monthly', () => {
    const view = priceView(
      { accessType: 'subscription', priceUah: 2000, listPriceUah: null },
      'Coursera',
      'uk',
    );
    expect(view).toMatchObject({ kind: 'amount', unit: 'на місяць, підписка' });
  });

  it('names an unknown price and where to find it', () => {
    expect(
      priceView(
        { accessType: 'subscription', priceUah: null, listPriceUah: null },
        'Coursera',
        'uk',
      ),
    ).toEqual({
      kind: 'unknown',
      label: 'Ціна на Coursera',
      unit: 'доступ за підпискою',
    });
    expect(
      priceView(
        { accessType: 'paid', priceUah: null, listPriceUah: null },
        'Udemy',
        'uk',
      ),
    ).toMatchObject({
      kind: 'unknown',
      unit: 'оплата на сайті платформи',
    });
  });

  it('tells what the certificate costs on a free audit', () => {
    expect(
      priceView(
        { accessType: 'free_audit', priceUah: 9016, listPriceUah: null },
        'edX',
        'uk',
      ),
    ).toEqual({
      kind: 'free',
      unit: `сертифікат ${formatUah(9016)}`,
    });
    expect(
      priceView(
        { accessType: 'free_audit', priceUah: null, listPriceUah: null },
        'Coursera',
        'uk',
      ),
    ).toEqual({
      kind: 'free',
      unit: 'сертифікат платний',
    });
  });
});

describe('comparablePrice', () => {
  it('counts free as zero and leaves an unknown price out', () => {
    expect(
      comparablePrice({
        accessType: 'free_audit',
        priceUah: 900,
        listPriceUah: null,
      }),
    ).toBe(0);
    expect(
      comparablePrice({
        accessType: 'paid',
        priceUah: null,
        listPriceUah: null,
      }),
    ).toBeNull();
    expect(
      comparablePrice({
        accessType: 'paid',
        priceUah: 444,
        listPriceUah: null,
      }),
    ).toBe(444);
  });
});

describe('in English', () => {
  it('says what the price covers', () => {
    expect(
      priceView(
        { accessType: 'paid', priceUah: 1200, listPriceUah: null },
        'Udemy',
        'en',
      ),
    ).toMatchObject({ kind: 'amount', unit: 'per course' });
    expect(
      priceView(
        { accessType: 'paid', priceUah: null, listPriceUah: null },
        'Udemy',
        'en',
      ),
    ).toMatchObject({ kind: 'unknown', label: 'Price on Udemy' });
  });
});
