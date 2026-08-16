import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { GameCanvas } from "./components/GameCanvas";
import { useGameSession } from "./hooks/useGameSession";
import { useAiGame } from "./hooks/useAiGame";
import { usePaddleControls } from "./hooks/usePaddleControls";
import type { AiDifficulty } from "./game/ai";
import type { Direction } from "./game/types";
import {
  createInviteUrl,
  createRoomHash,
  generateRoomId,
  parseRoomInput,
  readRoomFromHash,
  type RoomDescriptor,
} from "./network/room";
import type { ConnectionState } from "./network/session";

const connectionLabels: Record<ConnectionState, string> = {
  waiting: "Waiting for friend",
  connecting: "Connecting",
  connected: "Peer connected",
  peerLeft: "Peer disconnected",
  roomFull: "Room full",
  error: "Connection error",
};

function Brand() {
  return (
    <a className="brand" href="./" aria-label="TottiPong home">
      <span className="brand-mark" aria-hidden="true">
        TP
      </span>
      <span>TottiPong</span>
    </a>
  );
}

interface LandingProps {
  onCreateRoom: () => void;
  onJoinRoom: (roomId: string) => void;
  onPlayVsAi: (difficulty: AiDifficulty) => void;
}

function Landing({ onCreateRoom, onJoinRoom, onPlayVsAi }: LandingProps) {
  const [roomInput, setRoomInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);

  const submitRoom = (event: FormEvent) => {
    event.preventDefault();
    const roomId = parseRoomInput(roomInput);
    if (!roomId) {
      setInputError("Enter a valid 22-character room code or guest invite.");
      return;
    }
    onJoinRoom(roomId);
  };

  return (
    <main className="app-shell">
      <header className="site-header">
        <Brand />
        <span className="header-note">No accounts. No game server.</span>
      </header>

      <section className="landing-grid">
        <div className="hero-copy">
          <p className="eyebrow">Peer-to-peer arcade</p>
          <h1>Meet me at the net.</h1>
          <p className="lede">
            Spin up a private Pong room, send one link, and play directly
            between your browsers.
          </p>
          <div className="hero-actions">
            <button className="button button-primary" onClick={onCreateRoom}>
              Create a private room
            </button>
            <span className="action-hint">First to 7 wins</span>
          </div>
          <div className="solo-actions">
            <span className="action-hint">Or play vs AI →</span>
            <div className="difficulty-buttons">
              {(["easy", "medium", "hard"] as AiDifficulty[]).map((d) => (
                <button
                  key={d}
                  className="button button-secondary"
                  onClick={() => onPlayVsAi(d)}
                >
                  {d.charAt(0).toUpperCase() + d.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="preview-card card" aria-hidden="true">
          <div className="preview-score">
            <span>3</span>
            <span>5</span>
          </div>
          <div className="preview-court">
            <span className="preview-net" />
            <span className="preview-paddle preview-paddle-left" />
            <span className="preview-ball" />
            <span className="preview-paddle preview-paddle-right" />
          </div>
          <div className="preview-caption">
            <span>HOST</span>
            <span>PEER</span>
          </div>
        </div>
      </section>

      <section className="join-card card">
        <div>
          <p className="section-kicker">Have an invite?</p>
          <h2>Join your friend</h2>
          <p>Paste the invite link or room code they sent you.</p>
        </div>
        <form className="join-form" onSubmit={submitRoom}>
          <label htmlFor="room-code">Invite or room code</label>
          <div className="input-row">
            <input
              id="room-code"
              value={roomInput}
              onChange={(event) => {
                setRoomInput(event.target.value);
                setInputError(null);
              }}
              placeholder="Paste invite here"
              autoComplete="off"
              spellCheck={false}
              aria-describedby={inputError ? "room-code-error" : undefined}
            />
            <button className="button button-secondary" type="submit">
              Join room
            </button>
          </div>
          {inputError && (
            <p className="field-error" id="room-code-error" role="alert">
              {inputError}
            </p>
          )}
        </form>
      </section>

      <section className="how-it-works" aria-labelledby="how-title">
        <div className="section-heading">
          <p className="section-kicker">Two browsers. One court.</p>
          <h2 id="how-title">How it works</h2>
        </div>
        <ol className="steps">
          <li>
            <span>01</span>
            <strong>Create</strong>
            <p>Your browser makes a private, random room.</p>
          </li>
          <li>
            <span>02</span>
            <strong>Invite</strong>
            <p>Send the guest link to exactly one friend.</p>
          </li>
          <li>
            <span>03</span>
            <strong>Play</strong>
            <p>Game data travels over an encrypted WebRTC connection.</p>
          </li>
        </ol>
      </section>

      <footer className="site-footer">
        <span>Static site, peer-to-peer play.</span>
        <span>Public Nostr relays are used only to introduce players.</span>
      </footer>
    </main>
  );
}

interface MatchProps {
  room: RoomDescriptor;
  onLeave: () => void;
}

function Match({ room, onLeave }: MatchProps) {
  const { view, setInput, setReady, retry } = useGameSession(room);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const inputEnabled =
    view.connection === "connected" &&
    (view.game.phase === "countdown" || view.game.phase === "playing");

  usePaddleControls(inputEnabled, setInput);

  const inviteUrl = useMemo(
    () => createInviteUrl(window.location.href, room.roomId),
    [room.roomId],
  );
  const localReady =
    room.role === "host" ? view.hostReady : view.guestReady;
  const partnerReady =
    room.role === "host" ? view.guestReady : view.hostReady;
  const localSide = room.role === "host" ? "left" : "right";
  const localWon = view.game.winner === localSide;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setInviteFeedback("Invite copied");
    } catch (error) {
      setInviteFeedback(
        error instanceof Error ? error.message : "Could not copy the invite.",
      );
    }
  };

  const pressDirection =
    (direction: Direction) =>
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      setInput(direction);
    };

  const releaseDirection = () => setInput(0);

  const readyLabel = localReady
    ? "Cancel ready"
    : view.game.phase === "gameOver"
      ? "Ready for rematch"
      : "Ready up";

  return (
    <main className="match-shell">
      <header className="match-header">
        <Brand />
        <div className="match-header-actions">
          <span className={`status status-${view.connection}`}>
            <span className="status-dot" aria-hidden="true" />
            {connectionLabels[view.connection]}
            {view.latencyMs !== null && ` / ${view.latencyMs} ms`}
          </span>
          <button className="text-button" onClick={onLeave}>
            Leave room
          </button>
        </div>
      </header>

      <section className="match-layout">
        <div className="scoreboard" aria-label="Score">
          <div className={room.role === "host" ? "score is-local" : "score"}>
            <span className="score-label">
              {room.role === "host" ? "YOU / HOST" : "HOST"}
            </span>
            <strong>{view.game.leftScore}</strong>
          </div>
          <span className="score-divider">FIRST TO 7</span>
          <div className={room.role === "guest" ? "score is-local" : "score"}>
            <span className="score-label">
              {room.role === "guest" ? "YOU / GUEST" : "GUEST"}
            </span>
            <strong>{view.game.rightScore}</strong>
          </div>
        </div>

        <div className="game-stage card">
          <GameCanvas state={view.game} />
          {view.game.phase !== "playing" && (
            <div className="game-overlay">
              {(view.connection === "waiting" ||
                view.connection === "connecting") && (
                <div className="overlay-panel">
                  <p className="section-kicker">
                    {room.role === "host" ? "Room is live" : "Finding host"}
                  </p>
                  <h2>
                    {room.role === "host"
                      ? "Waiting for your friend"
                      : "Connecting to the room"}
                  </h2>
                  <p>
                    {room.role === "host"
                      ? "Copy the private invite below and keep this tab open."
                      : "Peer discovery can take a few seconds."}
                  </p>
                </div>
              )}

              {view.connection === "connected" &&
                view.game.phase === "waiting" && (
                  <div className="overlay-panel">
                    <p className="section-kicker">Players connected</p>
                    <h2>{localReady ? "You are ready" : "Ready to serve?"}</h2>
                    <p>
                      {partnerReady
                        ? "Your friend is ready."
                        : "Waiting for your friend to ready up."}
                    </p>
                    <button
                      className={
                        localReady
                          ? "button button-secondary"
                          : "button button-primary"
                      }
                      onClick={() => setReady(!localReady)}
                    >
                      {readyLabel}
                    </button>
                  </div>
                )}

              {view.connection === "connected" &&
                view.game.phase === "countdown" && (
                  <div className="countdown" aria-live="polite">
                    <span>GET READY</span>
                    <strong>{Math.max(1, Math.ceil(view.game.countdown))}</strong>
                  </div>
                )}

              {view.connection === "connected" &&
                view.game.phase === "gameOver" && (
                  <div className="overlay-panel">
                    <p className="section-kicker">Match complete</p>
                    <h2>{localWon ? "You take the match" : "Your friend wins"}</h2>
                    <p>
                      {partnerReady
                        ? "Your friend wants another round."
                        : "First to 7. Same room, fresh score."}
                    </p>
                    <button
                      className={
                        localReady
                          ? "button button-secondary"
                          : "button button-primary"
                      }
                      onClick={() => setReady(!localReady)}
                    >
                      {readyLabel}
                    </button>
                  </div>
                )}

              {(view.connection === "peerLeft" ||
                view.connection === "roomFull" ||
                view.connection === "error") && (
                <div className="overlay-panel">
                  <p className="section-kicker">Connection stopped</p>
                  <h2>
                    {view.connection === "peerLeft"
                      ? room.role === "host"
                        ? "Your friend left"
                        : "The host left"
                      : connectionLabels[view.connection]}
                  </h2>
                  <p>
                    {view.error ??
                      (room.role === "host"
                        ? "The room is still open for a new guest."
                        : "Return home and open the invite again to reconnect.")}
                  </p>
                  {view.connection === "error" && (
                    <button className="button button-primary" onClick={retry}>
                      Retry connection
                    </button>
                  )}
                  {room.role === "guest" &&
                    view.connection !== "error" && (
                      <button
                        className="button button-primary"
                        onClick={onLeave}
                      >
                        Return home
                      </button>
                    )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="match-toolbar">
          <div className="invite-box">
            <div>
              <span>PRIVATE ROOM</span>
              <code>{room.roomId}</code>
            </div>
            <button className="button button-secondary" onClick={copyInvite}>
              {inviteFeedback ?? "Copy invite"}
            </button>
          </div>

          <div className="controls-box">
            <div>
              <span>YOUR PADDLE</span>
              <p>Use W/S or arrow keys</p>
            </div>
            <div className="touch-controls" aria-label="Touch paddle controls">
              <button
                disabled={!inputEnabled}
                onPointerDown={pressDirection(-1)}
                onPointerUp={releaseDirection}
                onPointerCancel={releaseDirection}
                aria-label="Move paddle up"
              >
                UP
              </button>
              <button
                disabled={!inputEnabled}
                onPointerDown={pressDirection(1)}
                onPointerUp={releaseDirection}
                onPointerCancel={releaseDirection}
                aria-label="Move paddle down"
              >
                DOWN
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="match-footer">
        <span>
          You are the {room.role}.{" "}
          {room.role === "host"
            ? "Your browser runs the match simulation."
            : "The host keeps the match synchronized."}
        </span>
        <span>Invite links are private but not access-controlled.</span>
      </footer>
    </main>
  );
}

interface SoloMatchProps {
  difficulty: AiDifficulty;
  onLeave: () => void;
}

const difficultyLabel: Record<AiDifficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

function SoloMatch({ difficulty, onLeave }: SoloMatchProps) {
  const { game, setInput, startGame } = useAiGame(difficulty);
  const inputEnabled =
    game.phase === "countdown" || game.phase === "playing";

  usePaddleControls(inputEnabled, setInput);

  const pressDirection =
    (direction: Direction) =>
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      setInput(direction);
    };

  const releaseDirection = () => setInput(0);

  const playerWon = game.winner === "left";

  return (
    <main className="match-shell">
      <header className="match-header">
        <Brand />
        <div className="match-header-actions">
          <span className="action-hint">
            vs AI · {difficultyLabel[difficulty]}
          </span>
          <button className="text-button" onClick={onLeave}>
            Leave
          </button>
        </div>
      </header>

      <section className="match-layout">
        <div className="scoreboard" aria-label="Score">
          <div className="score is-local">
            <span className="score-label">YOU</span>
            <strong>{game.leftScore}</strong>
          </div>
          <span className="score-divider">FIRST TO 7</span>
          <div className="score">
            <span className="score-label">AI</span>
            <strong>{game.rightScore}</strong>
          </div>
        </div>

        <div className="game-stage card">
          <GameCanvas state={game} />
          {game.phase !== "playing" && (
            <div className="game-overlay">
              {game.phase === "waiting" && (
                <div className="overlay-panel">
                  <p className="section-kicker">
                    Solo · {difficultyLabel[difficulty]}
                  </p>
                  <h2>Ready to serve?</h2>
                  <p>
                    You control the left paddle. First to 7 wins.
                  </p>
                  <button
                    className="button button-primary"
                    onClick={startGame}
                  >
                    Start game
                  </button>
                </div>
              )}

              {game.phase === "countdown" && (
                <div className="countdown" aria-live="polite">
                  <span>GET READY</span>
                  <strong>{Math.max(1, Math.ceil(game.countdown))}</strong>
                </div>
              )}

              {game.phase === "gameOver" && (
                <div className="overlay-panel">
                  <p className="section-kicker">Match complete</p>
                  <h2>{playerWon ? "You win!" : "AI wins"}</h2>
                  <p>First to 7. Same difficulty, fresh score.</p>
                  <button
                    className="button button-primary"
                    onClick={startGame}
                  >
                    Play again
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="match-toolbar">
          <div className="controls-box">
            <div>
              <span>YOUR PADDLE</span>
              <p>Use W/S or arrow keys</p>
            </div>
            <div className="touch-controls" aria-label="Touch paddle controls">
              <button
                disabled={!inputEnabled}
                onPointerDown={pressDirection(-1)}
                onPointerUp={releaseDirection}
                onPointerCancel={releaseDirection}
                aria-label="Move paddle up"
              >
                UP
              </button>
              <button
                disabled={!inputEnabled}
                onPointerDown={pressDirection(1)}
                onPointerUp={releaseDirection}
                onPointerCancel={releaseDirection}
                aria-label="Move paddle down"
              >
                DOWN
              </button>
            </div>
          </div>

          <div className="controls-box">
            <div>
              <span>AI DIFFICULTY</span>
              <p>{difficultyLabel[difficulty]}</p>
            </div>
          </div>
        </div>
      </section>

      <footer className="match-footer">
        <span>Single-player mode. No network required.</span>
        <span>AI difficulty: {difficultyLabel[difficulty]}</span>
      </footer>
    </main>
  );
}

export default function App() {
  const [room, setRoom] = useState<RoomDescriptor | null>(() =>
    readRoomFromHash(window.location.hash),
  );
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty | null>(null);

  useEffect(() => {
    const onHashChange = () => setRoom(readRoomFromHash(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const enterRoom = (descriptor: RoomDescriptor) => {
    window.location.hash = createRoomHash(descriptor.roomId, descriptor.role);
    setRoom(descriptor);
  };

  const leaveRoom = () => {
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}`,
    );
    setRoom(null);
  };

  if (room) {
    return <Match room={room} onLeave={leaveRoom} />;
  }

  if (aiDifficulty) {
    return (
      <SoloMatch
        difficulty={aiDifficulty}
        onLeave={() => setAiDifficulty(null)}
      />
    );
  }

  return (
    <Landing
      onCreateRoom={() =>
        enterRoom({ role: "host", roomId: generateRoomId() })
      }
      onJoinRoom={(roomId) => enterRoom({ role: "guest", roomId })}
      onPlayVsAi={(difficulty) => setAiDifficulty(difficulty)}
    />
  );
}
