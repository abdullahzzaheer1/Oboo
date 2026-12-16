import { describe, expect, it } from 'vitest';
import {
  countryOfTimeZone,
  COUNTRY_CURRENCY,
  dependentsOf,
  fromCents,
  hasPermission,
  installOrder,
  lineSubtotalCents,
  MODULES,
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
