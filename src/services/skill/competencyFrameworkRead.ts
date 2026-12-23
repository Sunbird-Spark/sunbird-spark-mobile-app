import { getClient } from '../../lib/http-client';
import type { FrameworkReadResponse } from './skillTree';

/** A framework changes on publish, not per session; refetching on every focus only re-flashes skeletons. */
export const FRAMEWORK_STALE_MS = 30 * 60 * 1000;

/** One cache entry per `CompetencyFramework` read, so the same framework is fetched once. */
export const competencyFrameworkReadKey = (frameworkId: string) => ['competencyFrameworkRead', frameworkId] as const;

/**
 * Knowlg's `CompetencyFramework` read, ported from the portal's
 * `services/skill/competencyFrameworkRead.ts`. The portal goes through its `/portal/...` proxy and
 * `CompetencyFrameworkService`; mobile calls the same Kong route directly with the Bearer token,
 * like `FrameworkService`.
 */
export async function readCompetencyFramework(frameworkId: string): Promise<FrameworkReadResponse> {
  const res = await getClient().get<FrameworkReadResponse>(
    `/competency-framework/v3/read/${encodeURIComponent(frameworkId)}`
  );
  return res.data;
}
