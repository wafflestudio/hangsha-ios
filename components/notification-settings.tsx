import { ActivityIndicator, Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import {
  useNotificationPreferencesQuery,
  useUpdateNotificationPreferences,
} from '@/contexts/NotificationContext';
import { useNotificationPermission } from '@/hooks/use-notification-permission';
import { useTheme } from '@/hooks/use-theme';
import type { NotificationPreferences } from '@/types/notification';

type DetailPreferenceKey = Exclude<keyof NotificationPreferences, 'pushEnabled'>;

const DETAIL_OPTIONS: { key: DetailPreferenceKey; label: string; description: string }[] = [
  {
    key: 'bookmarkEventEnabled',
    label: '찜한 행사 알림',
    description: '지원 마감 당일, 행사 시작·공모전 마감 하루 전에 알려드려요.',
  },
  {
    key: 'interestRecommendationEnabled',
    label: '관심 분야 새 행사',
    description: '관심 분야에 새 행사가 올라오면 알려드려요.',
  },
  {
    key: 'weeklyAiRecommendationEnabled',
    label: '주간 추천',
    description: '한 주에 한 번 맞춤 행사를 추천해드려요.',
  },
];

export function NotificationSettings() {
  const theme = useTheme();
  const { permission, request, openSystemSettings } = useNotificationPermission();
  const preferencesQuery = useNotificationPreferencesQuery();
  const { isSaving, save } = useUpdateNotificationPreferences({
    onSaveFailed: () => {
      Alert.alert('알림 설정 실패', '알림 설정을 저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
    },
  });
  const preferences = preferencesQuery.data;

  const updatePreference = (key: keyof NotificationPreferences, value: boolean) => {
    if (!preferences) return;
    save({ ...preferences, [key]: value });
  };

  const requestPermission = async () => {
    try {
      await request();
    } catch {
      Alert.alert('알림 권한 요청 실패', '잠시 후 다시 시도해주세요.');
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={[styles.title, { color: theme.text }]}>알림</Text>

      {permission === 'denied' ? (
        <PermissionNotice
          message="휴대폰 설정에서 행샤 알림이 꺼져 있어 알림을 받을 수 없어요."
          actionLabel="설정 열기"
          onPress={openSystemSettings}
        />
      ) : permission === 'undetermined' ? (
        <PermissionNotice
          message="알림을 허용하면 찜한 행사 마감을 놓치지 않게 알려드려요."
          actionLabel="알림 허용"
          onPress={requestPermission}
        />
      ) : null}

      {/* 다시 읽기에 실패해도 이미 받아 둔 값이 있으면 스위치를 그대로 쓸 수 있게 둔다. */}
      {preferences ? (
        <>
          <PreferenceRow
            label="푸시 알림 받기"
            description="끄면 아래 알림을 모두 받지 않아요."
            value={preferences.pushEnabled}
            disabled={isSaving}
            onValueChange={(value) => updatePreference('pushEnabled', value)}
          />
          {DETAIL_OPTIONS.map((option) => (
            <PreferenceRow
              key={option.key}
              label={option.label}
              description={option.description}
              value={preferences[option.key]}
              disabled={!preferences.pushEnabled || isSaving}
              onValueChange={(value) => updatePreference(option.key, value)}
            />
          ))}
        </>
      ) : preferencesQuery.isPending ? (
        <ActivityIndicator size="small" color={theme.accent} style={styles.loader} />
      ) : (
        <View style={styles.errorRow}>
          <Text style={[styles.description, { color: theme.textSecondary }]}>
            알림 설정을 불러오지 못했어요.
          </Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => preferencesQuery.refetch()}
            style={({ pressed }) => pressed && styles.pressed}>
            <Text style={[styles.actionText, { color: theme.accent }]}>다시 시도</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function PermissionNotice({
  message,
  actionLabel,
  onPress,
}: {
  message: string;
  actionLabel: string;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <View style={[styles.notice, { backgroundColor: theme.backgroundElement }]}>
      <Text style={[styles.noticeText, { color: theme.text }]}>{message}</Text>
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={onPress}
        style={({ pressed }) => pressed && styles.pressed}>
        <Text style={[styles.actionText, { color: theme.accent }]}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

function PreferenceRow({
  label,
  description,
  value,
  disabled = false,
  onValueChange,
}: {
  label: string;
  description: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const theme = useTheme();

  return (
    <View style={[styles.row, disabled && styles.disabled]}>
      <View style={styles.copy}>
        <Text style={[styles.label, { color: theme.text }]}>{label}</Text>
        <Text style={[styles.description, { color: theme.textSecondary }]}>{description}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ true: theme.accent }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  title: { fontSize: 16, fontWeight: '700' },
  notice: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  actionText: { fontSize: 13, fontWeight: '800' },
  loader: { alignSelf: 'flex-start', marginTop: 12 },
  errorRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  row: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  copy: { flex: 1 },
  label: { fontSize: 14, fontWeight: '700' },
  description: { marginTop: 3, fontSize: 12, lineHeight: 17 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
});
