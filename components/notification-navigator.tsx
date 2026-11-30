import * as Notifications from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { useAuth } from '@/contexts/AuthProvider';
import { getNotificationHref } from '@/util/notification/notificationRoute';

// iOS는 앱을 보고 있는 동안 도착한 알림을 기본으로 띄우지 않는다.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/**
 * 알림 두 가지를 맡는다. 앱이 보이는 동안 도착한 알림을 띄우는 규칙(위의 handler)과,
 * 사용자가 누른 알림을 해당 화면으로 연결하는 일이다. 앱이 켜져 있을 때, 백그라운드에 있을 때,
 * 꺼진 상태에서 알림으로 실행됐을 때 모두 가장 최근에 누른 알림 하나를 처리한다.
 */
export function NotificationNavigator() {
  const lastResponse = Notifications.useLastNotificationResponse();
  const { isLoading, onboardingStep } = useAuth();
  const pathname = usePathname();

  // 첫 화면('/')은 로그인 확인이 끝나면 다른 화면으로 자동 이동한다.
  // 그보다 먼저 행사 상세를 열면 그 자동 이동이 상세 화면을 덮어쓰므로, 첫 화면을 벗어난 뒤에 처리한다.
  const isInitialRouteSettled = !isLoading && pathname !== '/';

  useEffect(() => {
    if (!isInitialRouteSettled || !lastResponse) return;
    if (lastResponse.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;

    // 지운 알림은 useLastNotificationResponse가 곧바로 null로 돌려주므로 같은 알림을 두 번 처리하지 않는다.
    Notifications.clearLastNotificationResponse();

    // 온보딩 화면 위에 행사 상세를 올리면 온보딩 흐름이 끊기므로 이동하지 않는다.
    if (onboardingStep !== null) return;

    const href = getNotificationHref(lastResponse.notification.request);
    if (href) router.push(href);
  }, [isInitialRouteSettled, lastResponse, onboardingStep]);

  return null;
}
