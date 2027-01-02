export const SOCIAL_PROFILE_EVENT = "tradecursor-social-profile";

type ProfileResponse = {
  profile?: { id: string; displayName: string; optedIn: boolean; isDemo: boolean };
  error?: string;
};

let pendingProfile: Promise<ProfileResponse> | null = null;

export function notifySocialProfileChanged() {
  pendingProfile = null;
  window.dispatchEvent(new Event(SOCIAL_PROFILE_EVENT));
}

export function usesVerifiedPaperTrades(optedIn: boolean) {
  return optedIn;
}

/** One in-flight profile request so parallel panels share the session cookie. */
export function loadSocialProfile() {
  if (!pendingProfile) {
    pendingProfile = fetch("/api/social/me").then((response) => response.json() as Promise<ProfileResponse>);
  }
  return pendingProfile;
}
