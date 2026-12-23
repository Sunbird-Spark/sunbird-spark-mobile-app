import { describe, expect, it } from 'vitest';
import { buildAssessmentReadMap } from './assessmentReadMapper';

describe('buildAssessmentReadMap', () => {
  it('keeps the best score and counts every attempt', () => {
    const attempt = (attemptId: string, score: number) => ({ contentId: 'qs', attemptId, score, max_score: 20 });
    expect(buildAssessmentReadMap({ assessments: [attempt('a', 10), attempt('b', 20), attempt('c', 0)] })).toEqual({
      qs: { contentId: 'qs', score: 20, maxScore: 20, attempts: 3 },
    });
  });

  it('still reads the older one-entry-per-content shape', () => {
    expect(buildAssessmentReadMap({ contents: [{ identifier: 'qs', score: 5, max_score: 10 }] })).toEqual({
      qs: { contentId: 'qs', score: 5, maxScore: 10 },
    });
  });

  it('drops entries with no id or score', () => {
    expect(buildAssessmentReadMap({ assessments: [{ score: 5 }, { contentId: 'qs' }] })).toEqual({});
  });
});
