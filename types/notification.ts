/** 서버에 저장되는 사용자별 알림 수신 설정. pushEnabled가 꺼지면 나머지 값과 상관없이 푸시를 받지 않는다. */
export interface NotificationPreferences {
  pushEnabled: boolean;
  bookmarkEventEnabled: boolean;
  interestRecommendationEnabled: boolean;
  weeklyAiRecommendationEnabled: boolean;
}
