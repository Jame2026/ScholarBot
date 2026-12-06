/**
 * Client-side entry: TanStack Query hooks over the API client.
 *
 * Import from `@scholarbot/api-client/react` in client components only — the
 * root entry stays free of React so Server Components can use it.
 */

export { ApiClientProvider, useApiClient, type ApiClientProviderProps } from './api-client-provider'
export { useChapters, useGrades, useLesson, useLessons, useSubjects } from './use-lessons'
export { useEntitlements, useMe, useProgress, useSubscription, useUsage } from './use-me'
export { usePlans } from './use-plans'
export {
  isOrderSettled,
  ORDER_POLL_INTERVAL_MS,
  useCreateOrder,
  useOrderStatus,
} from './use-order-status'
export {
  useTutorChat,
  useTutorFeedback,
  useTutorUsage,
  type SendTutorFeedbackInput,
  type TutorChatContext,
  type TutorChatMessage,
  type UseTutorChatResult,
} from './use-tutor-chat'
export { queryKeys, type QueryKey } from '../query-keys'
