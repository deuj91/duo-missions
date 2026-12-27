/* What stands for me on the map instead of my photo, seen from above and pointing up (the way I go):
   original drawings, tinted with my colour. */
export const NAV_ICONS = [
  ['photo', 'Ma photo'],
  ['arrow', 'Flèche'],
  ['car', 'Voiture'],
  ['scooter', 'Scooter'],
  ['moto', 'Moto'],
  ['bike', 'Vélo'],
  ['walk', 'À pied'],
];

const shade = 'filter="url(#nv-sh)"';
const defs = c => `<defs>
  <filter id="nv-sh" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#000" flood-opacity=".45"/></filter>
  <linearGradient id="nv-body" x1="0" x2="1"><stop offset="0" stop-color="${c}" stop-opacity=".78"/><stop offset=".5" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".78"/></linearGradient>
  <linearGradient id="nv-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd6ff"/><stop offset="1" stop-color="#1b2b44"/></linearGradient>
  <radialGradient id="nv-shine" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>`;

const SHAPES = {
  arrow: c => `<path ${shade} d="M0 -24 L18 20 L0 11 L-18 20 Z" fill="${c}" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M0 -17 L10 12 L0 6.5 Z" fill="#fff" opacity=".28"/>`,
  car: c => `<g ${shade}>
    <rect x="-13" y="-26" width="26" height="52" rx="10" fill="url(#nv-body)" stroke="rgba(0,0,0,.35)" stroke-width="1"/>
    <rect x="-15.5" y="-15" width="4" height="6" rx="1.5" fill="${c}"/><rect x="11.5" y="-15" width="4" height="6" rx="1.5" fill="${c}"/>
  </g>
    <path d="M-10.5 -12 Q0 -17 10.5 -12 L9 -4 Q0 -6.5 -9 -4 Z" fill="url(#nv-glass)"/>
    <rect x="-9" y="-3" width="18" height="15" rx="3" fill="${c}" opacity=".9"/>
    <rect x="-9" y="-3" width="18" height="15" rx="3" fill="url(#nv-shine)"/>
    <path d="M-9 14 Q0 16.5 9 14 L8 19 Q0 20.5 -8 19 Z" fill="url(#nv-glass)" opacity=".85"/>
    <rect x="-11" y="-25" width="5" height="3" rx="1.5" fill="#fff6c2"/><rect x="6" y="-25" width="5" height="3" rx="1.5" fill="#fff6c2"/>
    <rect x="-11" y="22.5" width="5" height="2.4" rx="1.2" fill="#ff4d4d"/><rect x="6" y="22.5" width="5" height="2.4" rx="1.2" fill="#ff4d4d"/>`,
  scooter: c => `<g ${shade}>
    <ellipse cx="0" cy="-19" rx="3.2" ry="6.5" fill="#1d1d24"/><ellipse cx="0" cy="20" rx="3.4" ry="6.5" fill="#1d1d24"/>
    <path d="M-7 -14 Q0 -20 7 -14 L6 16 Q0 22 -6 16 Z" fill="url(#nv-body)" stroke="rgba(0,0,0,.35)" stroke-width="1"/>
  </g>
    <rect x="-13" y="-14.5" width="26" height="3.2" rx="1.6" fill="#2a2a33"/>
    <circle cx="-13" cy="-12.9" r="2.2" fill="#2a2a33"/><circle cx="13" cy="-12.9" r="2.2" fill="#2a2a33"/>
    <ellipse cx="0" cy="-18" rx="3" ry="1.6" fill="#fff6c2"/>
    <rect x="-4.6" y="1" width="9.2" height="13" rx="4.2" fill="#1d1d24"/>
    <ellipse cx="0" cy="-4" rx="5" ry="6" fill="url(#nv-shine)"/>`,
  moto: c => `<g ${shade}>
    <ellipse cx="0" cy="-20" rx="3.6" ry="7" fill="#15151b"/><ellipse cx="0" cy="20" rx="4.2" ry="7.5" fill="#15151b"/>
    <path d="M-5 -18 Q0 -25 5 -18 L9 -6 Q10 4 6 14 Q0 20 -6 14 Q-10 4 -9 -6 Z" fill="url(#nv-body)" stroke="rgba(0,0,0,.35)" stroke-width="1"/>
  </g>
    <path d="M-15 -11 Q0 -15 15 -11" stroke="#25252d" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M-4.5 -16 Q0 -20 4.5 -16 L3.5 -10 Q0 -12 -3.5 -10 Z" fill="url(#nv-glass)"/>
    <ellipse cx="0" cy="-3" rx="6" ry="7.5" fill="${c}"/><ellipse cx="0" cy="-3" rx="6" ry="7.5" fill="url(#nv-shine)"/>
    <rect x="-4.2" y="5" width="8.4" height="10" rx="3.8" fill="#15151b"/>`,
  bike: c => `<g ${shade}>
    <rect x="-1.6" y="-27" width="3.2" height="14" rx="1.6" fill="#22222a"/><rect x="-1.6" y="13" width="3.2" height="14" rx="1.6" fill="#22222a"/>
    <rect x="-1.3" y="-14" width="2.6" height="27" rx="1.3" fill="${c}"/>
  </g>
    <path d="M-11 -13 Q0 -16 11 -13" stroke="#22222a" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <ellipse cx="0" cy="1" rx="9.5" ry="6.5" fill="${c}"/><ellipse cx="0" cy="1" rx="9.5" ry="6.5" fill="url(#nv-shine)"/>
    <circle cx="0" cy="-4" r="5.4" fill="#ffd8b0" stroke="rgba(0,0,0,.3)" stroke-width=".8"/><path d="M-5.2 -5 Q0 -12 5.2 -5 Q0 -7.5 -5.2 -5 Z" fill="${c}"/>`,
  walk: c => `<g ${shade}>
    <ellipse cx="0" cy="3" rx="12" ry="8" fill="url(#nv-body)" stroke="rgba(0,0,0,.3)" stroke-width="1"/>
    <circle cx="0" cy="0" r="7" fill="#ffd8b0" stroke="rgba(0,0,0,.3)" stroke-width=".8"/>
  </g>
    <path d="M0 -20 L6 -11 L-6 -11 Z" fill="${c}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>
    <ellipse cx="0" cy="3" rx="12" ry="8" fill="url(#nv-shine)"/>`,
};

/** The drawing for an icon (null for the photo), tinted with a colour. */
export function navIconSvg(kind, color) {
  const f = SHAPES[kind];
  if (!f) return null;
  const c = /^#[0-9a-f]{3,8}$/i.test(color || '') ? color : '#2f8bff';
  return `<svg class="me-veh-svg" width="64" height="64" viewBox="-32 -32 64 64" aria-hidden="true">${defs(c)}${f(c)}</svg>`;
}
