// Public OAuth client ID from developer.tidal.com. Safe to commit (PKCE, no secret).
// Leave empty to enter it on the page instead (stored only on this device).
export const TIDAL_CLIENT_ID = '0W8VCsfIB0ZSXzvj';

// Must match the Redirect URI registered on developer.tidal.com exactly.
export const REDIRECT_URI = location.origin + import.meta.env.BASE_URL; // https://jfzente-wq.github.io/throwback/ when deployed

// All are "THIRD_PARTY" tier scopes in TIDAL's OpenAPI spec.
export const SCOPES = ['user.read', 'search.read', 'playback'];

export const SEARCH_QUERY = 'Queen Bohemian Rhapsody';
export const CLIP_START_S = 30;
export const CLIP_LENGTH_S = 15;
