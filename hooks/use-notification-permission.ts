import { useCallback, useEffect } from 'react';
import { AppState, Linking } from 'react-native';

import { useNotificationPermissionStore } from '@/stores/notificationPermissionStore';

/**
 * 알림 허용 상태를 화면에 연결한다. 사용자가 설정 앱에서 바꾸고 돌아올 수 있으므로
 * 앱이 다시 앞으로 올 때마다 새로 읽는다. 상태 자체는 notificationPermissionStore가 가진다.
 */
export function useNotificationPermission() {
  const permission = useNotificationPermissionStore((state) => state.permission);
  const refresh = useNotificationPermissionStore((state) => state.refresh);
  const request = useNotificationPermissionStore((state) => state.requestIfUndetermined);

  useEffect(() => {
    const refreshQuietly = () =>
      void refresh().catch((error) => {
        console.warn('The notification permission state could not be read.', error);
      });

    refreshQuietly();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') refreshQuietly();
    });
    return () => subscription.remove();
  }, [refresh]);

  // iOS는 한 번 거절하면 앱에서 다시 물을 수 없어 설정 앱으로 보내야 한다.
  const openSystemSettings = useCallback(() => {
    void Linking.openSettings().catch((error) => {
      console.warn('The system settings screen could not be opened.', error);
    });
  }, []);

  return { permission, request, openSystemSettings };
}
