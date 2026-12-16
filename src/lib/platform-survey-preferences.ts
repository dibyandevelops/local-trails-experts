const SURVEY_COMPLETED_KEY = 'locoxperts-platform-survey-completed-v1';
const SURVEY_DISMISSED_KEY = 'locoxperts-platform-survey-dismissed-v1';
export const PLATFORM_SURVEY_STATE_EVENT = 'locoxperts-platform-survey-state';

export function markPlatformSurveyCompleted() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SURVEY_COMPLETED_KEY, 'true');
  } catch {
    // Keep the survey flow usable when browser storage is disabled.
  }
  window.dispatchEvent(new Event(PLATFORM_SURVEY_STATE_EVENT));
}

export function dismissPlatformSurveyPrompt() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SURVEY_DISMISSED_KEY, 'true');
  } catch {
    // Dismissal is a convenience; it should not block the page.
  }
  window.dispatchEvent(new Event(PLATFORM_SURVEY_STATE_EVENT));
}

export function shouldShowPlatformSurveyPrompt() {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(SURVEY_COMPLETED_KEY) !== 'true' &&
      window.sessionStorage.getItem(SURVEY_DISMISSED_KEY) !== 'true'
    );
  } catch {
    return true;
  }
}
