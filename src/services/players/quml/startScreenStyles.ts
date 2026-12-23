/**
 * Phone layout for the question set player's start screen (questions, minutes, sections, attempts):
 * a compact list with a full-width button, instead of four large blocks spread over the height.
 *
 * The player renders in a shadow root with hashed class names (`_statsCard_gya2h_187`), so the rules
 * match on the stable part of the name. If a later version renames them, its own layout shows.
 */
const START_SCREEN_CSS = `
@container quml (max-width: 768px) {
  [class*='_overview_'] [class*='_heading_'] { margin-bottom: 1rem; }
  [class*='_overview_'] [class*='_title_'] { margin: 0; font-size: 1.375rem; line-height: 1.3; }
  [class*='_overview_'] [class*='_statsCard_'] {
    display: block;
    flex: none;
    margin: 0;
    padding: 0 1rem;
    border: 1px solid #ebebeb;
    box-shadow: none;
  }
  [class*='_statsCard_'] > [class*='_stat_'] { gap: 0.75rem; padding: 0.75rem 0; }
  [class*='_statsCard_'] > [class*='_stat_'] + [class*='_stat_'] { border-top: 1px solid #ebebeb; }
  [class*='_statsCard_'] [class*='_statIcon_'] { width: 2.25rem; height: 2.25rem; }
  [class*='_statsCard_'] [class*='_statText_'] {
    flex: 1;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  [class*='_statsCard_'] [class*='_statLabel_'] {
    font-size: 0.9375rem;
    font-weight: 400;
    letter-spacing: normal;
    text-transform: none;
    color: #5c5c5c;
  }
  [class*='_statsCard_'] [class*='_statValue_'] { font-size: 1rem; font-weight: 600; white-space: nowrap; }
  [class*='_overview_'] [class*='_main_'] { overflow-y: auto; }
  [class*='_overview_'] > [class*='_nextBtn_'] {
    position: static;
    flex-shrink: 0;
    width: 100%;
    justify-content: center;
    margin-top: 1rem;
    padding: 0.875rem 1rem;
    font-size: 1rem;
    box-shadow: none;
  }
}
`;

/** Adds the start-screen styles to a player element that is already on the page. */
export function applyStartScreenStyles(playerElement: HTMLElement): void {
  const root = playerElement.shadowRoot;
  if (!root || root.querySelector('style[data-start-screen]')) return;
  const style = document.createElement('style');
  style.dataset.startScreen = '';
  style.textContent = START_SCREEN_CSS;
  root.appendChild(style);
}
