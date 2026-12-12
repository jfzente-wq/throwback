# Throwback

Hitster-style music timeline party game for one iPad on a table. See [ROADMAP.md](ROADMAP.md).

Live game: https://jfzente-wq.github.io/throwback/ · TIDAL test page: https://jfzente-wq.github.io/throwback/test/

- `index.html` + `src/game.js`: the game · `src/tidal.js`: TIDAL login/search/playback · `test/` + `src/test.js`: test page.
- `src/config.js`: TIDAL Client ID (public, PKCE, no secret), scopes, clip timing.
- Deploys automatically to GitHub Pages on every push to `main` (`.github/workflows/deploy.yml`).
- TIDAL app redirect URI: `https://jfzente-wq.github.io/throwback/`; scopes `user.read search.read playback`.

## Home-screen app login
The home-screen app has its own storage, separate from Safari. If the TIDAL login comes back in
Safari instead of the app, Safari shows **Copy login code**; open the home-screen app and tap
**Paste login code**. Logging in only in Safari does not log in the home-screen app.
