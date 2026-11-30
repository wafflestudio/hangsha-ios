import * as Notifications from 'expo-notifications';

import { requestNotificationPermissionIfUndetermined } from '@/util/notification/notificationPermission';
import type { EventDetailNotificationType } from '@/util/notification/notificationRoute';

const TEST_NOTIFICATION_DELAY_SECONDS = 10;
const TEST_NOTIFICATION_TYPE: EventDetailNotificationType = 'BOOKMARK_APPLY_DEADLINE';

/**
 * 알림을 눌렀을 때의 화면 이동을 서버·Firebase 없이 확인하기 위한 로컬 알림을 예약한다.
 * data는 알림을 받아 화면을 정하는 쪽(notificationRoute)이 기대하는 형식과 같게 담는다.
 *
 * 알림 권한이 없으면 예약하지 않고 null을 돌려준다. 권한 없이 예약하면 OS가 알림을 버리므로
 * 호출하는 쪽이 "곧 알림이 온다"고 안내하면 안 된다.
 */
export async function scheduleTestEventNotification(event: { id: number; title: string }) {
  if ((await requestNotificationPermissionIfUndetermined()) !== 'granted') return null;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: '[테스트] 북마크 행사 알림',
      body: `${event.title} 지원이 오늘 마감됩니다!`,
      data: { eventId: String(event.id), notificationType: TEST_NOTIFICATION_TYPE },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: TEST_NOTIFICATION_DELAY_SECONDS,
    },
  });

  return TEST_NOTIFICATION_DELAY_SECONDS;
}
