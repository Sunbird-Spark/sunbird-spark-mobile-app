import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppInitializer } from '../AppInitializer';
import { useAuth } from '../contexts/AuthContext';
import { skillService } from '../services/skill';
import { buildRoleTimeline, historyEntries, type RoleTimeline } from '../services/skill/roleHistory';

/** Query key, exported so a target-role change can invalidate it. */
export const ROLE_HISTORY_KEY = 'roleHistory';

/**
 * The signed-in learner's role history, as a timeline. Ported from the portal's
 * `hooks/useRoleHistory.ts` (learner half only - the app has no admin screens).
 */
export function useRoleHistory(): {
  timeline: RoleTimeline | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
} {
  const { userId } = useAuth();
  const query = useQuery({
    queryKey: [ROLE_HISTORY_KEY, userId],
    queryFn: async () => historyEntries((await skillService.roleHistory()).data),
    enabled: Boolean(userId) && AppInitializer.isInitialized(),
  });
  const timeline = useMemo(() => (query.data ? buildRoleTimeline(query.data) : undefined), [query.data]);
  return { timeline, isLoading: query.isLoading, isError: query.isError, refetch: () => void query.refetch() };
}
