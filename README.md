# TottiPong

TottiPong is a private two-player Pong game that runs as a static web
application. Player discovery uses public Nostr relays through
[Trystero](https://github.com/dmotz/trystero); after discovery, game traffic
travels directly between the two browsers over an encrypted WebRTC data
channel.

There is no application server, account system, database, or persistent game
state to operate.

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
```

## Architecture

- `src/game/` contains the fixed-step simulation, interpolation, renderer, and
  shared game types.
- `src/network/` contains room-link handling, protocol validation, the
  Trystero adapter, and host/guest session coordination.
- `src/hooks/` connects the session and keyboard controls to React.
- `src/components/` contains the Canvas court.
- `src/App.tsx` implements the lobby and match experience.

Room identifiers contain 128 bits of browser-generated randomness and stay in
the URL fragment, so the static web host does not receive them. Trystero also
uses the room identifier as the signaling password. The host accepts only the
first guest; later peers receive a room-full response.

Tests use a fake in-memory transport, so continuous integration does not depend
on public Nostr relays.

## Deploy to GitHub Pages

The Vite base path is configured for the `tottipong` project site. The
`deploy-pages.yml` workflow tests and builds the app, then publishes `dist/`
whenever `main` changes.

In the GitHub repository:

1. Open **Settings > Pages**.
2. Set **Source** to **GitHub Actions**.
3. Merge or push to `main`, or run the workflow manually.

## Privacy and network limitations

- The invite link is a shared secret, not authenticated access control. Anyone
  with the link can attempt to join.
- Public Nostr relays see encrypted signaling traffic and room-derived routing
  identifiers. They do not carry game traffic after WebRTC connects.
- Some restrictive networks block direct WebRTC connections. This project does
  not configure a TURN relay, because that would introduce a service to operate
  or a managed-service credential. Affected player pairs may be unable to
  connect.
- The host browser is authoritative but not cheat-resistant.
- Matches disappear when the browsers close; no scores or profiles are stored.

## License

This project is licensed under the Mozilla Public License 2.0. See
[`LICENSE`](LICENSE).

