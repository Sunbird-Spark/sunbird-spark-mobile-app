import { getClient, ApiResponse } from '../../lib/http-client';
import type {
  SkillProfileResponse,
  SkillGapResponse,
  RecommendResponse,
  CompetencyFrameworkResponse,
  RoleHistoryResponse,
} from '../../types/skillServiceTypes';

/**
 * Thin client over lern's skill and competency-role APIs, ported from the portal's
 * `services/skill/SkillService.ts`. Reached via Kong's mobile/Bearer-token gateway exactly
 * like `services/viewer/ViewerService.ts` (NOT the portal webapp's session-cookie-only
 * `/portal/...` proxy, which 401s for a Bearer token).
 *
 * ROUTING: Kong fronts each action under a per-category prefix BEFORE its own `/v1/...`
 * (`/skill/v1/profile/read`, not `/v1/skill/profile/read`) and rewrites onto the service's
 * own `/v1/skill/...`. Role routes keep the `competency` prefix because they describe a
 * framework's roles rather than a learner.
 *
 *   POST /skill/v1/profile/read
 *   POST /skill/v1/gap/read
 *   POST /skill/v1/recommend
 *   POST /skill/v1/role/update
 *   POST /skill/v1/role/history   (the learner's own role changes)
 *   GET  /competency/v1/role/list/:frameworkId   (404 when the framework has no roles)
 *   POST /competency/v1/role/{assign,read,upsert,retire}   (admin only, checked by lern)
 *
 * LEARNER-FACING ONLY. The portal also wires `competency/v1/role/assign`, an admin action with
 * no mobile screen. The `/private/*` admin routes are never wired here.
 *
 * NO userId IN THE BODY - every learner-facing operation reads the user from the token.
 */
const SKILL = '/skill/v1';
const COMPETENCY = '/competency/v1';

export class SkillService {
  /** The learner's held skills. `evidence: true` expands what proved each one. */
  public profileRead(options?: { evidence?: boolean }): Promise<ApiResponse<SkillProfileResponse>> {
    return getClient().post<SkillProfileResponse>(`${SKILL}/profile/read`, {
      request: { evidence: options?.evidence ?? false },
    });
  }

  /**
   * Readiness against the learner's assigned role AND each target role.
   *
   * Passing `role` explicitly returns that single role as `current` - a preview of a role the
   * learner has not saved as a target.
   */
  public gapRead(request?: { frameworkId?: string; role?: string }): Promise<ApiResponse<SkillGapResponse>> {
    return getClient().post<SkillGapResponse>(`${SKILL}/gap/read`, { request: request ?? {} });
  }

  /** Outstanding skills plus the courses and paths that close them, best first. */
  public recommend(request?: { frameworkId?: string; role?: string }): Promise<ApiResponse<RecommendResponse>> {
    return getClient().post<RecommendResponse>(`${SKILL}/recommend`, { request: request ?? {} });
  }

  /**
   * Saves the learner's target roles. The server REPLACES the stored set with `targetRoles`, and
   * drops `currentRole` on this route - the assigned role is an admin's.
   */
  public updateTargetRoles(request: { frameworkId: string; targetRoles: string[] }): Promise<ApiResponse<unknown>> {
    return getClient().post(`${SKILL}/role/update`, { request });
  }

  /** The learner's own role changes - assigned and target - newest first. */
  public roleHistory(): Promise<ApiResponse<RoleHistoryResponse>> {
    return getClient().post<RoleHistoryResponse>(`${SKILL}/role/history`, { request: {} });
  }

  /** Live roles and the skills each requires, plus every role's name. 404 when there are no roles. */
  public roleList(frameworkId: string): Promise<ApiResponse<CompetencyFrameworkResponse>> {
    return getClient().get<CompetencyFrameworkResponse>(
      `${COMPETENCY}/role/list/${encodeURIComponent(frameworkId)}`
    );
  }
}
