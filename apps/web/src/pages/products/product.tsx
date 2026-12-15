import { MoneyField, SelectField, TextField } from '../../components/screens/form';
import { useSession } from '../../lib/session';
import type { Product } from '../../lib/types';

export const KIND_TEXT: Record<Product['type'], string> = {
  storable: 'Goods on stock',
  consumable: 'Goods without stock',
  service: 'Service',
};

export interface ProductForm {
  name: string;
  sku: string;
  type: Product['type'];
  salePrice: string;
  cost: string;
  taxRate: string;
  uom: string;
  lowStockLevel: string;
}

export const newProduct: ProductForm = {
  name: '',
  sku: '',
  type: 'storable',
  salePrice: '0',
  cost: '0',
  taxRate: '0',
  uom: 'Units',
  lowStockLevel: '',
};

export const productForm = (p: Product): ProductForm => ({
  name: p.name,
  sku: p.sku ?? '',
  type: p.type,
  salePrice: p.salePrice,
  cost: p.cost,
  taxRate: String(Number(p.taxRate)),
  uom: p.uom,
  lowStockLevel: p.lowStockLevel === null ? '' : String(Number(p.lowStockLevel)),
});

/** Only what is in `form` is sent. */
export const productBody = ({ salePrice, cost, taxRate, lowStockLevel, ...rest }: Partial<ProductForm>) => ({
  ...rest,
  ...(salePrice === undefined ? {} : { salePrice: Number(salePrice) }),
  ...(cost === undefined ? {} : { cost: Number(cost) }),
  ...(taxRate === undefined ? {} : { taxRate: Number(taxRate) }),
  ...(lowStockLevel === undefined
    ? {}
    : { lowStockLevel: lowStockLevel === '' ? null : Number(lowStockLevel) }),
});

export function ProductFields({
  values,
  set,
  isNew,
}: {
  values: ProductForm;
  set: (patch: Partial<ProductForm>) => void;
  isNew?: boolean;
}) {
  const { has, currency } = useSession();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label="Name"
        className="sm:col-span-2"
        required
        maxLength={160}
        autoFocus={isNew}
        value={values.name}
        onChange={(name) => set({ name })}
      />
      <TextField
        label="Code"
        hint="Your own number for it, also called SKU."
        maxLength={60}
        value={values.sku}
        onChange={(sku) => set({ sku })}
      />
      <SelectField
        label="Kind"
        hint={values.type === 'storable' ? 'Oboo counts how many you have.' : undefined}
        value={values.type}
        onChange={(type) => set({ type: type as Product['type'] })}
      >
        {Object.entries(KIND_TEXT).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <MoneyField
        label={`Price (${currency})`}
        value={values.salePrice}
        onChange={(salePrice) => set({ salePrice })}
      />
      <MoneyField
        label={`What it costs you (${currency})`}
        value={values.cost}
        onChange={(cost) => set({ cost })}
      />
      <TextField
        label="Tax (%)"
        type="number"
        inputMode="decimal"
        min="0"
        max="100"
        step="any"
        required
        value={values.taxRate}
        onChange={(taxRate) => set({ taxRate })}
      />
      <TextField
        label="Counted in"
        required
        maxLength={20}
        placeholder="Units, kg, boxes"
        value={values.uom}
        onChange={(uom) => set({ uom })}
      />
      {has('inventory') && values.type === 'storable' && (
        <TextField
          label="Low stock level"
          hint="Your home screen warns you when this many are left. Leave it empty to be warned only when it runs out."
          className="sm:col-span-2"
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="For example 10"
          value={values.lowStockLevel}
          onChange={(lowStockLevel) => set({ lowStockLevel })}
        />
      )}
    </div>
  );
}
