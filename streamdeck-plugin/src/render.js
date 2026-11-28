/**
 * Key faces, drawn as SVG at 144×144 (the @2x key size) and handed to setImage() as data URLs.
 * Drawing our own faces lets a key show a full Fear track or a countdown ring, not just a number.
 */

const S = 144;
export const COLORS = {
  bg: '#16131d',
  panel: '#221d2c',
  dim: '#5c5469',
  text: '#f3eefa',
  fear: '#b04cf0',
  hope: '#f0c24a',
  hp: '#e2474b',
  stress: '#3fb6c9',
  spotlight: '#ffe7a3',
  countdown: '#7fd18b',
  offline: '#6b6375'
};

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

const clip = (s, n) => {
  s = String(s ?? '');
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};

const svg = (body) =>
  `data:image/svg+xml;charset=utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">` +
      `<rect width="${S}" height="${S}" fill="${COLORS.bg}"/>${body}</svg>`
  )}`;

const label = (text, y, { size = 17, color = COLORS.text, weight = 700 } = {}) =>
  `<text x="${S / 2}" y="${y}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" ` +
  `font-size="${size}" font-weight="${weight}" fill="${color}">${esc(text)}</text>`;

/** Grid of small boxes, filled = marked. Wraps into rows to fit the key. */
function pips(count, filled, color, { y = 98, maxPerRow = 6, size = 15, gap = 5, shape = 'rect' } = {}) {
  if (!count || count < 1) return '';
  count = Math.min(count, 24);
  const perRow = Math.min(maxPerRow, count);
  const rows = Math.ceil(count / perRow);
  let out = '';
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / perRow);
    const inRow = row === rows - 1 ? count - row * perRow : perRow;
    const col = i % perRow;
    const rowWidth = inRow * size + (inRow - 1) * gap;
    const x = (S - rowWidth) / 2 + col * (size + gap);
    const yy = y + row * (size + gap);
    const on = i < filled;
    const fill = on ? color : 'none';
    const stroke = on ? color : COLORS.dim;
    out +=
      shape === 'circle'
        ? `<circle cx="${x + size / 2}" cy="${yy + size / 2}" r="${size / 2 - 1}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`
        : `<rect x="${x}" y="${yy}" width="${size}" height="${size}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
  }
  return out;
}

export function offlineKey(title) {
  return svg(
    label(title, 46, { color: COLORS.dim }) +
      `<circle cx="72" cy="80" r="9" fill="none" stroke="${COLORS.offline}" stroke-width="3"/>` +
      label('Foundry', 116, { size: 15, color: COLORS.offline, weight: 400 }) +
      label('not connected', 134, { size: 13, color: COLORS.offline, weight: 400 })
  );
}

export function fearKey({ value, max }) {
  return svg(
    label('FEAR', 26, { size: 16, color: COLORS.fear }) +
      label(value, 82, { size: 56, color: COLORS.text, weight: 800 }) +
      pips(max, value, COLORS.fear, { y: 98, maxPerRow: 6, size: 15, gap: 5, shape: 'circle' })
  );
}

export function countdownKey(cd) {
  if (!cd) return svg(label('Countdown', 64, { color: COLORS.dim }) + label('pick one in', 92, { size: 13, color: COLORS.dim, weight: 400 }) + label('the settings', 110, { size: 13, color: COLORS.dim, weight: 400 }));
  const r = 40;
  const cx = 72;
  const cy = 62;
  const circ = 2 * Math.PI * r;
  const frac = cd.start > 0 ? cd.current / cd.start : 0;
  const color = cd.current === 0 ? COLORS.hp : cd.type === 'encounter' ? COLORS.stress : COLORS.countdown;
  return svg(
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${cd.current === 0 ? color : COLORS.panel}" stroke-width="${cd.current === 0 ? 3 : 10}"/>` +
      (frac > 0
        ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="10" ` +
          `stroke-dasharray="${(circ * frac).toFixed(2)} ${circ.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" stroke-linecap="round"/>`
        : '') +
      label(cd.current, cy + 14, { size: 38, weight: 800 }) +
      label(clip(cd.name, 14), 132, { size: 16 })
  );
}

export function spotlightKey({ mode, combat }) {
  const head = { selected: 'SPOTLIGHT', nextRequest: 'NEXT UP', clear: 'GM TURN' }[mode] ?? 'SPOTLIGHT';
  if (!combat?.active) {
    return svg(label(head, 26, { size: 15, color: COLORS.spotlight }) + label('no encounter', 84, { size: 14, color: COLORS.dim, weight: 400 }));
  }
  const beam =
    `<path d="M52 36 L92 36 L112 104 L32 104 Z" fill="${COLORS.spotlight}" opacity="0.14"/>` +
    `<ellipse cx="72" cy="104" rx="40" ry="8" fill="${COLORS.spotlight}" opacity="0.22"/>`;
  let main;
  let sub = '';
  if (mode === 'nextRequest') {
    const next = combat.requests?.[0];
    main = next ? clip(next.name, 12) : 'no requests';
    if (combat.requests?.length > 1) sub = `+${combat.requests.length - 1} waiting`;
  } else {
    main = combat.spotlight ? clip(combat.spotlight.name, 12) : mode === 'clear' ? '—' : 'nobody';
    if (mode === 'selected') sub = 'on selected';
  }
  return svg(
    beam +
      label(head, 26, { size: 15, color: COLORS.spotlight }) +
      label(main, 80, { size: main.length > 9 ? 17 : 22 }) +
      (sub ? label(sub, 132, { size: 13, color: COLORS.dim, weight: 400 }) : '')
  );
}

const RESOURCE_META = {
  hitPoints: { title: 'HP', color: COLORS.hp },
  stress: { title: 'STRESS', color: COLORS.stress },
  hope: { title: 'HOPE', color: COLORS.hope }
};

export function resourceKey({ resource, selected }) {
  const meta = RESOURCE_META[resource] ?? RESOURCE_META.hitPoints;
  const r = selected?.[resource];
  if (!selected || !r) {
    return svg(
      label(meta.title, 26, { size: 16, color: meta.color }) +
        label(selected ? 'n/a' : 'no token', 80, { size: 15, color: COLORS.dim, weight: 400 }) +
        label(selected ? clip(selected.name, 14) : 'select one', 132, { size: 13, color: COLORS.dim, weight: 400 })
    );
  }
  const many = selected.count > 1 ? ` +${selected.count - 1}` : '';
  return svg(
    label(meta.title, 26, { size: 16, color: meta.color }) +
      label(r.max > 0 ? `${r.value}/${r.max}` : r.value, 66, { size: 30, weight: 800 }) +
      pips(r.max, r.value, meta.color, { y: 80, maxPerRow: 6, size: 14, gap: 5 }) +
      label(clip(selected.name, 12) + many, 136, { size: 13, color: COLORS.dim, weight: 400 })
  );
}

export function macroKey({ name, label: text }) {
  const shown = text || name || 'Macro';
  return svg(
    `<rect x="22" y="22" width="100" height="70" rx="10" fill="${COLORS.panel}"/>` +
      `<path d="M62 42 L86 57 L62 72 Z" fill="${COLORS.hope}"/>` +
      label(clip(shown, 13), 124, { size: 16 })
  );
}

/** Stream Deck+ dial layout $B1: title, value, bar indicator (0–100). */
export function barFeedback(title, value, max) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return { title, value: max > 0 ? `${value} / ${max}` : String(value), indicator: { value: pct } };
}
