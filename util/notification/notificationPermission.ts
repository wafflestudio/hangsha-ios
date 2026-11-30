import * as Notifications from 'expo-notifications';

/**
 * 앱이 다루는 알림 허용 상태. 'undetermined'는 앱에서 아직 권한 요청 창을 띄울 수 있는 상태이고,
 * 'denied'는 휴대폰 설정 앱으로 보내야 하는 상태다.
 */
export type NotificationPermissionState = 'granted' | 'undetermined' | 'denied';

/**
 * OS 권한 응답을 앱의 세 가지 상태로 옮기는 유일한 지점.
 * 아직 묻지 않았더라도 다시 물을 수 없는 상태는 거절과 똑같이 다룬다.
 */
function toPermissionState({
  status,
  canAskAgain,
}: Notifications.NotificationPermissionsStatus): NotificationPermissionState {
  if (status === Notifications.PermissionStatus.GRANTED) return 'granted';
  if (status === Notifications.PermissionStatus.UNDETERMINED && canAskAgain) return 'undetermined';
  return 'denied';
}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  return toPermissionState(await Notifications.getPermissionsAsync());
}

/**
 * 아직 한 번도 묻지 않았을 때만 iOS 알림 권한 요청 창을 띄우고, 그 뒤의 상태를 돌려준다.
 * 이미 허용·거절한 사용자에게는 창을 띄우지 않고 현재 상태만 돌려준다.
 */
export async function requestNotificationPermissionIfUndetermined(): Promise<NotificationPermissionState> {
  const current = await getNotificationPermissionState();
  if (current !== 'undetermined') return current;

  return toPermissionState(await Notifications.requestPermissionsAsync());
}
