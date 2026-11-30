import type { NotificationRequest } from 'expo-notifications';
import type { Href } from 'expo-router';

/**
 * 행사 하나를 가리키는 알림 종류. 알림 종류 값의 정본은 hangsha-server의 NotificationType이고,
 * 그 가운데 행사 상세로 보낼 종류만 여기 적는다.
 */
const EVENT_DETAIL_NOTIFICATION_TYPES = [
  'BOOKMARK_APPLY_DEADLINE',
  'BOOKMARK_EVENT_START',
  'BOOKMARK_CONTEST_DEADLINE',
] as const;

export type EventDetailNotificationType = (typeof EVENT_DETAIL_NOTIFICATION_TYPES)[number];

function isEventDetailNotificationType(value: string): value is EventDetailNotificationType {
  return (EVENT_DETAIL_NOTIFICATION_TYPES as readonly string[]).includes(value);
}

/**
 * 알림에 실려 온 data를 꺼낸다. 원격 푸시에서 data가 어디에 담기는지가 플랫폼마다 다르다.
 *
 * iOS는 payload 전체가 trigger.payload에 들어오고, content.data에는 payload의 'body' 키 아래
 * 객체만 담긴다. Android는 Firebase가 보낸 data를 content.data에 그대로 넣고 trigger.payload는
 * 비어 있다(expo-notifications의 NotificationRecords.swift와 NotificationSerializer.java).
 * 기기에서 예약한 알림은 두 플랫폼 모두 content.data로 들어온다.
 */
function getNotificationData(request: NotificationRequest): Record<string, unknown> | undefined {
  const trigger = request.trigger;
  if (trigger && 'type' in trigger && trigger.type === 'push') {
    return trigger.payload ?? request.content.data;
  }

  return request.content.data;
}

/**
 * 알림을 눌렀을 때 이동할 화면을 정한다. 이동 대상이 정해지지 않은 알림 종류이거나 행사 번호가
 * 올바르지 않으면 null을 돌려주고, 호출하는 쪽은 화면을 이동하지 않는다.
 *
 * 받는 쪽인 이 함수가 기대하는 형식은 notificationType과 eventId를 data 최상위에 담은 모양이다.
 * 보내는 쪽 구현이 아직 없으므로, 발송이 붙을 때 이 형식과 맞는지 실제 푸시로 확인해야 한다.
 */
export function getNotificationHref(request: NotificationRequest): Href | null {
  const data = getNotificationData(request);

  const notificationType = data?.notificationType;
  if (typeof notificationType !== 'string') return null;
  if (!isEventDetailNotificationType(notificationType)) return null;

  // 행사 번호는 1 이상의 정수를 적은 문자열로 온다.
  const eventId = data?.eventId;
  if (typeof eventId !== 'string' || !/^[1-9][0-9]*$/.test(eventId)) return null;
  if (!Number.isSafeInteger(Number(eventId))) return null;

  return { pathname: '/event/[id]', params: { id: eventId } };
}
