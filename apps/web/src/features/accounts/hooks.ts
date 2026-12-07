import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap, unwrapVoid } from '@/lib/api/unwrap';
import { queryKeys } from '@/lib/query-keys';
import type { CreateAccountBody, UpdateAccountBody } from './account-form';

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

export function useCreateAccount() {
  const onSuccess = useInvalidateManagementData();
  return useMutation({
    mutationFn: (body: CreateAccountBody) => unwrap(api.POST('/accounts', { body })),
    onSuccess,
  });
}

export function useUpdateAccount() {
  const onSuccess = useInvalidateManagementData();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdateAccountBody }) =>
      unwrap(api.PATCH('/accounts/{id}', { params: { path: { id } }, body })),
    onSuccess,
  });
}

export function useSetDefaultAccount() {
  const onSuccess = useInvalidateManagementData();
  return useMutation({
    mutationFn: (id: string) => unwrap(api.POST('/accounts/{id}/default', { params: { path: { id } } })),
    onSuccess,
  });
}

export function useDeleteAccount() {
  const onSuccess = useInvalidateManagementData();
  return useMutation({
    mutationFn: (id: string) => unwrapVoid(api.DELETE('/accounts/{id}', { params: { path: { id } } })),
    onSuccess,
  });
}
