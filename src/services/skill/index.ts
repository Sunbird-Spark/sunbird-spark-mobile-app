import { SkillService } from './SkillService';

export { SkillService };
export const skillService = new SkillService();

export { normaliseProfile, normaliseGap, normaliseRecommendation, normaliseFrameworkMeta } from './skillMappers';

export {
  frameworkCategories,
  skillName,
  resolveSkillLabel,
  type SkillVocabulary,
  type SkillLabel,
  type FrameworkReadResponse,
} from './skillTree';

export { skillSource } from './skillSource';
