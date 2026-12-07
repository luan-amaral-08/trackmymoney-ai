import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ApiError } from '@/lib/api/unwrap';
import { useCategories } from '@/features/transactions/hooks';
import { useCreateCategory, useUpdateCategory } from './hooks';
import {
  CATEGORY_COLORS,
  categoryFormSchema,
  defaultCategoryValues,
  hasCategoryChanges,
  toCreateCategoryBody,
  toUpdateCategoryBody,
} from './category-form';
import type { CategoryFormValues } from './category-form';
import type { components } from '@/lib/api/schema';

type Category = components['schemas']['CategoryResponseDto'];

type Props = {
  category?: Category;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (created: boolean) => void;
};

export function CategoryDialog({ category, open, onOpenChange, onSaved }: Props) {
  const categories = useCategories();
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  const inFlight = useRef(false);
  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
    defaultValues: category
      ? { name: category.name, type: category.type, color: category.color ?? '' }
      : defaultCategoryValues('EXPENSE', categories.data ?? []),
  });
  const { control, register, reset, setValue } = form;
  const [name, type, color] = useWatch({ control, name: ['name', 'type', 'color'] });
  const values: CategoryFormValues = { name, type, color };
  const changed = category ? hasCategoryChanges(category, values) : true;

  useEffect(() => {
    if (!open) return;
    if (category) {
      reset({ name: category.name, type: category.type, color: category.color ?? '' });
    } else {
      reset(defaultCategoryValues('EXPENSE', categories.data ?? []));
    }
  // Initialize once when the dialog opens; a refetch must not erase a user's edits.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, category, reset]);

  useEffect(() => {
    if (open && !category && categories.data && !form.formState.isDirty) {
      setValue('color', defaultCategoryValues(type, categories.data).color);
    }
  }, [open, category, categories.data, form.formState.isDirty, setValue, type]);

  function close(nextOpen: boolean) {
    if (!nextOpen) {
      reset(defaultCategoryValues('EXPENSE', categories.data ?? []));
      form.clearErrors();
    }
    onOpenChange(nextOpen);
  }

  async function submit(valuesToSave: CategoryFormValues) {
    if (inFlight.current) return;
    inFlight.current = true;
    form.clearErrors('root.server');
    try {
      if (category) {
        await updateMutation.mutateAsync({
          id: category.id,
          body: toUpdateCategoryBody(category, valuesToSave),
        });
      } else {
        await createMutation.mutateAsync(toCreateCategoryBody(valuesToSave));
      }
    } catch (error) {
      let message = 'Could not save the category. Please try again.';
      if (error instanceof ApiError) {
        if (error.status === 400) message = error.message || 'Please check the information you entered.';
        if (error.status === 409) message = error.message;
        if (error.status === 404) {
          message = 'This category no longer exists. The list was refreshed.';
          void categories.refetch();
        }
        if (error.status === 429) message = 'Too many requests. Please wait a moment.';
      }
      form.setError('root.server', { type: 'server', message });
      inFlight.current = false;
      return;
    }
    inFlight.current = false;
    onSaved(!category);
    close(false);
  }

  const pending = createMutation.isPending || updateMutation.isPending || form.formState.isSubmitting;
  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{category ? 'Edit category' : 'Add category'}</DialogTitle>
          <DialogDescription>{category ? 'Update the category details.' : 'Enter the category details.'}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={(event) => void form.handleSubmit(submit)(event)}>
          <div className="space-y-2">
            <label htmlFor="category-name">Name</label>
            <Input id="category-name" autoComplete="off" aria-invalid={Boolean(errors.name)} {...register('name')} />
            {errors.name?.message && <p className="text-sm text-destructive">{errors.name.message}</p>}
          </div>
          {category ? (
            <div className="space-y-2">
              <span className="block text-sm font-medium">Type</span>
              <p>{category.type === 'EXPENSE' ? 'Expense' : 'Income'}</p>
              <p className="text-sm text-muted-foreground">The type can't be changed</p>
            </div>
          ) : (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Type</legend>
              <RadioGroup value={type} onValueChange={(value) => {
                if (value !== 'EXPENSE' && value !== 'INCOME') return;
                setValue('type', value, { shouldDirty: true, shouldValidate: true });
                setValue('color', defaultCategoryValues(value, categories.data ?? []).color, { shouldDirty: true });
              }}>
                <label className="flex items-center gap-2"><RadioGroupItem value="EXPENSE" /> Expense</label>
                <label className="flex items-center gap-2"><RadioGroupItem value="INCOME" /> Income</label>
              </RadioGroup>
              {errors.type?.message && <p className="text-sm text-destructive">{errors.type.message}</p>}
            </fieldset>
          )}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Color</legend>
            <RadioGroup
              className="grid grid-cols-5 gap-2"
              value={color}
              onValueChange={(value) => setValue('color', value, { shouldDirty: true, shouldValidate: true })}
            >
              <label className="flex items-center gap-2">
                <RadioGroupItem value="" aria-label="No color" />
                <span className="sr-only">No color</span>
              </label>
              {CATEGORY_COLORS.map((item) => (
                <label key={item.hex} className="flex items-center gap-2">
                  <RadioGroupItem value={item.hex} aria-label={item.name} />
                  <span
                    aria-hidden="true"
                    className="flex size-8 items-center justify-center rounded-full border"
                    style={{ backgroundColor: item.hex }}
                  >
                    {color.toUpperCase() === item.hex && <Check className="size-4 text-white" />}
                  </span>
                  <span className="sr-only">{item.name}</span>
                </label>
              ))}
            </RadioGroup>
            {errors.color?.message && <p className="text-sm text-destructive">{errors.color.message}</p>}
          </fieldset>
          {errors.root?.server?.message && <Alert variant="destructive" role="alert">{errors.root.server.message}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => close(false)}>Cancel</Button>
            <Button type="submit" disabled={!changed || pending}>
              {pending ? 'Saving…' : category ? 'Save' : 'Save category'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
