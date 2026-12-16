import {
  dismissPlatformSurveyPrompt,
  markPlatformSurveyCompleted,
  shouldShowPlatformSurveyPrompt,
} from '@/lib/platform-survey-preferences';

describe('platform survey prompt preference', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('shows the invitation by default and only remembers dismissal for this session', () => {
    expect(shouldShowPlatformSurveyPrompt()).toBe(true);

    dismissPlatformSurveyPrompt();
    expect(shouldShowPlatformSurveyPrompt()).toBe(false);

    window.sessionStorage.clear();
    expect(shouldShowPlatformSurveyPrompt()).toBe(true);
  });

  it('stops showing the invitation after a completed survey', () => {
    markPlatformSurveyCompleted();
    expect(shouldShowPlatformSurveyPrompt()).toBe(false);
  });
});
