import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LearningStatsGrid } from './LearningStatsGrid';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      if (key === 'learningSplit') return `Paths: ${opts?.paths} · Courses: ${opts?.courses}`;
      const map: Record<string, string> = {
        totalCourses: 'Total Courses',
        totalLearning: 'Total Learning',
        inProgress: 'In Progress',
        completed: 'Completed',
        certificationsEarned: 'Certifications Earned',
      };
      return map[key] || key;
    },
  }),
}));

describe('LearningStatsGrid', () => {
  it('renders all four stat tiles', () => {
    render(
      <LearningStatsGrid
        totalCourses={10}
        coursesInProgress={3}
        coursesCompleted={5}
        certificationsEarned={2}
      />
    );
    expect(screen.getByText('Total Courses')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Certifications Earned')).toBeInTheDocument();
  });

  it('displays zero-padded values', () => {
    render(
      <LearningStatsGrid
        totalCourses={3}
        coursesInProgress={1}
        coursesCompleted={2}
        certificationsEarned={0}
      />
    );
    expect(screen.getByText('03')).toBeInTheDocument();
    expect(screen.getByText('01')).toBeInTheDocument();
    expect(screen.getByText('02')).toBeInTheDocument();
    expect(screen.getByText('00')).toBeInTheDocument();
  });

  it('does not zero-pad values >= 10', () => {
    render(
      <LearningStatsGrid
        totalCourses={15}
        coursesInProgress={10}
        coursesCompleted={12}
        certificationsEarned={11}
      />
    );
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('11')).toBeInTheDocument();
  });

  // Home/profile pass the paths-vs-courses tally: the total is "learning", each count says its mix.
  it('labels the total as learning and splits each count into paths and courses', () => {
    const split = (paths: number, courses: number) => ({ paths, courses });
    render(
      <LearningStatsGrid
        totalCourses={3}
        coursesInProgress={1}
        coursesCompleted={2}
        certificationsEarned={0}
        splits={{ total: split(1, 2), inProgress: split(0, 1), completed: split(1, 1) }}
      />
    );
    expect(screen.getByText('Total Learning')).toBeInTheDocument();
    expect(screen.queryByText('Total Courses')).not.toBeInTheDocument();
    expect(screen.getByText('Paths: 1 · Courses: 2')).toBeInTheDocument();
    expect(screen.getByText('Paths: 0 · Courses: 1')).toBeInTheDocument();
    expect(screen.getByText('Paths: 1 · Courses: 1')).toBeInTheDocument();
  });
});
