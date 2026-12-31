import React, { useState } from 'react';
import { ALL_CASTLE_ITEMS, canRestoreItem, CASTLE_ROOMS } from '../engine/castle';
import type { SaveData } from '../engine/types';

interface CastleViewProps {
  readonly save: SaveData;
  readonly onRestore: (itemId: string) => void;
  readonly onPlayLevel: (levelId: number) => void;
}

const renderRoomArtwork = (
  roomId: number,
  restored: ReadonlySet<string>,
  accent: string
): React.ReactNode => {
  const has = (id: string): boolean => restored.has(id);
  return (
    <svg viewBox="0 0 400 200" width="100%" style={{ display: 'block' }} aria-label="Castle Room">
      <defs>
        <linearGradient id={`sky-${roomId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1c113d" />
          <stop offset="60%" stopColor="#311d5c" />
          <stop offset="100%" stopColor="#1a1034" />
        </linearGradient>
        <linearGradient id={`floor-${roomId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2f2054" />
          <stop offset="100%" stopColor="#160d2b" />
        </linearGradient>
        <radialGradient id={`glow-${roomId}`} cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.34" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="goldFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff3b0" />
          <stop offset="50%" stopColor="#f5b700" />
          <stop offset="100%" stopColor="#a86800" />
        </linearGradient>
      </defs>

      {/* Backdrop & warm glow */}
      <rect width="400" height="200" fill={`url(#sky-${roomId})`} />
      <rect width="400" height="160" fill={`url(#glow-${roomId})`} />

      {/* Diagonal stained-glass light shafts */}
      <polygon points="62,40 112,40 155,200 32,200" fill={accent} fillOpacity="0.06" />
      <polygon points="288,40 338,40 370,200 245,200" fill={accent} fillOpacity="0.06" />

      {/* Marble checkered floor */}
      <rect x="0" y="138" width="400" height="62" fill={`url(#floor-${roomId})`} />
      <g fill="#ffffff" fillOpacity="0.04">
        <polygon points="0,138 60,138 30,200 0,200" />
        <polygon points="120,138 180,138 170,200 95,200" />
        <polygon points="240,138 300,138 315,200 235,200" />
        <polygon points="355,138 400,138 400,200 385,200" />
      </g>
      <line x1="0" y1="138" x2="400" y2="138" stroke={accent} strokeOpacity="0.55" strokeWidth="2.5" />

      {/* Grand Arched Windows */}
      <path d="M54 126 V64 A28 28 0 0 1 110 64 V126 Z" fill="#0f0823" stroke={accent} strokeOpacity="0.45" strokeWidth="2.5" />
      <path d="M290 126 V64 A28 28 0 0 1 346 64 V126 Z" fill="#0f0823" stroke={accent} strokeOpacity="0.45" strokeWidth="2.5" />
      <line x1="82" y1="36" x2="82" y2="126" stroke={accent} strokeOpacity="0.22" strokeWidth="1.5" />
      <line x1="318" y1="36" x2="318" y2="126" stroke={accent} strokeOpacity="0.22" strokeWidth="1.5" />
      <circle cx="70" cy="60" r="2.2" fill="#fff6bf" />
      <circle cx="96" cy="76" r="1.4" fill="#d9edff" />
      <circle cx="305" cy="58" r="1.8" fill="#fff6bf" />
      <circle cx="332" cy="72" r="2.3" fill="#ffe57f" />

      {roomId === 1 && (
        <>
          <polygon
            points="146,200 254,200 224,138 176,138"
            fill={has('throne_carpet') ? '#d62858' : '#362c4a'}
            stroke={has('throne_carpet') ? '#ffe57f' : '#53496b'}
            strokeWidth="3"
          />
          {has('throne_carpet') && (
            <polygon points="168,200 232,200 212,138 188,138" fill="#ff4d7d" fillOpacity="0.35" />
          )}
          <rect x="172" y="72" width="56" height="68" rx="10" fill={has('throne_seat') ? 'url(#goldFill)' : '#463d59'} stroke="#fff3bf" strokeOpacity={has('throne_seat') ? 0.9 : 0.18} strokeWidth="2.5" />
          <rect x="182" y="84" width="36" height="36" rx="6" fill={has('throne_seat') ? '#a80e3a' : '#312942'} />
          <polygon points="184,72 191,54 200,66 209,54 216,72" fill={has('throne_seat') ? 'url(#goldFill)' : '#463d59'} />
          <polygon points="128,16 154,16 154,96 141,80 128,96" fill={has('throne_banners') ? '#e0315a' : '#382f4d'} stroke={has('throne_banners') ? '#ffe57f' : 'none'} strokeWidth="1.5" />
          <polygon points="246,16 272,16 272,96 259,80 246,96" fill={has('throne_banners') ? '#2563eb' : '#382f4d'} stroke={has('throne_banners') ? '#ffe57f' : 'none'} strokeWidth="1.5" />
          <line x1="200" y1="0" x2="200" y2="26" stroke="#f5b700" strokeWidth="2.5" />
          <circle cx="200" cy="36" r="28" fill={has('throne_chandelier') ? '#ffe57f' : 'transparent'} fillOpacity="0.18" />
          <path d="M174 36 Q200 50 226 36" fill="none" stroke={has('throne_chandelier') ? 'url(#goldFill)' : '#4d4461'} strokeWidth="4" />
          <circle cx="178" cy="32" r="4" fill={has('throne_chandelier') ? '#fff8c4' : '#574d6b'} />
          <circle cx="200" cy="36" r="5.5" fill={has('throne_chandelier') ? '#fff8c4' : '#574d6b'} />
          <circle cx="222" cy="32" r="4" fill={has('throne_chandelier') ? '#fff8c4' : '#574d6b'} />
        </>
      )}

      {roomId === 2 && (
        <>
          <rect x="20" y="114" width="76" height="30" rx="15" fill={has('garden_hedges') ? '#13b868' : '#353945'} stroke={has('garden_hedges') ? '#86f2b9' : 'none'} strokeWidth="1.5" />
          <rect x="304" y="114" width="76" height="30" rx="15" fill={has('garden_hedges') ? '#13b868' : '#353945'} stroke={has('garden_hedges') ? '#86f2b9' : 'none'} strokeWidth="1.5" />
          <path d="M142 74 Q200 22 258 74" fill="none" stroke={has('garden_gazebo') ? 'url(#goldFill)' : '#48405c'} strokeWidth="8" strokeLinecap="round" />
          <rect x="150" y="72" width="6" height="68" fill={has('garden_gazebo') ? '#f1f5f9' : '#3f3852'} />
          <rect x="244" y="72" width="6" height="68" fill={has('garden_gazebo') ? '#f1f5f9' : '#3f3852'} />
          <ellipse cx="200" cy="152" rx="58" ry="18" fill={has('garden_fountain') ? '#38bdf8' : '#403a54'} stroke={has('garden_fountain') ? '#e0f2fe' : '#554d6b'} strokeWidth="3" />
          <rect x="193" y="108" width="14" height="44" fill={has('garden_fountain') ? '#e2e8f0' : '#4a425e'} />
          <ellipse cx="200" cy="108" rx="22" ry="7" fill={has('garden_fountain') ? '#7dd3fc' : '#423b54'} />
          <circle cx="116" cy="148" r="12" fill={has('garden_roses') ? '#f43f5e' : '#3d374d'} />
          <circle cx="132" cy="154" r="9" fill={has('garden_roses') ? '#fb7185' : '#3d374d'} />
          <circle cx="284" cy="148" r="12" fill={has('garden_roses') ? '#f43f5e' : '#3d374d'} />
          <circle cx="268" cy="154" r="9" fill={has('garden_roses') ? '#fb7185' : '#3d374d'} />
        </>
      )}

      {roomId === 3 && (
        <>
          <circle cx="200" cy="94" r="46" fill={has('vault_door') ? 'url(#goldFill)' : '#443c57'} stroke="#fff3bf" strokeOpacity={has('vault_door') ? 0.9 : 0.22} strokeWidth="5" />
          <circle cx="200" cy="94" r="30" fill="#18102e" />
          <polygon points="180,104 176,78 190,90 200,72 210,90 224,78 220,104" fill={has('vault_crown') ? 'url(#goldFill)' : '#4f4666'} />
          <rect x="114" y="114" width="28" height="36" rx="5" fill={has('vault_pedestals') ? '#1e40af' : '#3d354f'} stroke={has('vault_pedestals') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <rect x="258" y="114" width="28" height="36" rx="5" fill={has('vault_pedestals') ? '#065f46' : '#3d354f'} stroke={has('vault_pedestals') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <line x1="128" y1="112" x2="128" y2="70" stroke={has('vault_scepter') ? 'url(#goldFill)' : '#4a425e'} strokeWidth="5" strokeLinecap="round" />
          <circle cx="128" cy="64" r="10" fill={has('vault_scepter') ? '#38bdf8' : '#4a425e'} stroke={has('vault_scepter') ? '#fff' : 'none'} strokeWidth="1.5" />
          <circle cx="272" cy="100" r="10" fill={has('vault_pedestals') ? '#34d399' : '#463e59'} />
        </>
      )}

      {roomId === 4 && (
        <>
          <rect x="120" y="52" width="46" height="90" rx="4" fill={has('library_shelves') ? '#854d0e' : '#352d47'} stroke={has('library_shelves') ? '#fbbf24' : 'none'} strokeWidth="2" />
          <rect x="234" y="52" width="46" height="90" rx="4" fill={has('library_shelves') ? '#854d0e' : '#352d47'} stroke={has('library_shelves') ? '#fbbf24' : 'none'} strokeWidth="2" />
          {has('library_shelves') && (
            <g fill="#f59e0b" fillOpacity="0.65">
              <rect x="126" y="64" width="34" height="10" rx="2" fill="#e11d48" />
              <rect x="126" y="88" width="34" height="10" rx="2" fill="#2563eb" />
              <rect x="240" y="64" width="34" height="10" rx="2" fill="#10b981" />
              <rect x="240" y="88" width="34" height="10" rx="2" fill="#a855f7" />
            </g>
          )}
          <circle cx="200" cy="62" r="28" fill={has('library_window') ? '#8b5cf6' : '#261d3b'} stroke={has('library_window') ? 'url(#goldFill)' : '#4c4361'} strokeWidth="3.5" />
          <circle cx="200" cy="62" r="14" fill={has('library_window') ? '#f472b6' : '#342a4a'} />
          <rect x="166" y="122" width="68" height="28" rx="5" fill={has('library_desk') ? '#b45309' : '#3f3652'} stroke={has('library_desk') ? '#fde68a' : 'none'} strokeWidth="2" />
          <circle cx="300" cy="128" r="18" fill={has('library_globe') ? 'url(#goldFill)' : '#453c59'} />
        </>
      )}

      {roomId === 5 && (
        <>
          <path d="M98 138 A102 92 0 0 1 302 138" fill={has('obs_dome') ? '#281a5c' : '#1d1433'} stroke={has('obs_dome') ? 'url(#goldFill)' : '#48405c'} strokeWidth="5" />
          <line x1="168" y1="138" x2="252" y2="62" stroke={has('obs_telescope') ? '#e2e8f0' : '#4a425e'} strokeWidth="14" strokeLinecap="round" />
          <circle cx="136" cy="88" r="16" fill={has('obs_orrery') ? '#fb7185' : '#403854'} />
          <circle cx="136" cy="88" r="26" fill="none" stroke={has('obs_orrery') ? '#fde047' : '#48405c'} strokeWidth="2" />
          <circle cx="200" cy="30" r="14" fill={has('obs_beacon') ? '#fff5ad' : '#463e59'} />
          <circle cx="200" cy="30" r="28" fill={has('obs_beacon') ? '#ffe57f' : 'transparent'} fillOpacity="0.24" />
        </>
      )}

      {roomId === 6 && (
        <>
          <rect x="118" y="18" width="32" height="90" rx="4" fill={has('banquet_tapestries') ? '#ea580c' : '#3a304d'} stroke={has('banquet_tapestries') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <rect x="250" y="18" width="32" height="90" rx="4" fill={has('banquet_tapestries') ? '#be123c' : '#3a304d'} stroke={has('banquet_tapestries') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <rect x="96" y="128" width="208" height="24" rx="6" fill={has('banquet_table') ? '#b45309' : '#3e3552'} stroke={has('banquet_table') ? '#ffe57f' : '#524869'} strokeWidth="2.5" />
          <rect x="108" y="148" width="14" height="36" fill={has('banquet_table') ? '#78350f' : '#312942'} />
          <rect x="278" y="148" width="14" height="36" fill={has('banquet_table') ? '#78350f' : '#312942'} />
          <rect x="148" y="102" width="6" height="26" fill={has('banquet_candelabras') ? 'url(#goldFill)' : '#4c4361'} />
          <rect x="246" y="102" width="6" height="26" fill={has('banquet_candelabras') ? 'url(#goldFill)' : '#4c4361'} />
          <circle cx="151" cy="96" r="7" fill={has('banquet_candelabras') ? '#fff3a1' : '#53496b'} />
          <circle cx="249" cy="96" r="7" fill={has('banquet_candelabras') ? '#fff3a1' : '#53496b'} />
          <ellipse cx="200" cy="122" rx="34" ry="12" fill={has('banquet_feast') ? 'url(#goldFill)' : '#4a425e'} />
          <circle cx="200" cy="116" r="10" fill={has('banquet_feast') ? '#fb7185' : '#3f3652'} />
        </>
      )}

      {roomId === 7 && (
        <>
          <rect x="112" y="54" width="48" height="84" rx="4" fill={has('alch_shelves') ? '#115e59' : '#332d45'} stroke={has('alch_shelves') ? '#5eead4' : 'none'} strokeWidth="2" />
          <rect x="240" y="54" width="48" height="84" rx="4" fill={has('alch_shelves') ? '#115e59' : '#332d45'} stroke={has('alch_shelves') ? '#5eead4' : 'none'} strokeWidth="2" />
          <circle cx="200" cy="128" r="32" fill={has('alch_cauldron') ? '#1e293b' : '#3a324a'} stroke={has('alch_cauldron') ? '#2dd4bf' : '#504766'} strokeWidth="3" />
          <ellipse cx="200" cy="106" rx="26" ry="8" fill={has('alch_cauldron') ? '#2dd4bf' : '#463e59'} />
          <circle cx="200" cy="36" r="16" fill={has('alch_lantern') ? '#5eead4' : '#463e59'} />
          <circle cx="200" cy="36" r="30" fill={has('alch_lantern') ? '#2dd4bf' : 'transparent'} fillOpacity="0.2" />
          <rect x="182" y="154" width="36" height="22" rx="4" fill={has('alch_grimoire') ? 'url(#goldFill)' : '#443c57'} />
        </>
      )}

      {roomId === 8 && (
        <>
          <rect x="0" y="138" width="400" height="62" fill={has('harbor_pier') ? '#0284c7' : '#1b233b'} />
          <rect x="64" y="122" width="272" height="22" rx="4" fill={has('harbor_pier') ? '#e2e8f0' : '#463e59'} />
          <polygon points="150,126 250,126 232,148 168,148" fill={has('harbor_galleon') ? 'url(#goldFill)' : '#443c57'} />
          <polygon points="200,56 200,120 246,110" fill={has('harbor_galleon') ? '#fff8e1' : '#4a425e'} />
          <rect x="296" y="48" width="24" height="76" rx="4" fill={has('harbor_lighthouse') ? '#f8fafc' : '#3d354f'} />
          <circle cx="308" cy="44" r="12" fill={has('harbor_lighthouse') ? '#fde047' : '#4c4361'} />
          <circle cx="104" cy="96" r="10" fill={has('harbor_lanterns') ? '#fef08a' : '#463e59'} />
          <circle cx="104" cy="96" r="20" fill={has('harbor_lanterns') ? '#fde047' : 'transparent'} fillOpacity="0.22" />
        </>
      )}

      {roomId === 9 && (
        <>
          <circle cx="146" cy="98" r="28" fill="none" stroke={has('clock_gears') ? 'url(#goldFill)' : '#443c57'} strokeWidth="10" strokeDasharray="10 6" />
          <circle cx="254" cy="98" r="28" fill="none" stroke={has('clock_gears') ? 'url(#goldFill)' : '#443c57'} strokeWidth="10" strokeDasharray="10 6" />
          <line x1="200" y1="88" x2="200" y2="152" stroke={has('clock_pendulum') ? 'url(#goldFill)' : '#4c4361'} strokeWidth="5" />
          <circle cx="200" cy="156" r="14" fill={has('clock_pendulum') ? 'url(#goldFill)' : '#4c4361'} />
          <circle cx="200" cy="68" r="34" fill={has('clock_face') ? '#fff8e1' : '#2c2340'} stroke={has('clock_face') ? 'url(#goldFill)' : '#4d4461'} strokeWidth="5" />
          <line x1="200" y1="68" x2="200" y2="46" stroke="#1e1b4b" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="200" y1="68" x2="218" y2="74" stroke="#1e1b4b" strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="168,26 184,26 180,10 172,10" fill={has('clock_bells') ? 'url(#goldFill)' : '#463e59'} />
          <polygon points="216,26 232,26 228,10 220,10" fill={has('clock_bells') ? 'url(#goldFill)' : '#463e59'} />
        </>
      )}

      {roomId === 10 && (
        <>
          <ellipse cx="110" cy="136" rx="68" ry="20" fill={has('sky_terraces') ? '#f5d0fe' : '#332947'} fillOpacity="0.65" />
          <ellipse cx="290" cy="136" rx="68" ry="20" fill={has('sky_terraces') ? '#f5d0fe' : '#332947'} fillOpacity="0.65" />
          <polygon points="110,128 134,54 158,128" fill={has('sky_spires') ? '#38bdf8' : '#3d3452'} stroke={has('sky_spires') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <polygon points="242,128 266,54 290,128" fill={has('sky_spires') ? '#a855f7' : '#3d3452'} stroke={has('sky_spires') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <path d="M110 128 Q200 84 290 128" fill="none" stroke={has('sky_bridge') ? 'url(#goldFill)' : '#4a425e'} strokeWidth="10" strokeLinecap="round" />
          <polygon points="172,118 200,18 228,118" fill={has('sky_beacon') ? 'url(#goldFill)' : '#453c59'} />
          <circle cx="200" cy="24" r="14" fill={has('sky_beacon') ? '#fffbe6' : '#574e6b'} />
          <circle cx="200" cy="24" r="32" fill={has('sky_beacon') ? '#f472b6' : 'transparent'} fillOpacity="0.28" />
        </>
      )}

      {roomId === 11 && (
        <>
          <polygon points="108,138 128,44 148,138" fill={has('winter_icicles') ? '#bae6fd' : '#39334d'} stroke={has('winter_icicles') ? '#e0f2fe' : 'none'} strokeWidth="2" />
          <polygon points="252,138 272,44 292,138" fill={has('winter_icicles') ? '#bae6fd' : '#39334d'} stroke={has('winter_icicles') ? '#e0f2fe' : 'none'} strokeWidth="2" />
          <rect x="166" y="76" width="68" height="62" rx="10" fill={has('winter_hearth') ? '#1e40af' : '#332d45'} stroke={has('winter_hearth') ? '#93c5fd' : '#4a425e'} strokeWidth="3" />
          <circle cx="200" cy="108" r="18" fill={has('winter_hearth') ? '#60a5fa' : '#403854'} />
          <rect x="136" y="54" width="18" height="58" rx="9" fill={has('winter_mirrors') ? '#e0f2fe' : '#463e59'} />
          <rect x="246" y="54" width="18" height="58" rx="9" fill={has('winter_mirrors') ? '#e0f2fe' : '#463e59'} />
          <polygon points="178,138 184,96 200,72 216,96 222,138" fill={has('winter_throne') ? '#7dd3fc' : '#453c59'} stroke={has('winter_throne') ? '#fff' : 'none'} strokeWidth="2" />
        </>
      )}

      {roomId === 12 && (
        <>
          <path d="M100 138 A100 84 0 0 1 300 138" fill="none" stroke={has('sun_arch') ? 'url(#goldFill)' : '#463e59'} strokeWidth="8" />
          <circle cx="200" cy="64" r="28" fill={has('sun_canopy') ? '#fde047' : '#3c3450'} fillOpacity={has('sun_canopy') ? 0.85 : 0.45} />
          <circle cx="200" cy="64" r="46" fill={has('sun_canopy') ? '#facc15' : 'transparent'} fillOpacity="0.18" />
          <ellipse cx="122" cy="126" rx="22" ry="12" fill={has('sun_palms') ? '#22c55e' : '#39334d'} />
          <ellipse cx="278" cy="126" rx="22" ry="12" fill={has('sun_palms') ? '#22c55e' : '#39334d'} />
          <rect x="194" y="106" width="12" height="36" fill={has('sun_dial') ? 'url(#goldFill)' : '#463e59'} />
          <ellipse cx="200" cy="106" rx="26" ry="8" fill={has('sun_dial') ? '#fef08a' : '#4f4763'} />
        </>
      )}

      {roomId === 13 && (
        <>
          <rect x="0" y="138" width="400" height="62" fill={has('treasury_pillars') ? '#0f766e' : '#182436'} />
          <rect x="116" y="48" width="22" height="94" rx="4" fill={has('treasury_pillars') ? '#5eead4' : '#3a334d'} />
          <rect x="262" y="48" width="22" height="94" rx="4" fill={has('treasury_pillars') ? '#5eead4' : '#3a334d'} />
          <rect x="158" y="114" width="84" height="36" rx="6" fill={has('treasury_chests') ? 'url(#goldFill)' : '#443c57'} stroke={has('treasury_chests') ? '#fff3bf' : 'none'} strokeWidth="2" />
          <circle cx="136" cy="130" r="10" fill={has('treasury_pearls') ? '#f0fdfa' : '#48405c'} />
          <circle cx="264" cy="130" r="10" fill={has('treasury_pearls') ? '#f0fdfa' : '#48405c'} />
          <line x1="200" y1="36" x2="200" y2="114" stroke={has('treasury_trident') ? 'url(#goldFill)' : '#4a425e'} strokeWidth="5" />
          <path d="M180 56 L180 38 M220 56 L220 38 M180 56 Q200 70 220 56" fill="none" stroke={has('treasury_trident') ? 'url(#goldFill)' : '#4a425e'} strokeWidth="4" strokeLinecap="round" />
        </>
      )}

      {roomId === 14 && (
        <>
          <polygon points="184,22 216,22 216,104 200,88 184,104" fill={has('armory_banner') ? '#dc2626' : '#3b324f'} stroke={has('armory_banner') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <line x1="126" y1="54" x2="126" y2="138" stroke={has('armory_racks') ? '#cbd5e1' : '#443c57'} strokeWidth="5" />
          <line x1="274" y1="54" x2="274" y2="138" stroke={has('armory_racks') ? '#cbd5e1' : '#443c57'} strokeWidth="5" />
          <path d="M138 92 L162 100 L158 124 L138 134 L118 124 L114 100 Z" fill={has('armory_shields') ? '#2563eb' : '#3f3652'} stroke={has('armory_shields') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <path d="M262 92 L286 100 L282 124 L262 134 L242 124 L238 100 Z" fill={has('armory_shields') ? '#be123c' : '#3f3652'} stroke={has('armory_shields') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <rect x="184" y="100" width="32" height="44" rx="8" fill={has('armory_armor') ? 'url(#goldFill)' : '#48405c'} />
          <circle cx="200" cy="88" r="12" fill={has('armory_armor') ? '#e2e8f0' : '#48405c'} />
        </>
      )}

      {roomId === 15 && (
        <>
          <path d="M96 138 A104 94 0 0 1 304 138" fill="none" stroke={has('aviary_dome') ? '#6ee7b7' : '#3f3752'} strokeWidth="4" strokeDasharray="8 6" />
          <circle cx="132" cy="112" r="24" fill={has('aviary_trees') ? '#10b981' : '#353945'} />
          <circle cx="268" cy="112" r="24" fill={has('aviary_trees') ? '#10b981' : '#353945'} />
          <rect x="166" y="110" width="68" height="6" rx="3" fill={has('aviary_perches') ? '#34d399' : '#463e59'} />
          <polygon points="184,104 200,56 216,104" fill={has('aviary_phoenix') ? 'url(#goldFill)' : '#49415e'} />
          <path d="M168 88 Q200 66 232 88" fill="none" stroke={has('aviary_phoenix') ? '#fb923c' : '#49415e'} strokeWidth="6" strokeLinecap="round" />
        </>
      )}

      {roomId === 16 && (
        <>
          <rect x="110" y="138" width="180" height="42" fill={has('ball_floor') ? '#6b21a8' : '#2a2040'} fillOpacity="0.55" />
          <rect x="164" y="54" width="72" height="84" rx="4" fill={has('ball_organ') ? 'url(#goldFill)' : '#3d3452'} />
          <circle cx="134" cy="94" r="14" fill={has('ball_masks') ? '#e879f9' : '#463e59'} />
          <circle cx="266" cy="94" r="14" fill={has('ball_masks') ? '#e879f9' : '#463e59'} />
          <circle cx="200" cy="30" r="24" fill={has('ball_chandelier') ? '#f0abfc' : 'transparent'} fillOpacity="0.28" />
          <circle cx="200" cy="30" r="12" fill={has('ball_chandelier') ? '#fff8d4' : '#4f4666'} />
        </>
      )}

      {roomId === 17 && (
        <>
          <rect x="148" y="114" width="104" height="28" rx="6" fill={has('forge_crucible') ? '#be123c' : '#3d3452'} />
          <ellipse cx="200" cy="112" rx="40" ry="12" fill={has('forge_crucible') ? '#fb7185' : '#4a425e'} />
          <polygon points="108,138 148,138 138,118 118,118" fill={has('forge_anvil') ? '#cbd5e1' : '#443c57'} />
          <polygon points="256,138 292,138 286,118 262,118" fill={has('forge_bellows') ? 'url(#goldFill)' : '#443c57'} />
          <line x1="200" y1="36" x2="200" y2="108" stroke={has('forge_crownblade') ? '#fff8d4' : '#4a425e'} strokeWidth="7" strokeLinecap="round" />
          <rect x="180" y="96" width="40" height="8" rx="3" fill={has('forge_crownblade') ? 'url(#goldFill)' : '#4a425e'} />
        </>
      )}

      {roomId === 18 && (
        <>
          <rect x="86" y="88" width="46" height="52" rx="8" fill={has('laby_hedges') ? '#4338ca' : '#2d2842'} />
          <rect x="268" y="88" width="46" height="52" rx="8" fill={has('laby_hedges') ? '#4338ca' : '#2d2842'} />
          <circle cx="132" cy="76" r="10" fill={has('laby_lanterns') ? '#c7d2fe' : '#48405c'} />
          <circle cx="268" cy="76" r="10" fill={has('laby_lanterns') ? '#c7d2fe' : '#48405c'} />
          <ellipse cx="200" cy="86" rx="36" ry="48" fill={has('laby_portal') ? '#6366f1' : '#231b38'} stroke={has('laby_portal') ? '#e0e7ff' : '#463e59'} strokeWidth="4" />
          <circle cx="200" cy="126" r="14" fill={has('laby_statue') ? 'url(#goldFill)' : '#48405c'} />
        </>
      )}

      {roomId === 19 && (
        <>
          <ellipse cx="200" cy="78" rx="74" ry="22" fill="none" stroke={has('sanctum_rings') ? '#38bdf8' : '#3d354f'} strokeWidth="3.5" />
          <ellipse cx="200" cy="78" rx="52" ry="38" fill="none" stroke={has('sanctum_rings') ? 'url(#goldFill)' : '#463e59'} strokeWidth="2.5" />
          <rect x="164" y="114" width="72" height="28" rx="6" fill={has('sanctum_altar') ? '#e2e8f0' : '#3d3452'} stroke={has('sanctum_altar') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <rect x="108" y="96" width="22" height="40" rx="4" fill={has('sanctum_scrolls') ? '#fef3c7' : '#443c57'} />
          <rect x="270" y="96" width="22" height="40" rx="4" fill={has('sanctum_scrolls') ? '#fef3c7' : '#443c57'} />
          <circle cx="200" cy="78" r="16" fill={has('sanctum_star') ? '#fffbe6' : '#4a425e'} />
          <circle cx="200" cy="78" r="30" fill={has('sanctum_star') ? '#7dd3fc' : 'transparent'} fillOpacity="0.28" />
        </>
      )}

      {roomId === 20 && (
        <>
          <rect x="128" y="138" width="144" height="14" rx="3" fill={has('eternal_steps') ? 'url(#goldFill)' : '#3d3452'} />
          <rect x="148" y="124" width="104" height="14" rx="3" fill={has('eternal_steps') ? 'url(#goldFill)' : '#453c59'} />
          <rect x="102" y="38" width="20" height="104" rx="4" fill={has('eternal_pillars') ? '#f8fafc' : '#3d3452'} stroke={has('eternal_pillars') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <rect x="278" y="38" width="20" height="104" rx="4" fill={has('eternal_pillars') ? '#f8fafc' : '#3d3452'} stroke={has('eternal_pillars') ? '#ffe57f' : 'none'} strokeWidth="2" />
          <circle cx="200" cy="64" r="44" fill="none" stroke={has('eternal_halo') ? '#fde047' : '#443c57'} strokeWidth="5" />
          <polygon points="168,94 162,56 184,74 200,40 216,74 238,56 232,94" fill={has('eternal_crown') ? 'url(#goldFill)' : '#4f4666'} stroke={has('eternal_crown') ? '#fffbe6' : 'none'} strokeWidth="2" />
          <circle cx="200" cy="40" r="7" fill={has('eternal_crown') ? '#fffbe6' : '#5e5475'} />
        </>
      )}
    </svg>
  );
};

export const CastleView: React.FC<CastleViewProps> = ({ save, onRestore, onPlayLevel }) => {
  const defaultRoomId = Math.min(CASTLE_ROOMS.length, Math.max(1, Math.ceil(save.unlockedLevel / 6)));
  const [roomId, setRoomId] = useState<number>(defaultRoomId);
  const room = CASTLE_ROOMS.find((r) => r.id === roomId) ?? CASTLE_ROOMS[0]!;
  const restoredSet = new Set(save.castleRestored);
  const roomRestoredCount = room.items.filter((i) => restoredSet.has(i.id)).length;
  const totalRestored = ALL_CASTLE_ITEMS.filter((i) => restoredSet.has(i.id)).length;
  const totalPct = Math.round((totalRestored / ALL_CASTLE_ITEMS.length) * 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="row-between">
          <span style={{ fontWeight: 800, fontSize: '0.88rem' }}>Royal Castle Restoration</span>
          <span className="pill">{totalRestored}/{ALL_CASTLE_ITEMS.length}</span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${totalPct}%` }} />
        </div>
      </div>

      <div className="room-tabs">
        {CASTLE_ROOMS.map((r) => {
          const done = r.items.filter((i) => restoredSet.has(i.id)).length;
          return (
            <button
              key={r.id}
              type="button"
              className={`room-tab ${r.id === roomId ? 'active' : ''}`}
              onClick={() => setRoomId(r.id)}
            >
              {r.id}. {r.name} ({done}/{r.items.length})
            </button>
          );
        })}
      </div>

      <div className="castle-stage">
        {renderRoomArtwork(room.id, restoredSet, room.accent)}
        <div style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontWeight: 800 }}>{room.name}</div>
            <div className="muted">
              {room.subtitle} · Levels {room.levelRange[0]}–{room.levelRange[1]}
            </div>
          </div>
          <span className="pill">
            {roomRestoredCount}/{room.items.length}
          </span>
        </div>
      </div>

      <div className="castle-items">
        {room.items.map((item) => {
          const isDone = restoredSet.has(item.id);
          const affordable = canRestoreItem(save, item.id);
          return (
            <button
              key={item.id}
              type="button"
              className={`castle-item-btn ${isDone ? 'restored' : ''}`}
              disabled={isDone || !affordable}
              onClick={() => onRestore(item.id)}
            >
              <span style={{ fontWeight: 800, fontSize: '0.88rem' }}>{item.name}</span>
              <span className="muted">
                {isDone ? '✓ Restored' : `Restore · ⭐ ${item.cost}`}
              </span>
            </button>
          );
        })}
      </div>

      <button type="button" className="primary-btn" onClick={() => onPlayLevel(save.unlockedLevel)}>
        ▶ Play Level {save.unlockedLevel}
      </button>
    </div>
  );
};
