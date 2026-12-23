import React from 'react';
import type { LevelStatusKey } from '../../types/learningPathTypes';

/** Statuses that read as "done" on the step list: a filled tick. */
const DONE: ReadonlySet<LevelStatusKey> = new Set(['completed', 'credited', 'waived']);

interface LPStepMarkerProps {
  status: LevelStatusKey;
  /** Shown inside the circle for a level that is not done or locked (its number). */
  label?: string;
}

/**
 * The circle on the left of each step in the Levels list. Carries the status on its own, so the
 * row needs no badge: tick when done, number in a brick ring when under way, grey number when
 * untouched, lock when locked.
 */
export const LPStepMarker: React.FC<LPStepMarkerProps> = ({ status, label }) => {
  if (DONE.has(status)) {
    return (
      <span className="lp-step-marker lp-step-marker--done" data-status={status} aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
          <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  if (status === 'locked') {
    return (
      <span className="lp-step-marker lp-step-marker--locked" data-status={status} aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
          <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M8 11V8a4 4 0 018 0v3" stroke="currentColor" strokeWidth="2" />
        </svg>
      </span>
    );
  }
  const active = status === 'active' || status === 'creditedPending';
  return (
    <span className={`lp-step-marker${active ? ' lp-step-marker--active' : ''}`} data-status={status} aria-hidden="true">
      {label}
    </span>
  );
};

export default LPStepMarker;
