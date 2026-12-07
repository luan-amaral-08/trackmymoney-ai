import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap, unwrapVoid } from '@/lib/api/unwrap';
import { queryKeys } from '@/lib/query-keys';
import type { CreateCategoryBody, UpdateCategoryBody } from './category-form';

function useInvalidateManagementData() {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.accounts.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
    ]);
  };
}

export function useCreateCategory() {
  const onSuccess = useInvalidateManagementData();
  return useMutation({
    mutationFn: (body: CreateCategoryBody) => unwrap(api.POST('/categories', { body })),
    onSuccess,
  });
}

export function useUpdateCategory() {
  const onSuccess = useInvalidateManagementData();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateCategoryBody }) =>
      unwrap(api.PATCH('/categories/{id}', { params: { path: { id } }, body })),
    onSuccess,
  });
}

export function useArchiveCategory() {
  const onSuccess = useInvalidateManagementData();
  return useMutation({
    mutationFn: (id: string) => unwrap(api.POST('/categories/{id}/archive', { params: { path: { id } } })),
    onSuccess,
  });
}

export function useUnarchiveCategory() {
  const onSuccess = useInvalidateManagementData();
  return useMutation({
    mutationFn: (id: string) => unwrap(api.POST('/categories/{id}/unarchive', { params: { path: { id } } })),
    onSuccess,
  });
}

export function useDeleteCategory() {
  const onSuccess = useInvalidateManagementData();
  return useMutation({
    mutationFn: (id: string) => unwrapVoid(api.DELETE('/categories/{id}', { params: { path: { id } } })),
    onSuccess,
  });
}
