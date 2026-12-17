// Neutral line-icon set (24x24, stroke). Deliberately no crescents, domes or ornaments.
const P = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  clock: 'C12,12,9|M12 7v5l3 2',
  timer: 'C12,13,8|M12 9v4l2 2M9 2h6',
  stopwatch: 'C12,13,8|M12 13l3-3M10 2h4M12 2v3',
  alarm: 'C12,13,8|M12 9v4l2 2M4 4l3-2M20 4l-3-2',
  sunrise: 'M12 3v4M5.6 7.6l2.1 2.1M18.4 7.6l-2.1 2.1M3 17h18M7 17a5 5 0 0 1 10 0M5 21h14',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M9 7h6',
  check: 'M5 13l4 4L19 7',
  flame: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4',
  target: 'C12,12,9|C12,12,5|C12,12,1',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0|C16,6,2|C10,12,2|C18,18,2',
  cloud: 'M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9.5 4.5 4.5 0 0 1 17 18z',
  sun: 'C12,12,4|M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  clear: 'C12,12,5|M12 3v1M12 20v1M3 12h1M20 12h1M5.6 5.6l.7.7M17.7 17.7l.7.7M5.6 18.4l.7-.7M17.7 6.3l.7-.7',
  rain: 'M7 15a4 4 0 0 1-.5-8A6 6 0 0 1 18 6.5 4.5 4.5 0 0 1 17 15zM8 19l1-2M12 20l1-2M16 19l1-2',
  snow: 'M7 15a4 4 0 0 1-.5-8A6 6 0 0 1 18 6.5 4.5 4.5 0 0 1 17 15zM8 19h.01M12 21h.01M16 19h.01M10 18h.01M14 18h.01',
  storm: 'M7 14a4 4 0 0 1-.5-8A6 6 0 0 1 18 5.5 4.5 4.5 0 0 1 17 14zM12 14l-2 4h3l-1 4',
  fog: 'M4 8h16M3 12h18M6 16h12M9 20h6',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  play: 'M7 4l13 8-13 8z',
  pause: 'M8 5v14M16 5v14',
  reset: 'M4 12a8 8 0 1 0 3-6.2M4 4v4h4',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  droplet: 'M12 3s6 6 6 11a6 6 0 0 1-12 0c0-5 6-11 6-11z',
  wind: 'M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7',
  thermo: 'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  x: 'M6 6l12 12M18 6L6 18',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  bars: 'M5 20V10M12 20V4M19 20v-7',
  cap: 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5',
  contrast: 'C12,12,9|M12 3a9 9 0 0 1 0 18z',
  globe: 'C12,12,9|M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  info: 'C12,12,9|M12 11v5M12 8h.01',
  volume: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6',
  coffee: 'M5 8h11v6a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2',
  cup: 'M6 4h12l-1 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2zM6.5 9h11',
  refresh: 'M20 12a8 8 0 1 1-3-6.2M20 4v4h-4',
  save: 'M5 4h12l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  warn: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
};
const NS = 'http://www.w3.org/2000/svg';
export function icon(name, size = 20, cls = '') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', size); svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '1.7');
  svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon ' + cls);
  for (const seg of (P[name] || P.info).split('|')) {
    if (seg[0] === 'C' && seg[1] === ',') continue;
    if (/^C\d/.test(seg) || seg.startsWith('C12') || /^C[\d.]+,/.test(seg)) {
      const [cx, cy, r] = seg.slice(1).split(',');
      const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', r); svg.append(c);
    } else { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', seg); svg.append(p); }
  }
  return svg;
}
// WMO weather code -> {icon, key}
export function weatherIcon(code, isDay = 1) {
  if (code === 0) return { icon: isDay ? 'sun' : 'clear', key: 'w_clear' };
  if ([1, 2].includes(code)) return { icon: 'cloud', key: 'w_partly' };
  if (code === 3) return { icon: 'cloud', key: 'w_cloudy' };
  if ([45, 48].includes(code)) return { icon: 'fog', key: 'w_fog' };
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { icon: 'rain', key: 'w_rain' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { icon: 'snow', key: 'w_snow' };
  if ([95, 96, 99].includes(code)) return { icon: 'storm', key: 'w_storm' };
  return { icon: 'cloud', key: 'w_cloudy' };
}
