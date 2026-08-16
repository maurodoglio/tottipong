# TottiPong

TottiPong is a private two-player Pong game that runs as a static web
application. Player discovery uses public Nostr relays through
[Trystero](https://github.com/dmotz/trystero); after discovery, game traffic
travels directly between the two browsers over an encrypted WebRTC data
channel when possible. A Cloudflare Worker supplies short-lived Realtime TURN
credentials when restrictive networks require an encrypted relay.

There is no persistent application server, account system, database, or stored
game state. The credential Worker is stateless and contains no user data.

## Play

1. Open the site and select **Create a private room**.
2. Copy the guest invite and send it to one friend.
3. When both players are connected, each selects **Ready up**.
4. Move with `W`/`S`, the arrow keys, or the on-screen touch controls.

The first player to 7 points wins. Both players can ready up again for a
rematch in the same room.

The room creator is the host and runs the authoritative game simulation. The
guest sends paddle input and receives timestamped snapshots for smooth,
consistent rendering.

## Local development

Requirements:

- Node.js 20.19 or later
- npm

```powershell
npm install
npm run dev
```

Vite serves the project at `http://localhost:5173/tottipong/`.

Useful commands:

```powershell
npm test
npm run build
npm run preview
npm run worker:typecheck
npm run worker:dev
```

## Architecture

- `src/game/` contains the fixed-step simulation, interpolation, renderer, and
  shared game types.
- `src/network/` contains room-link handling, protocol validation, the
  Trystero and TURN adapters, and host/guest session coordination.
- `src/hooks/` connects the session and keyboard controls to React.
- `src/components/` contains the Canvas court.
- `src/App.tsx` implements the lobby and match experience.
- `worker/` contains the stateless, origin-restricted TURN credential endpoint.

Room identifiers contain 128 bits of browser-generated randomness and stay in
the URL fragment, so the static web host does not receive them. Trystero also
uses the room identifier as the signaling password. The host accepts only the
first guest; later peers receive a room-full response.

Tests use a fake in-memory transport, so continuous integration does not depend
on public Nostr relays.

The credential endpoint accepts only the published site and local development
origins, rate-limits callers, keeps the long-lived TURN token server-side, and
returns one-hour credentials with caching disabled.

## Deploy to GitHub Pages

The Vite base path is configured for the `tottipong` project site. The
`deploy-pages.yml` workflow tests and builds the app, then publishes `dist/`
whenever `main` changes.

In the GitHub repository:

1. Open **Settings > Pages**.
2. Set **Source** to **GitHub Actions**.
3. Merge or push to `main`, or run the workflow manually.

## Configure Cloudflare Realtime TURN

TURN prevents the connection error shown when two networks can exchange SDP but
cannot establish a direct WebRTC route.

1. In the Cloudflare dashboard, open **Realtime > TURN Server** and create a
   TURN key. Save its **Turn Token ID** and **API Token**.
2. Create a Cloudflare API token that can edit Workers, and note the Cloudflare
   account ID.
3. Add these GitHub repository Actions secrets:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - `REALTIME_TURN_TOKEN_ID`
   - `REALTIME_TURN_TOKEN_SECRET`
4. Run **Deploy TURN credential Worker**. The workflow deploys
   `tottipong-turn-credentials` and uploads the TURN secrets without placing
   them in source or browser assets.
5. Copy the resulting Workers.dev URL, append `/turn-credentials`, and save the
   complete URL as the repository Actions variable `TURN_CREDENTIALS_URL`.
6. Run **Deploy TottiPong** again so Vite embeds only the public credential
   endpoint URL.

For local Worker development, copy `worker/.dev.vars.example` to
`worker/.dev.vars`, fill in the TURN values, and run `npm run worker:dev`. Set
`VITE_TURN_CREDENTIALS_URL=http://localhost:8787/turn-credentials` in a local
Vite environment file when testing the application against it.

Cloudflare TURN is billed separately from Workers when it relays traffic. Review
the current Realtime TURN pricing and configure account spending controls
before enabling the service.

## Privacy and network limitations

- The invite link is a shared secret, not authenticated access control. Anyone
  with the link can attempt to join.
- Public Nostr relays see encrypted signaling traffic and room-derived routing
  identifiers. They do not carry game traffic after WebRTC connects.
- Direct WebRTC remains the preferred path. Cloudflare Realtime TURN sees
  encrypted relay packets only when direct connectivity fails.
- Origin checks and rate limiting reduce abuse of the credential endpoint but
  do not replace user authentication. Monitor TURN usage and billing.
- The host browser is authoritative but not cheat-resistant.
- Matches disappear when the browsers close; no scores or profiles are stored.

## License

This project is licensed under the Mozilla Public License 2.0. See
[`LICENSE`](LICENSE).
