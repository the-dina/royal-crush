import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SoundSynth } from '../audio/synth';
import { chooseBotMove } from '../engine/bot';
import {
  applyLevelLoss,
  applyLevelWin,
  CAMPAIGN_LEVEL_COUNT,
  CASTLE_ROOMS,
  restoreItem,
  spendCoins,
  updateSettings,
} from '../engine/castle';
import { generateEndlessLevel } from '../engine/endless';
import { countRemainingGoals, initGame, reduceGame } from '../engine/reducer';
import { mergeSaves } from '../engine/sync';
import type { GameAction, GameMode, GameState, Pos, SaveData } from '../engine/types';
import { BOOSTER_COSTS } from '../engine/types';
import { ALL_LEVELS, getCampaignLevel } from '../levels/schema';
import { CanvasBoardRenderer } from '../renderer/canvasBoard';
import { attachBoardInput } from '../renderer/input';
import {
  type CloudUser,
  fetchSessionUser,
  loginCloud,
  logoutCloud,
  registerCloud,
  syncWithCloud,
} from '../storage/cloudSync';
import { loadLocalSave, persistLocalSave } from '../storage/persistence';
import { CastleView } from './CastleView';
import { HudBar } from './HudBar';
import { LossModal, SettingsModal, WinModal } from './Modals';

type Tab = 'castle' | 'levels' | 'endless' | 'zen';

export const App: React.FC = () => {
  const [save, setSave] = useState<SaveData>(() => loadLocalSave());
  const [tab, setTab] = useState<Tab>('castle');
  const [game, setGame] = useState<GameState | null>(null);
  const [selected, setSelected] = useState<Pos | null>(null);
  const [hintPositions, setHintPositions] = useState<ReadonlyArray<Pos>>([]);
  const [hammerActive, setHammerActive] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [winStars, setWinStars] = useState<1 | 2 | 3>(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<CanvasBoardRenderer | null>(null);
  const soundRef = useRef<SoundSynth | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const hammerRef = useRef(false);
  const saveRef = useRef<SaveData>(save);

  gameRef.current = game;
  hammerRef.current = hammerActive;
  saveRef.current = save;

  if (!soundRef.current) {
    soundRef.current = new SoundSynth();
  }

  useEffect(() => {
    soundRef.current?.setEnabled(save.settings.sound);
    soundRef.current?.setBatterySaver(save.settings.batterySaver);
    rendererRef.current?.setBatterySaver(save.settings.batterySaver);
  }, [save.settings]);

  const commitSave = useCallback((next: SaveData): void => {
    saveRef.current = next;
    setSave(next);
    persistLocalSave(next);
  }, []);

  const attemptSilentSync = useCallback(async (currentSave: SaveData): Promise<void> => {
    if (!cloudUser) return;
    const res = await syncWithCloud(currentSave);
    if (res.ok && res.data?.save) {
      commitSave(res.data.save);
    }
  }, [cloudUser, commitSave]);

  // Check existing session on startup (never blocks offline startup)
  useEffect(() => {
    void (async () => {
      const me = await fetchSessionUser();
      if (me.ok && me.data?.user) {
        setCloudUser(me.data.user);
        const synced = await syncWithCloud(saveRef.current);
        if (synced.ok && synced.data?.save) {
          commitSave(synced.data.save);
        }
      }
    })();
  }, [commitSave]);

  const startLevel = useCallback((levelId: number, mode: GameMode): void => {
    const level =
      mode === 'endless'
        ? generateEndlessLevel(levelId)
        : getCampaignLevel(levelId) ?? ALL_LEVELS[0]!;
    const seed = ((Date.now() ^ (level.id * 2654435761)) >>> 0);
    const streak = saveRef.current.failStreaks[String(level.id)] ?? 0;
    const initial = initGame(level, mode, seed, streak);
    setHammerActive(false);
    setSelected(null);
    setHintPositions([]);
    setGame(initial);
    soundRef.current?.playClick();
  }, []);

  const dispatchGameAction = useCallback((action: GameAction): void => {
    const current = gameRef.current;
    if (!current) return;
    const result = reduceGame(current, action);
    gameRef.current = result.state;
    setGame(result.state);
    setSelected(null);
    setHintPositions([]);

    rendererRef.current?.setState(result.state.board, null, []);
    rendererRef.current?.playEvents(result.events);
    soundRef.current?.playEvents(result.events);

    const wonEvent = result.events.find((e) => e.type === 'LevelWon');
    if (wonEvent && wonEvent.type === 'LevelWon') {
      setWinStars(wonEvent.stars);
      const nextSave = applyLevelWin(
        saveRef.current,
        result.state.level.id,
        wonEvent.stars,
        wonEvent.score,
        result.state.mode,
        Date.now()
      );
      commitSave(nextSave);
      void attemptSilentSync(nextSave);
    }

    const lostEvent = result.events.find((e) => e.type === 'LevelLost');
    if (lostEvent) {
      const nextSave = applyLevelLoss(
        saveRef.current,
        result.state.level.id,
        result.state.mode,
        Date.now()
      );
      commitSave(nextSave);
      void attemptSilentSync(nextSave);
    }
  }, [attemptSilentSync, commitSave]);

  // Mount Canvas renderer and unified pointer input when playing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!game || !canvas) return;

    const renderer = new CanvasBoardRenderer(canvas);
    renderer.setBatterySaver(saveRef.current.settings.batterySaver);
    rendererRef.current = renderer;

    const handleResize = (): void => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      const side = Math.floor(Math.min(rect.width, rect.height, 480));
      renderer.resize(side, side);
    };
    handleResize();
    renderer.setState(game.board, selected, hintPositions);

    const detach = attachBoardInput(canvas, {
      pointToCell: (x, y) => renderer.pointToCell(x, y),
      onSelect: (pos) => {
        if (hammerRef.current) return;
        setSelected(pos);
      },
      onSwap: (from, to) => {
        if (hammerRef.current) return;
        dispatchGameAction({ type: 'SWAP', from, to });
      },
      onTapCell: (pos) => {
        const current = gameRef.current;
        if (!current) return;
        if (hammerRef.current) {
          const updated = spendCoins(saveRef.current, BOOSTER_COSTS.hammer, Date.now());
          if (!updated) {
            setHammerActive(false);
            return;
          }
          commitSave(updated);
          setHammerActive(false);
          dispatchGameAction({ type: 'USE_HAMMER', pos });
          return;
        }
        const cell = current.board.cells[pos.row]?.[pos.col];
        if (cell?.piece?.kind === 'special' && !cell.chained) {
          dispatchGameAction({ type: 'ACTIVATE_SPECIAL', pos });
        }
      },
    });

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      detach();
      renderer.dispose();
      rendererRef.current = null;
    };
    // Re-attach only when entering/exiting a board screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game !== null]);

  useEffect(() => {
    if (game && rendererRef.current) {
      rendererRef.current.setState(game.board, selected, hintPositions);
    }
  }, [game, selected, hintPositions]);

  const handleRestoreItem = (itemId: string): void => {
    const next = restoreItem(saveRef.current, itemId, Date.now());
    if (next !== saveRef.current) {
      soundRef.current?.playCastleRestore();
      commitSave(next);
      void attemptSilentSync(next);
    }
  };

  const handleShowHint = (): void => {
    if (!game) return;
    const move = chooseBotMove(game);
    if (!move) return;
    if (move.type === 'SWAP') {
      setHintPositions([move.from, move.to]);
    } else if (move.type === 'ACTIVATE_SPECIAL') {
      setHintPositions([move.pos]);
    }
  };

  const handleUseShuffle = (): void => {
    if (!game) return;
    const updated = spendCoins(saveRef.current, BOOSTER_COSTS.shuffle, Date.now());
    if (!updated) return;
    commitSave(updated);
    dispatchGameAction({ type: 'USE_SHUFFLE' });
  };

  const handleBuyMoves = (): void => {
    const updated = spendCoins(saveRef.current, BOOSTER_COSTS.addMoves, Date.now());
    if (!updated) return;
    commitSave(updated);
    dispatchGameAction({ type: 'ADD_MOVES', count: 5 });
  };

  const handleLogin = async (username: string, password: string): Promise<string | null> => {
    const res = await loginCloud(username, password);
    if (!res.ok || !res.data?.user) return res.error ?? 'Login failed';
    setCloudUser(res.data.user);
    const sync = await syncWithCloud(saveRef.current);
    if (sync.ok && sync.data?.save) commitSave(sync.data.save);
    return null;
  };

  const handleRegister = async (username: string, password: string, inviteCode: string): Promise<string | null> => {
    const res = await registerCloud(username, password, inviteCode || undefined);
    if (!res.ok || !res.data?.user) return res.error ?? 'Registration failed';
    setCloudUser(res.data.user);
    const sync = await syncWithCloud(saveRef.current);
    if (sync.ok && sync.data?.save) commitSave(sync.data.save);
    return null;
  };

  const handleLogout = async (): Promise<void> => {
    await logoutCloud();
    setCloudUser(null);
  };

  const handleSyncNow = async (): Promise<string | null> => {
    const res = await syncWithCloud(saveRef.current);
    if (!res.ok || !res.data?.save) return res.error ?? 'Sync failed';
    commitSave(res.data.save);
    return null;
  };

  return (
    <div className="app-shell">
      {!game && (
        <>
          <header className="topbar">
            <div className="brand">
              <span className="brand-crown">👑</span>
              <span>Royal Crush</span>
            </div>
            <div className="resource-pills">
              <span className="pill">⭐ {save.stars}</span>
              <span className="pill">🪙 {save.coins}</span>
              <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)}>
                ⚙
              </button>
            </div>
          </header>

          <main className="content">
            {tab === 'castle' && (
              <CastleView
                save={save}
                onRestore={handleRestoreItem}
                onPlayLevel={(id) => startLevel(id, 'campaign')}
              />
            )}

            {tab === 'levels' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="muted">
                  {ALL_LEVELS.length} handcrafted levels across {CASTLE_ROOMS.length} royal rooms (sawtooth difficulty curve + Mercy RNG).
                </div>
                {CASTLE_ROOMS.map((room) => {
                  const roomLevels = ALL_LEVELS.filter((lvl) => lvl.area === room.id);
                  const roomStars = roomLevels.reduce(
                    (sum, lvl) => sum + (save.levelBest[String(lvl.id)]?.stars ?? 0),
                    0
                  );
                  return (
                    <div key={room.id} className="room-section-card" style={{ borderTopColor: room.accent }}>
                      <div className="row-between" style={{ marginBottom: 8 }}>
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.94rem' }}>
                            {room.id}. {room.name}
                          </div>
                          <div className="muted" style={{ fontSize: '0.76rem' }}>{room.subtitle}</div>
                        </div>
                        <span className="pill">⭐ {roomStars}/{roomLevels.length * 3}</span>
                      </div>
                      <div className="levels-grid">
                        {roomLevels.map((lvl) => {
                          const locked = lvl.id > save.unlockedLevel;
                          const best = save.levelBest[String(lvl.id)];
                          return (
                            <button
                              key={lvl.id}
                              type="button"
                              className={`level-tile ${locked ? 'locked' : ''}`}
                              disabled={locked}
                              onClick={() => startLevel(lvl.id, 'campaign')}
                            >
                              <span className="level-num">{locked ? '🔒' : lvl.id}</span>
                              <span className={`tier-badge tier-${lvl.difficulty}`}>{lvl.difficulty}</span>
                              <span style={{ fontSize: '0.78rem', color: '#ffe57f' }}>
                                {best ? '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars) : '☆☆☆'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'endless' && (
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h2 style={{ margin: 0, color: '#ffe57f' }}>Endless Royal Mode</h2>
                <div className="muted">
                  Deterministic procedural levels (Level {CAMPAIGN_LEVEL_COUNT + 1}+) using the same sawtooth math & Mercy RNG—never runs out offline!
                </div>
                <div className="pill" style={{ alignSelf: 'flex-start' }}>
                  Current Endless Level: #{save.endlessLevel}
                </div>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => startLevel(save.endlessLevel, 'endless')}
                >
                  ▶ Play Endless #{save.endlessLevel}
                </button>
              </div>
            )}

            {tab === 'zen' && (
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h2 style={{ margin: 0, color: '#86f2b9' }}>Relaxed / Zen Mode</h2>
                <div className="muted">
                  Unlimited moves, zero stress, and cozy cascades—perfect for unwinding on your flight.
                </div>
                <button
                  type="button"
                  className="primary-btn"
                  onClick={() => startLevel(save.unlockedLevel, 'zen')}
                >
                  ▶ Relax on Level {save.unlockedLevel}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => startLevel(save.endlessLevel, 'zen')}
                >
                  Play Random Zen Board (#{save.endlessLevel})
                </button>
              </div>
            )}
          </main>

          <nav className="bottom-nav">
            <button type="button" className={`nav-btn ${tab === 'castle' ? 'active' : ''}`} onClick={() => setTab('castle')}>
              <span>🏰</span>
              <span>Castle</span>
            </button>
            <button type="button" className={`nav-btn ${tab === 'levels' ? 'active' : ''}`} onClick={() => setTab('levels')}>
              <span>🗺</span>
              <span>Levels</span>
            </button>
            <button type="button" className={`nav-btn ${tab === 'endless' ? 'active' : ''}`} onClick={() => setTab('endless')}>
              <span>∞</span>
              <span>Endless</span>
            </button>
            <button type="button" className={`nav-btn ${tab === 'zen' ? 'active' : ''}`} onClick={() => setTab('zen')}>
              <span>🌿</span>
              <span>Zen</span>
            </button>
          </nav>
        </>
      )}

      {game && (
        <main className="game-screen">
          <HudBar
            game={game}
            onExit={() => {
              setHammerActive(false);
              setGame(null);
            }}
            onOpenSettings={() => setSettingsOpen(true)}
          />

          <div className="board-wrap">
            <canvas ref={canvasRef} className="board-canvas" />
          </div>

          <div className="booster-bar">
            <button
              type="button"
              className={`booster-btn ${hammerActive ? 'active' : ''}`}
              disabled={save.coins < BOOSTER_COSTS.hammer && !hammerActive}
              onClick={() => setHammerActive((v) => !v)}
            >
              <span>🔨 {hammerActive ? 'Tap Tile' : 'Hammer'}</span>
              <span className="muted">🪙 {BOOSTER_COSTS.hammer}</span>
            </button>
            <button
              type="button"
              className="booster-btn"
              disabled={save.coins < BOOSTER_COSTS.shuffle}
              onClick={handleUseShuffle}
            >
              <span>🔀 Shuffle</span>
              <span className="muted">🪙 {BOOSTER_COSTS.shuffle}</span>
            </button>
            <button type="button" className="booster-btn" onClick={handleShowHint}>
              <span>💡 Hint</span>
              <span className="muted">Free</span>
            </button>
          </div>
        </main>
      )}

      {game && game.status === 'won' && (
        <WinModal
          levelTitle={game.level.title}
          stars={winStars}
          score={game.score}
          isEndless={game.mode === 'endless'}
          onNext={() => {
            if (game.mode === 'endless') {
              startLevel(game.level.id + 1, 'endless');
            } else {
              const nextId = Math.min(CAMPAIGN_LEVEL_COUNT, game.level.id + 1);
              startLevel(nextId, game.mode);
            }
          }}
          onHome={() => {
            setGame(null);
            setTab('castle');
          }}
        />
      )}

      {game && game.status === 'lost' && (
        <LossModal
          remainingGoals={countRemainingGoals(game.goals)}
          coins={save.coins}
          onBuyMoves={handleBuyMoves}
          onRetry={() => startLevel(game.level.id, game.mode)}
          onHome={() => {
            setGame(null);
            setTab('castle');
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          save={save}
          cloudUser={cloudUser}
          onClose={() => setSettingsOpen(false)}
          onToggleSound={() => commitSave(updateSettings(save, { sound: !save.settings.sound }, Date.now()))}
          onToggleBattery={() => commitSave(updateSettings(save, { batterySaver: !save.settings.batterySaver }, Date.now()))}
          onImportSave={(imported) => commitSave(mergeSaves(save, imported))}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onLogout={handleLogout}
          onSyncNow={handleSyncNow}
        />
      )}
    </div>
  );
};
