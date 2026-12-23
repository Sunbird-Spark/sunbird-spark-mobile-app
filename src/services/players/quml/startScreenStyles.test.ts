import { describe, expect, it } from 'vitest';
import { applyStartScreenStyles } from './startScreenStyles';

describe('applyStartScreenStyles', () => {
  it('adds the styles inside the shadow root, once', () => {
    const player = document.createElement('div');
    const root = player.attachShadow({ mode: 'open' });
    applyStartScreenStyles(player);
    applyStartScreenStyles(player);
    expect(root.querySelectorAll('style[data-start-screen]')).toHaveLength(1);
  });

  it('does nothing when the player has no shadow root', () => {
    const player = document.createElement('div');
    applyStartScreenStyles(player);
    expect(player.childElementCount).toBe(0);
  });
});
