import { describe, expect, it } from 'vitest';
import {
  countryOfTimeZone,
  COUNTRY_CURRENCY,
  dependentsOf,
  fromCents,
  hasPermission,
  installOrder,
  lineDiscountCents,
  lineSubtotalCents,
  listPrice,
  MODULES,
  priceListSchema,
  resolveSelection,
  taxCents,
  toCents,
  twoFactorCodeSchema,
  withDependencies,
} from '../src';

describe('money', () => {
  it('converts without float drift', () => {
    expect(toCents('0.1') + toCents('0.2')).toBe(30);
    expect(fromCents(30)).toBe('0.30');
    expect(toCents(19.999)).toBe(2000);
  });

  it('computes line subtotals and per-line tax', () => {
    expect(lineSubtotalCents(3, '19.99')).toBe(5997);
    expect(lineSubtotalCents('1.5', '10.01')).toBe(1502); // 15.015 -> 15.02
    expect(taxCents(5997, 15)).toBe(900); // 899.55 -> 900
    expect(taxCents(1000, '7.25')).toBe(73); // 72.5 -> 73
  });

  it('takes a line discount off before rounding, once', () => {
    expect(lineSubtotalCents(3, '19.99', 10)).toBe(5397); // 53.973 -> 53.97
    expect(lineSubtotalCents(1, '0.05', 50)).toBe(3); // 0.025 -> 0.03, half away from zero
    expect(lineSubtotalCents(2, 100, 100)).toBe(0);
    expect(lineSubtotalCents('1.5', '10.01', '12.5')).toBe(1314); // 13.138125 -> 13.14
    expect(lineDiscountCents(3, '19.99', 10)).toBe(600);
    expect(() => lineSubtotalCents(1, 10, 101)).toThrow();
  });

  it('stays exact for big orders', () => {
    // 1,000,000 pieces at 99,999.99 less 33.33%: past the range where floats keep every cent.
    expect(lineSubtotalCents(1_000_000, '99999.99', '33.33')).toBe(6_666_999_333_300);
  });
});

describe('price lists', () => {
  const list = {
    discount: 10,
    items: [
      { productId: 'p1', minQuantity: 1, price: 95 },
      { productId: 'p1', minQuantity: 10, price: 90 },
    ],
  };

  it('uses the fixed price for the biggest quantity reached', () => {
    expect(listPrice(list, 'p1', 1, 100)).toEqual({ unitPrice: 95, discount: 0 });
    expect(listPrice(list, 'p1', 9.5, 100)).toEqual({ unitPrice: 95, discount: 0 });
    expect(listPrice(list, 'p1', 10, 100)).toEqual({ unitPrice: 90, discount: 0 });
    expect(listPrice(list, 'p1', 500, 100)).toEqual({ unitPrice: 90, discount: 0 });
  });

  it('gives other products the list discount on their own price', () => {
    expect(listPrice(list, 'p2', 3, '40.00')).toEqual({ unitPrice: 40, discount: 10 });
    expect(listPrice(null, 'p2', 3, '40.00')).toEqual({ unitPrice: 40, discount: 0 });
    expect(listPrice(list, null, 3, 0)).toEqual({ unitPrice: 0, discount: 0 });
  });

  it('refuses two prices for the same product and quantity', () => {
    const item = { productId: '0e6c2b55-8c4f-4d6e-9a4b-4f1f7c9d2a10', minQuantity: 5, price: 1 };
    expect(priceListSchema.safeParse({ name: 'Shops', items: [item, item] }).success).toBe(false);
    expect(priceListSchema.safeParse({ name: 'Shops', items: [item] }).success).toBe(true);
  });
});

describe('permissions', () => {
  it('supports wildcards', () => {
    expect(hasPermission(['*'], 'accounting.write')).toBe(true);
    expect(hasPermission(['*.read'], 'crm.read')).toBe(true);
    expect(hasPermission(['*.read'], 'crm.write')).toBe(false);
    expect(hasPermission(['crm.*'], 'crm.write')).toBe(true);
    expect(hasPermission(['crm.*'], 'sales.write')).toBe(false);
    expect(hasPermission(['*.read', '*.write'], 'settings.manage')).toBe(false);
  });
});

describe('module resolution', () => {
  it('catalog dependencies reference known modules and are acyclic', () => {
    const keys = new Set(MODULES.map((m) => m.key));
    for (const m of MODULES) for (const dep of m.depends) expect(keys.has(dep)).toBe(true);
    expect(() => installOrder(keys)).not.toThrow();
  });

  it('adds transitive dependencies', () => {
    expect([...withDependencies(['pos'])].sort()).toEqual([
      'contacts',
      'inventory',
      'pos',
      'products',
      'sales',
    ]);
  });

  it('keeps user order and places dependencies before dependents', () => {
    const { modules, added } = resolveSelection(['crm', 'sales']);
    expect(modules).toEqual(['contacts', 'crm', 'products', 'sales']);
    expect(added).toEqual(['products']);
  });

  it('install order puts dependencies first', () => {
    const order = installOrder(['manufacturing', 'inventory', 'products']);
    expect(order.indexOf('products')).toBeLessThan(order.indexOf('inventory'));
    expect(order.indexOf('inventory')).toBeLessThan(order.indexOf('manufacturing'));
  });

  it('finds dependents', () => {
    expect(dependentsOf('products', ['contacts', 'products', 'sales', 'crm']).sort()).toEqual(['sales']);
  });
});

describe('countries', () => {
  const codes = Object.entries(COUNTRY_CURRENCY);

  it('gives every country one real currency', () => {
    const known = new Set(Intl.supportedValuesOf('currency'));
    const names = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
    expect(codes.length).toBeGreaterThan(230);
    expect(codes.filter(([country]) => !names.of(country))).toEqual([]);
    expect(codes.filter(([, currency]) => !known.has(currency))).toEqual([]);
    expect(COUNTRY_CURRENCY).toMatchObject({ PK: 'PKR', US: 'USD', DE: 'EUR', AE: 'AED', SN: 'XOF' });
  });

  it('finds the country from the time zone of the device', () => {
    expect(countryOfTimeZone('Asia/Karachi')).toBe('PK');
    expect(countryOfTimeZone('America/Los_Angeles')).toBe('US');
    expect(countryOfTimeZone('Europe/London')).toBe('GB');
    expect(countryOfTimeZone('UTC')).toBeUndefined();
  });
});

describe('2-step codes', () => {
  it('accepts app codes and backup codes typed loosely, and nothing else', () => {
    expect(twoFactorCodeSchema.parse(' 123 456 ')).toBe('123456');
    expect(twoFactorCodeSchema.parse('K7RQ-2MXD')).toBe('k7rq2mxd');
    for (const bad of ['12345', '1234567', 'k7rq-2mx0', 'abcd-efgi', '']) {
      expect(twoFactorCodeSchema.safeParse(bad).success).toBe(false);
    }
  });
});
