import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/unwrap';
import { queryKeys } from '@/lib/query-keys';
import { todayLocalDay } from '@/lib/period';
import type { components } from '@/lib/api/schema';

type ConfirmAiBody = components['schemas']['ConfirmAiTransactionDto'];

export function useAiStatus() {
  return useQuery({
    queryKey: queryKeys.ai.status,
    queryFn: ({ signal }) => unwrap(api.GET('/ai/status', { signal })),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function useParseText() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ text }: { text: string }) => unwrap(api.POST('/ai/transactions/parse-text', {
      body: { text: text.trim(), today: todayLocalDay() },
    })),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.ai.status });
    },
  });
}

export function useConfirmAiTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ConfirmAiBody) => unwrap(api.POST('/ai/transactions/confirm', { body })),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.transactions.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
    },
  });
}
