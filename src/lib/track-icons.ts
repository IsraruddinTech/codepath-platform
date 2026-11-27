export const TRACK_ICONS = {
  html: '/assets/tracks/capybara_track_html.png',
  css: '/assets/tracks/capybara_track_css.png',
  javascript: '/assets/tracks/capybara_track_js.png',
  python: '/assets/tracks/capybara_track_python.png',
} as const;

export type TrackLanguage = 'HTML' | 'CSS' | 'JavaScript' | 'Python';

/**
 * Returns the transparent PNG icon URL of the Capybara track mascot
 * matching the given language or slug (HTML, CSS, JavaScript, Python).
 */
export function getTrackIcon(languageOrSlug?: string): string {
  if (!languageOrSlug) return TRACK_ICONS.javascript;
  const val = languageOrSlug.toLowerCase();
  if (val.includes('html')) return TRACK_ICONS.html;
  if (val.includes('css')) return TRACK_ICONS.css;
  if (val.includes('python') || val.includes('py')) return TRACK_ICONS.python;
  return TRACK_ICONS.javascript;
}
