import apiClient from '@/api/client';
import type { NotificationPreferences } from '@/types/notification';

export async function getNotificationPreferences() {
  const response = await apiClient.get<NotificationPreferences>(
    'users/me/notification-preferences',
  );
  return response.data;
}

/** 서버는 네 항목을 모두 받아 통째로 교체한다. */
export async function replaceNotificationPreferences(preferences: NotificationPreferences) {
  const response = await apiClient.put<NotificationPreferences>(
    'users/me/notification-preferences',
    preferences,
  );
  return response.data;
}
