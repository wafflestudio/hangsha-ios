import { create } from 'zustand';

import {
  getNotificationPermissionState,
  type NotificationPermissionState,
  requestNotificationPermissionIfUndetermined,
} from '@/util/notification/notificationPermission';

/**
 * 화면이 보여주는 알림 허용 상태. 권한은 찜 추가 직후·마이페이지 알림 카드·개발용 테스트 알림
 * 세 곳에서 요청되므로, 어느 쪽이 요청해도 같은 값을 보도록 여기 한 곳에 모아 둔다.
 * 아직 OS에서 한 번도 읽지 못했으면 null이다.
 */
type NotificationPermissionStoreState = {
  permission: NotificationPermissionState | null;
  refresh: () => Promise<void>;
  requestIfUndetermined: () => Promise<NotificationPermissionState>;
};

export const useNotificationPermissionStore = create<NotificationPermissionStoreState>((set) => ({
  permission: null,
  refresh: async () => {
    set({ permission: await getNotificationPermissionState() });
  },
  requestIfUndetermined: async () => {
    const permission = await requestNotificationPermissionIfUndetermined();
    set({ permission });
    return permission;
  },
}));
