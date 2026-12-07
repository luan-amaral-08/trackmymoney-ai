import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { CategoryDialog } from '@/features/categories/category-dialog';
import { DeleteCategoryDialog } from '@/features/categories/delete-category-dialog';
import { useArchiveCategory, useUnarchiveCategory } from '@/features/categories/hooks';
import { CategoryRowActions } from '@/features/categories/category-row-actions';
import { useCategories } from '@/features/transactions/hooks';
import { useTransientMessage } from '@/lib/use-transient-message';
import type { components } from '@/lib/api/schema';

type Category = components['schemas']['CategoryResponseDto'];

export function CategoriesPage() {
  const categoriesQuery = useCategories();
  const archiveMutation = useArchiveCategory();
  const restoreMutation = useUnarchiveCategory();
  const { message, announce } = useTransientMessage();
  const [showArchived, setShowArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [actionError, setActionError] = useState<string>();

  const allCategories = categoriesQuery.data ?? [];
  const visibleCategories = allCategories
    .filter((category) => showArchived || category.archivedAt === null)
    .sort((left, right) => left.name.localeCompare(right.name));

  async function toggleArchived(category: Category) {
    setActionError(undefined);
    try {
      if (category.archivedAt === null) {
        await archiveMutation.mutateAsync(category.id);
        announce('Category archived.');
      } else {
        await restoreMutation.mutateAsync(category.id);
        announce('Category restored.');
      }
    } catch {
      setActionError(`Could not ${category.archivedAt === null ? 'archive' : 'restore'} the category. Please try again.`);
    }
  }

  function renderSection(type: Category['type'], title: string, emptyLabel: string) {
    const section = visibleCategories.filter((category) => category.type === type);
    const hiddenArchived = !showArchived && allCategories.some((category) => category.type === type && category.archivedAt !== null);
    return (
      <section className="space-y-3" aria-labelledby={`categories-${type.toLowerCase()}`}>
        <h2 id={`categories-${type.toLowerCase()}`} className="text-lg font-semibold">{title}</h2>
        {categoriesQuery.isPending ? (
          <div role="status" aria-label="Loading categories" className="space-y-2">
            {[0, 1, 2].map((row) => <div key={row} className="h-12 rounded-md bg-muted" />)}
          </div>
        ) : section.length === 0 ? (
          <div>
            <p>{emptyLabel}</p>
            {hiddenArchived && <p className="text-sm text-muted-foreground">Archived categories are hidden.</p>}
          </div>
        ) : (
          <ul className="divide-y rounded-md border">
            {section.map((category) => (
              <li key={category.id} className="flex items-center gap-3 p-3">
                <span
                  aria-hidden="true"
                  className="size-4 shrink-0 rounded-full border"
                  style={{ backgroundColor: category.color ?? 'var(--muted)' }}
                />
                <span className="min-w-0 flex-1 truncate">{category.name}</span>
                {category.archivedAt !== null && <Badge variant="secondary">Archived</Badge>}
                <CategoryRowActions
                  name={category.name}
                  archived={category.archivedAt !== null}
                  disabled={archiveMutation.isPending || restoreMutation.isPending}
                  onEdit={() => setEditing(category)}
                  onToggleArchived={() => void toggleArchived(category)}
                  onDelete={() => setDeleting(category)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <title>Categories · TrackMyMoney AI</title>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Categories</h1>
        <Button onClick={() => setCreating(true)}>Add category</Button>
      </div>
      {message && <p role="status">{message}</p>}
      <label className="flex w-fit items-center gap-2">
        <Switch checked={showArchived} onCheckedChange={setShowArchived} />
        <span>Show archived</span>
      </label>
      {actionError && <p role="alert">{actionError}</p>}
      {categoriesQuery.isError ? (
        <div role="alert">
          <p>Could not load categories.</p>
          <Button type="button" variant="outline" onClick={() => void categoriesQuery.refetch()}>Try again</Button>
        </div>
      ) : (
        <div className="space-y-8">
          {renderSection('EXPENSE', 'Expenses', 'No expense categories.')}
          {renderSection('INCOME', 'Income', 'No income categories.')}
        </div>
      )}
      <CategoryDialog
        open={creating || Boolean(editing)}
        category={editing ?? undefined}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
        onSaved={(created) => {
          setCreating(false);
          setEditing(null);
          announce(created ? 'Category created.' : 'Category updated.');
        }}
      />
      {deleting && (
        <DeleteCategoryDialog
          category={deleting}
          open
          onOpenChange={(open) => { if (!open) setDeleting(null); }}
          onDeleted={() => { setDeleting(null); announce('Category deleted.'); }}
          onAlreadyDeleted={() => { setDeleting(null); announce('That category was already deleted.'); }}
          onArchived={() => { setDeleting(null); announce('Category archived.'); }}
        />
      )}
    </div>
  );
}
