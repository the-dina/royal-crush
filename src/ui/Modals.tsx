import React, { useState } from 'react';
import { BOOSTER_COSTS, type SaveData } from '../engine/types';
import type { CloudUser } from '../storage/cloudSync';
import { exportSaveJson, importSaveJson } from '../storage/persistence';

interface WinModalProps {
  readonly levelTitle: string;
  readonly stars: 1 | 2 | 3;
  readonly score: number;
  readonly isEndless: boolean;
  readonly onNext: () => void;
  readonly onHome: () => void;
}

export const WinModal: React.FC<WinModalProps> = ({
  levelTitle,
  stars,
  score,
  isEndless,
  onNext,
  onHome,
}) => (
  <div className="modal-overlay">
    <div className="modal-card">
      <h2 className="modal-title">Royal Victory!</h2>
      <div className="muted" style={{ textAlign: 'center' }}>{levelTitle}</div>
      <div style={{ textAlign: 'center', fontSize: '2rem', letterSpacing: '0.15em' }}>
        {'★'.repeat(stars)}
        <span style={{ opacity: 0.25 }}>{'★'.repeat(3 - stars)}</span>
      </div>
      <div style={{ textAlign: 'center', fontWeight: 800, fontSize: '1.1rem' }}>
        Score: {score}
      </div>
      <button type="button" className="primary-btn" onClick={onNext}>
        {isEndless ? 'Next Endless Level →' : 'Next Level →'}
      </button>
      <button type="button" className="secondary-btn" onClick={onHome}>
        Back to Castle
      </button>
    </div>
  </div>
);

interface LossModalProps {
  readonly remainingGoals: number;
  readonly coins: number;
  readonly onBuyMoves: () => void;
  readonly onRetry: () => void;
  readonly onHome: () => void;
}

export const LossModal: React.FC<LossModalProps> = ({
  remainingGoals,
  coins,
  onBuyMoves,
  onRetry,
  onHome,
}) => {
  const canAfford = coins >= BOOSTER_COSTS.addMoves;
  return (
    <div className="modal-overlay">
      <div className="modal-card">
        <h2 className="modal-title">Out of Moves</h2>
        <div className="muted" style={{ textAlign: 'center' }}>
          So close! Only <strong>{remainingGoals}</strong> objective{remainingGoals === 1 ? '' : 's'} left.
        </div>
        <button type="button" className="primary-btn" disabled={!canAfford} onClick={onBuyMoves}>
          +5 Moves (🪙 {BOOSTER_COSTS.addMoves})
        </button>
        <button type="button" className="secondary-btn" onClick={onRetry}>
          Retry Level (Mercy RNG active after 2 tries)
        </button>
        <button type="button" className="secondary-btn" onClick={onHome}>
          Back to Castle
        </button>
      </div>
    </div>
  );
};

interface SettingsModalProps {
  readonly save: SaveData;
  readonly cloudUser: CloudUser | null;
  readonly onClose: () => void;
  readonly onToggleSound: () => void;
  readonly onToggleBattery: () => void;
  readonly onImportSave: (save: SaveData) => void;
  readonly onLogin: (username: string, password: string) => Promise<string | null>;
  readonly onRegister: (username: string, password: string, inviteCode: string) => Promise<string | null>;
  readonly onLogout: () => Promise<void>;
  readonly onSyncNow: () => Promise<string | null>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  save,
  cloudUser,
  onClose,
  onToggleSound,
  onToggleBattery,
  onImportSave,
  onLogin,
  onRegister,
  onLogout,
  onSyncNow,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [backupText, setBackupText] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleAuth = async (): Promise<void> => {
    if (!username.trim() || password.length < 4) {
      setStatusMsg('Enter a username and a passphrase (4+ chars).');
      return;
    }
    setBusy(true);
    const err =
      authMode === 'login'
        ? await onLogin(username.trim(), password)
        : await onRegister(username.trim(), password, inviteCode.trim());
    setBusy(false);
    setStatusMsg(err ?? (authMode === 'login' ? 'Signed in & synced!' : 'Account created & synced!'));
  };

  const handleExport = (): void => {
    const json = exportSaveJson(save);
    setBackupText(json);
    void navigator.clipboard?.writeText(json).catch(() => undefined);
    setStatusMsg('Save JSON copied below (and to clipboard if allowed).');
  };

  const handleImport = (): void => {
    const parsed = importSaveJson(backupText);
    if (!parsed) {
      setStatusMsg('Invalid save JSON.');
      return;
    }
    onImportSave(parsed);
    setStatusMsg('Save imported!');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 className="modal-title" style={{ margin: 0, textAlign: 'left' }}>Settings & Sync</h2>
          <button type="button" className="icon-btn" onClick={onClose}>✕</button>
        </div>

        <div className="row-between">
          <span>🔊 Sound Effects</span>
          <button type="button" className={`icon-btn ${save.settings.sound ? 'active' : ''}`} onClick={onToggleSound}>
            {save.settings.sound ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="row-between">
          <span>🔋 Battery Saver (Reduced Motion)</span>
          <button type="button" className={`icon-btn ${save.settings.batterySaver ? 'active' : ''}`} onClick={onToggleBattery}>
            {save.settings.batterySaver ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="card" style={{ padding: 10 }}>
          <div style={{ fontWeight: 800, marginBottom: 6 }}>Power-Up Guide</div>
          <div className="legend-grid muted">
            <div>• <strong>4-in-line</strong> → Royal Rocket (row/col)</div>
            <div>• <strong>2×2 square</strong> → Crown Propeller (targets goal)</div>
            <div>• <strong>L or T shape</strong> → Royal Bomb (3×3 blast)</div>
            <div>• <strong>5-in-line</strong> → Disco Crown (clears color)</div>
            <div>• <strong>Swap 2 specials</strong> → Mega combo!</div>
          </div>
        </div>

        <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 800 }}>Cloud Sync (Cloudflare D1)</div>
          {cloudUser ? (
            <>
              <div className="muted">Signed in as <strong>{cloudUser.username}</strong></div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="secondary-btn"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const err = await onSyncNow();
                    setBusy(false);
                    setStatusMsg(err ?? 'Progress synced!');
                  }}
                >
                  Sync Now
                </button>
                <button type="button" className="secondary-btn" onClick={() => void onLogout()}>
                  Sign Out
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`icon-btn ${authMode === 'login' ? 'active' : ''}`}
                  onClick={() => setAuthMode('login')}
                >
                  Login
                </button>
                <button
                  type="button"
                  className={`icon-btn ${authMode === 'register' ? 'active' : ''}`}
                  onClick={() => setAuthMode('register')}
                >
                  Register
                </button>
              </div>
              <input
                className="field"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
              />
              <input
                className="field"
                type="password"
                placeholder="Passphrase"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
              />
              {authMode === 'register' && (
                <input
                  className="field"
                  placeholder="Invite code (optional)"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                />
              )}
              <button type="button" className="secondary-btn" disabled={busy} onClick={() => void handleAuth()}>
                {busy ? 'Working…' : authMode === 'login' ? 'Sign In & Sync' : 'Create Account'}
              </button>
            </>
          )}
        </div>

        <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontWeight: 800 }}>Offline Save Backup</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="secondary-btn" style={{ flex: 1 }} onClick={handleExport}>
              Export JSON
            </button>
            <button type="button" className="secondary-btn" style={{ flex: 1 }} onClick={handleImport}>
              Import JSON
            </button>
          </div>
          <textarea
            className="field"
            rows={3}
            placeholder="Paste backup JSON here to restore..."
            value={backupText}
            onChange={(e) => setBackupText(e.target.value)}
          />
        </div>

        {statusMsg && <div className="status-msg">{statusMsg}</div>}
      </div>
    </div>
  );
};
