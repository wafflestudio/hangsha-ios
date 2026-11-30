import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as notificationApi from '@/api/notification';
import { useAuth } from '@/contexts/AuthProvider';
import { userDataKeys } from '@/contexts/UserDataContext';
import type { NotificationPreferences } from '@/types/notification';

/** 진행 중인 저장이 있는지 확인하는 데 쓰는 키. 화면이 여러 번 열려도 저장은 앱 전체에서 하나만 돈다. */
const saveMutationKey = ['notification-preferences', 'save'] as const;

export function useNotificationPreferencesQuery() {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: userDataKeys.notificationPreferences(),
    queryFn: notificationApi.getNotificationPreferences,
    enabled: isAuthenticated,
  });
}

/**
 * 알림 설정 저장. 스위치가 바로 반응하도록 화면 값을 먼저 바꾸고, 저장에 실패하면 이전 값으로
 * 되돌린 뒤 서버 값을 다시 읽어 화면과 서버가 어긋난 채로 남지 않게 한다.
 *
 * 서버는 네 항목을 통째로 교체하므로 저장이 겹치면 앞선 요청의 값이 나중 요청에 섞여 저장된다.
 * 그래서 진행 중인 저장이 있으면 save는 아무것도 하지 않는다. 이 판단은 화면 상태가 아니라
 * 저장 목록을 직접 보고 하므로, 같은 렌더 안의 연속 호출과 화면을 닫았다 다시 연 경우까지 막는다.
 * isSaving은 스위치를 흐리게 보여주는 데만 쓴다.
 */
export function useUpdateNotificationPreferences({ onSaveFailed }: { onSaveFailed: () => void }) {
  const queryClient = useQueryClient();
  const preferencesKey = userDataKeys.notificationPreferences();

  const mutation = useMutation({
    mutationKey: saveMutationKey,
    mutationFn: notificationApi.replaceNotificationPreferences,
    onMutate: async (nextPreferences) => {
      await queryClient.cancelQueries({ queryKey: preferencesKey });
      const previousPreferences =
        queryClient.getQueryData<NotificationPreferences>(preferencesKey);
      queryClient.setQueryData(preferencesKey, nextPreferences);
      return { previousPreferences };
    },
    onError: (_error, _nextPreferences, context) => {
      if (context?.previousPreferences) {
        queryClient.setQueryData(preferencesKey, context.previousPreferences);
      }
      onSaveFailed();
      // 서버가 저장을 마친 뒤 응답만 못 받았을 수 있으므로 서버 값을 다시 읽어 맞춘다.
      // 기다리지 않는다. 기다리면 느린 연결에서 다시 읽기가 끝날 때까지 스위치가 잠긴 채로 남는다.
      void queryClient.invalidateQueries({ queryKey: preferencesKey });
    },
    onSuccess: (savedPreferences) => {
      queryClient.setQueryData(preferencesKey, savedPreferences);
    },
  });

  return {
    isSaving: mutation.isPending,
    save: (preferences: NotificationPreferences) => {
      if (queryClient.isMutating({ mutationKey: saveMutationKey }) > 0) return;
      mutation.mutate(preferences);
    },
  };
}
