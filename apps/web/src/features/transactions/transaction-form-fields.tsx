import { useWatch } from 'react-hook-form';
import type { UseFormReturn } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { parseAmount } from '@/lib/amount';
import { formatMoney } from '@/lib/format';
import type { components } from '@/lib/api/schema';
import { categoriesForType } from './transaction-form';
import type { TransactionFormValues } from './transaction-form';

type Props = {
  form: UseFormReturn<TransactionFormValues>;
  accounts: components['schemas']['AccountResponseDto'][];
  categories: components['schemas']['CategoryResponseDto'][];
  additionalCategory?: components['schemas']['CategoryResponseDto'];
  idPrefix: string;
  onTypeChange: (type: TransactionFormValues['type']) => void;
  showNoCategories?: boolean;
  amountHint?: boolean;
  categoryHint?: boolean;
};

export function TransactionFormFields({ form, accounts, categories, additionalCategory, idPrefix, onTypeChange, showNoCategories = true, amountHint = false, categoryHint = false }: Props) {
  const { control, setValue } = form;
  const type = useWatch({ control, name: 'type' });
  const amount = useWatch({ control, name: 'amount' });
  const accountId = useWatch({ control, name: 'accountId' });
  const categoryId = useWatch({ control, name: 'categoryId' });
  const availableCategories = categoriesForType(categories, type);
  if (additionalCategory?.type === type && !availableCategories.some((item) => item.id === additionalCategory.id)) {
    availableCategories.push(additionalCategory);
  }
  const selectedCategory = availableCategories.find((item) => item.id === categoryId);
  const account = accounts.find((item) => item.id === accountId);
  const parsedAmount = parseAmount(amount);
  const errors = form.formState.errors;

  return (
    <>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Type</legend>
        <RadioGroup value={type} onValueChange={(value) => {
          if (value !== 'EXPENSE' && value !== 'INCOME') return;
          onTypeChange(value);
        }}>
          <label className="flex items-center gap-2"><RadioGroupItem value="EXPENSE" /> Expense</label>
          <label className="flex items-center gap-2"><RadioGroupItem value="INCOME" /> Income</label>
        </RadioGroup>
      </fieldset>
      <div className="space-y-2">
        <label htmlFor={`${idPrefix}-amount`}>Amount</label>
        <Input id={`${idPrefix}-amount`} inputMode="decimal" autoComplete="off" placeholder="0.00"
          aria-invalid={Boolean(errors.amount)} aria-describedby={[errors.amount ? `${idPrefix}-amount-error` : '', amountHint ? `${idPrefix}-amount-hint` : ''].filter(Boolean).join(' ') || undefined}
          {...form.register('amount')} />
        {amountHint && <p id={`${idPrefix}-amount-hint`} className="text-sm text-muted-foreground">Please fill this in.</p>}
        {parsedAmount.ok && account && <p>= {formatMoney(parsedAmount.cents, account.currency)}</p>}
        {errors.amount?.message && <p id={`${idPrefix}-amount-error`} className="text-sm text-destructive">{errors.amount.message}</p>}
      </div>
      <div className="space-y-2">
        <label htmlFor={`${idPrefix}-description`}>Description</label>
        <Input id={`${idPrefix}-description`} aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? `${idPrefix}-description-error` : undefined} {...form.register('description')} />
        {errors.description?.message && <p id={`${idPrefix}-description-error`} className="text-sm text-destructive">{errors.description.message}</p>}
      </div>
      <div className="space-y-2">
        <label htmlFor={`${idPrefix}-merchant`}>Merchant (optional)</label>
        <Input id={`${idPrefix}-merchant`} aria-invalid={Boolean(errors.merchant)}
          aria-describedby={errors.merchant ? `${idPrefix}-merchant-error` : undefined} {...form.register('merchant')} />
        {errors.merchant?.message && <p id={`${idPrefix}-merchant-error`} className="text-sm text-destructive">{errors.merchant.message}</p>}
      </div>
      <div className="space-y-2">
        <label htmlFor={`${idPrefix}-date`}>Date</label>
        <Input id={`${idPrefix}-date`} type="date" aria-invalid={Boolean(errors.date)}
          aria-describedby={errors.date ? `${idPrefix}-date-error` : undefined} {...form.register('date')} />
        {errors.date?.message && <p id={`${idPrefix}-date-error`} className="text-sm text-destructive">{errors.date.message}</p>}
      </div>
      <div className="space-y-2">
        <label htmlFor={`${idPrefix}-category`}>Category</label>
        <Select value={categoryId || null} onValueChange={(value) => setValue('categoryId', value ?? '', { shouldDirty: true, shouldValidate: true })}>
          <SelectTrigger id={`${idPrefix}-category`} className="w-full" aria-invalid={Boolean(errors.categoryId)}
            aria-describedby={[errors.categoryId ? `${idPrefix}-category-error` : '', categoryHint ? `${idPrefix}-category-hint` : ''].filter(Boolean).join(' ') || undefined}>
            <SelectValue>
              {selectedCategory
                ? `${selectedCategory.name}${selectedCategory.archivedAt !== null ? ' (archived)' : ''}`
                : 'Select a category'}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {availableCategories.map((item) => <SelectItem key={item.id} value={item.id}>
              {item.name}{item.archivedAt !== null ? ' (archived)' : ''}
            </SelectItem>)}
          </SelectContent>
        </Select>
        {showNoCategories && availableCategories.length === 0 && <p>No categories for this type</p>}
        {categoryHint && <p id={`${idPrefix}-category-hint`} className="text-sm text-muted-foreground">Please fill this in.</p>}
        {errors.categoryId?.message && <p id={`${idPrefix}-category-error`} className="text-sm text-destructive">{errors.categoryId.message}</p>}
      </div>
      {accounts.length > 1 && (
        <div className="space-y-2">
          <label htmlFor={`${idPrefix}-account`}>Account</label>
          <Select value={accountId || null} onValueChange={(value) => setValue('accountId', value ?? '', { shouldDirty: true, shouldValidate: true })}>
            <SelectTrigger id={`${idPrefix}-account`} className="w-full" aria-invalid={Boolean(errors.accountId)}
              aria-describedby={errors.accountId ? `${idPrefix}-account-error` : undefined}>
              <SelectValue>{account?.name ?? 'Select an account'}</SelectValue>
            </SelectTrigger>
            <SelectContent>{accounts.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}
      {errors.accountId?.message && <p id={`${idPrefix}-account-error`} className="text-sm text-destructive">{errors.accountId.message}</p>}
    </>
  );
}
