import React from 'react';
import type { GameState, GoalProgress } from '../engine/types';

interface HudBarProps {
  readonly game: GameState;
  readonly onExit: () => void;
  readonly onOpenSettings: () => void;
}

const GoalSvgIcon: React.FC<{ readonly goal: GoalProgress }> = ({ goal }) => {
  if (goal.spec.type === 'gem') {
    const color = goal.spec.color;
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        {color === 'ruby' && (
          <path d="M12 21 C4 14 4 6 12 10 C20 6 20 14 12 21 Z" fill="#f42c5c" stroke="#ffd0de" strokeWidth="1.6" />
        )}
        {color === 'sapphire' && (
          <path d="M12 3 L20 7 L19 15 L12 21 L5 15 L4 7 Z" fill="#1f7aff" stroke="#d4ebff" strokeWidth="1.6" />
        )}
        {color === 'emerald' && (
          <path d="M12 2 L20 12 L12 22 L4 12 Z" fill="#13b868" stroke="#ccfde3" strokeWidth="1.6" />
        )}
        {color === 'topaz' && (
          <path d="M5 18 L4 9 L9 12 L12 4 L15 12 L20 9 L19 18 Z" fill="#f5b000" stroke="#fff6c2" strokeWidth="1.5" />
        )}
        {color === 'amethyst' && (
          <circle cx="12" cy="12" r="8.5" fill="#9747ff" stroke="#f0e0ff" strokeWidth="1.6" />
        )}
      </svg>
    );
  }
  if (goal.spec.type === 'crown') {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 17 L3 8 L9 12 L12 5 L15 12 L21 8 L20 17 Z" fill="#f5b700" stroke="#fff6c2" strokeWidth="1.4" />
        <rect x="4" y="17" width="16" height="3" rx="1" fill="#f5b700" stroke="#fff6c2" strokeWidth="1" />
      </svg>
    );
  }
  switch (goal.spec.blockerType) {
    case 'crate':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="4" fill="#a6642a" stroke="#ffe57f" strokeWidth="1.6" />
          <line x1="6" y1="18" x2="18" y2="6" stroke="#f3d2a4" strokeWidth="2" />
        </svg>
      );
    case 'frost':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="4" fill="#7dd3fc" stroke="#f0f9ff" strokeWidth="1.6" />
          <line x1="12" y1="6" x2="12" y2="18" stroke="#ffffff" strokeWidth="1.8" />
          <line x1="6" y1="12" x2="18" y2="12" stroke="#ffffff" strokeWidth="1.8" />
        </svg>
      );
    case 'chain':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <line x1="5" y1="5" x2="19" y2="19" stroke="#f5b700" strokeWidth="3" strokeLinecap="round" />
          <line x1="19" y1="5" x2="5" y2="19" stroke="#f5b700" strokeWidth="3" strokeLinecap="round" />
          <rect x="9" y="9" width="6" height="6" rx="1.5" fill="#ffe57f" />
        </svg>
      );
    case 'shield':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 L20 7 L19 15 L12 21 L5 15 L4 7 Z" fill="#64749c" stroke="#ffe57f" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="2.5" fill="#ffe57f" />
        </svg>
      );
  }
};

export const HudBar: React.FC<HudBarProps> = ({ game, onExit, onOpenSettings }) => {
  const modeLabel =
    game.mode === 'zen' ? 'ZEN' : game.mode === 'endless' ? 'ENDLESS' : `LV ${game.level.id}`;

  return (
    <div className="hud">
      <div className="hud-top">
        <button type="button" className="icon-btn" onClick={onExit}>
          ← Back
        </button>
        <div className="hud-title" style={{ textAlign: 'center' }}>
          <span className="hud-level-name">{game.level.title}</span>
          <span style={{ display: 'flex', gap: 6, justifyContent: 'center', alignItems: 'center' }}>
            <span className={`tier-badge tier-${game.level.difficulty}`}>{game.level.difficulty}</span>
            <span className="muted" style={{ fontSize: '0.74rem' }}>
              {modeLabel} · {game.score} pts
            </span>
          </span>
        </div>
        <button type="button" className="icon-btn" onClick={onOpenSettings}>
          ⚙
        </button>
      </div>

      <div className="hud-main">
        <div className="moves-box">
          <div className="moves-num">{game.mode === 'zen' ? '∞' : game.movesLeft}</div>
          <div className="moves-label">Moves</div>
        </div>
        <div className="goals-row">
          {game.goals.map((goal, idx) => {
            const rem = Math.max(0, goal.target - goal.current);
            const done = rem === 0;
            return (
              <div key={idx} className={`goal-chip ${done ? 'done' : ''}`}>
                <GoalSvgIcon goal={goal} />
                <span>{done ? '✓' : rem}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
