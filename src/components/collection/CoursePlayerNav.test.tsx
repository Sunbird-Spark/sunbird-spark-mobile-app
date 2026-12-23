import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CoursePlayerNav from './CoursePlayerNav';

vi.mock('@ionic/react', () => ({
  IonFooter: ({ children }: { children: React.ReactNode }) => <footer>{children}</footer>,
  IonToolbar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const t = (key: string) => key;
const ids = ['do_1', 'do_2', 'do_3'];

describe('CoursePlayerNav', () => {
  it('opens the next lesson when Next is tapped', () => {
    const onGo = vi.fn();
    render(<CoursePlayerNav contentIds={ids} currentId="do_2" onGo={onGo} t={t} />);
    fireEvent.click(screen.getByTestId('cp-player-next'));
    expect(onGo).toHaveBeenCalledWith('do_3');
  });

  it('opens the previous lesson when Previous is tapped', () => {
    const onGo = vi.fn();
    render(<CoursePlayerNav contentIds={ids} currentId="do_2" onGo={onGo} t={t} />);
    fireEvent.click(screen.getByTestId('cp-player-prev'));
    expect(onGo).toHaveBeenCalledWith('do_1');
  });

  it('shows where the learner is in the course', () => {
    render(<CoursePlayerNav contentIds={ids} currentId="do_2" onGo={vi.fn()} t={t} />);
    expect(screen.getByTestId('cp-player-count')).toHaveTextContent('2 / 3');
  });

  it('disables Previous on the first lesson', () => {
    render(<CoursePlayerNav contentIds={ids} currentId="do_1" onGo={vi.fn()} t={t} />);
    expect(screen.getByTestId('cp-player-prev')).toBeDisabled();
    expect(screen.getByTestId('cp-player-next')).toBeEnabled();
  });

  it('disables Next on the last lesson', () => {
    render(<CoursePlayerNav contentIds={ids} currentId="do_3" onGo={vi.fn()} t={t} />);
    expect(screen.getByTestId('cp-player-next')).toBeDisabled();
    expect(screen.getByTestId('cp-player-prev')).toBeEnabled();
  });

  it('renders nothing when the lesson is not in the course list (negative)', () => {
    const { container } = render(<CoursePlayerNav contentIds={ids} currentId="do_x" onGo={vi.fn()} t={t} />);
    expect(container).toBeEmptyDOMElement();
  });
});
