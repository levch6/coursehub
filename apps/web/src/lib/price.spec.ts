import { describe, expect, it } from 'vitest';
import { formatUah } from './format';
import { comparablePrice, priceView, uahInWords } from './price';

describe('uahInWords', () => {
  it.each([
    [0, 'нуль гривень'],
    [1, 'одна гривня'],
    [2, 'дві гривні'],
    [11, 'одинадцять гривень'],
    [21, 'двадцять одна гривня'],
    [444, 'чотириста сорок чотири гривні'],
    [555, 'пʼятсот пʼятдесят пʼять гривень'],
    [777, 'сімсот сімдесят сім гривень'],
    [1000, 'одна тисяча гривень'],
    [1490, 'одна тисяча чотириста девʼяносто гривень'],
    [2524, 'дві тисячі пʼятсот двадцять чотири гривні'],
    [51_000, 'пʼятдесят одна тисяча гривень'],
    [112_000, 'сто дванадцять тисяч гривень'],
    [2_000_001, 'два мільйони одна гривня'],
  ])('%d → %s', (amount, words) => {
    expect(uahInWords(amount)).toBe(words);
  });

  it('rounds to whole hryvnias', () => {
    expect(uahInWords(443.79)).toBe('чотириста сорок чотири гривні');
  });
});

describe('priceView', () => {
  const paid = {
    accessType: 'paid' as const,
    priceUah: 443.79,
    listPriceUah: 665.74,
  };

  it('shows a discounted amount with the list price and the rounded percentage', () => {
    expect(priceView(paid, 'Udemy')).toEqual({
      kind: 'amount',
      amount: 443.79,
      unit: 'за курс',
      listAmount: 665.74,
      discount: 33,
    });
  });

  it('drops a list price that is not higher than the price', () => {
    const view = priceView({ ...paid, listPriceUah: 443.79 }, 'Udemy');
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
    );
    expect(view).toMatchObject({ kind: 'amount', unit: 'на місяць, підписка' });
  });

  it('names an unknown price and where to find it', () => {
    expect(
      priceView(
        { accessType: 'subscription', priceUah: null, listPriceUah: null },
        'Coursera',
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
      ),
    ).toEqual({
      kind: 'free',
      unit: `сертифікат ${formatUah(9016)}`,
    });
    expect(
      priceView(
        { accessType: 'free_audit', priceUah: null, listPriceUah: null },
        'Coursera',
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
