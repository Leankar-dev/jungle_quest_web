/** Interface em SVG (nítida em qualquer tela): ícones, medalhas dos mundos, conquistas e logotipo. */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { OUT } from './config.mjs';

const dir = (...p) => path.join(OUT, 'ui', ...p);
await Promise.all(['icons', 'worlds', 'achievements'].map((d) => fs.mkdir(dir(d), { recursive: true })));

/* Ícones de linha 24x24 em currentColor: o CSS decide a cor. */
const icons = {
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.2"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4 3.5v4.5h4.5"/>',
  home: '<path d="M4 11.5 12 4.5l8 7"/><path d="M6.5 10v9h11v-9M10 19v-5h4v5"/>',
  map: '<path d="m3.5 6.5 5.5-2 6 2.5 5.5-2v13L15 20l-6-2.500-5.500 2z"/><path d="M9 4.500v13M15 7v13"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M18.400 5.600l-2.200 2.200M7.800 16.200l-2.200 2.200"/>',
  sound_on: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  sound_off: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="m16 9.500 5 5M21 9.500l-5 5"/>',
  lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2" fill="currentColor"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500" stroke-width="2.600"/>',
  close: '<path d="m6 6 12 12M18 6 6 18" stroke-width="2.400"/>',
  timer: '<circle cx="12" cy="13.500" r="7"/><path d="M12 13.500V9.500M9.500 3.500h5M12 3.500v3"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.500c0 3 1.500 4.500 3.700 4.700M16 6h3.500c0 3-1.500 4.500-3.700 4.700M12 14v3.500M8.500 20h7M9.500 17.500h5"/>',
  gamepad: '<path d="M7.500 7.500h9a4.500 4.500 0 0 1 4.400 5.500l-.7 3a2.300 2.300 0 0 1-4 .9L14.500 15h-5l-1.700 1.900a2.300 2.300 0 0 1-4-.9l-.7-3a4.500 4.500 0 0 1 4.400-5.500z"/><path d="M8.500 9.800v3M7 11.300h3M15 10.300h.01M17 12.300h.01" stroke-width="2"/>',
  jump: '<path d="M12 19V6M6.500 11 12 5.500l5.500 5.500"/><path d="M6 21h12"/>',
  attack: '<path d="m5 19 9-9"/><path d="M12 5.500c3-2 6-1 7 0s2 4 0 7c-1-2-2-3-3.300-3.700C15 7.500 14 6.500 12 5.500z" fill="currentColor"/>',
  fullscreen: '<path d="M4.500 9V4.500H9M15 4.500h4.500V9M19.500 15v4.500H15M9 19.500H4.500V15"/>',
  skull: '<path d="M12 3.500a7.500 7.500 0 0 0-4.500 13.500v3h9v-3A7.500 7.500 0 0 0 12 3.500z"/><circle cx="9.300" cy="11.500" r="1.400" fill="currentColor"/><circle cx="14.700" cy="11.500" r="1.400" fill="currentColor"/><path d="M10.500 20v-2M13.500 20v-2"/>',
};
/* Ícones coloridos do HUD. */
const STAR = 'M32 5l8.100 17.400 19 2.400-14 13.100 3.600 18.800L32 47.400 15.300 56.700l3.600-18.800-14-13.100 19-2.400z';
const HEART = 'M32 56C10 40 5 29 7 20c2-9 14-13 25-1 11-12 23-8 25 1 2 9-3 20-25 36z';
const hud = {
  star_full: `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#ffe9a3"/><stop offset=".5" stop-color="#f5b52e"/><stop offset="1" stop-color="#b86a08"/></linearGradient></defs><path d="${STAR}" fill="url(#g)" stroke="#5c3304" stroke-width="2.500" stroke-linejoin="round"/><path d="M32 12l5.500 12.500L32 30z" fill="#fff" opacity=".45"/>`,
  star_empty: `<path d="${STAR}" fill="#0c1410" fill-opacity=".55" stroke="#d9cfb4" stroke-opacity=".6" stroke-width="2.500" stroke-linejoin="round"/>`,
  heart_full: `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#ff7a6b"/><stop offset=".5" stop-color="#d81f33"/><stop offset="1" stop-color="#7d0a1e"/></linearGradient></defs><path d="${HEART}" fill="url(#g)" stroke="#43040f" stroke-width="2.500"/><ellipse cx="19" cy="22" rx="6" ry="4" fill="#fff" opacity=".5" transform="rotate(-35 19 22)"/>`,
  heart_empty: `<path d="${HEART}" fill="#0c1410" fill-opacity=".55" stroke="#d9cfb4" stroke-opacity=".6" stroke-width="2.500"/>`,
  key: '<g fill="none" stroke="#5c3304" stroke-width="10"><circle cx="22" cy="22" r="11"/><path d="m30 30 24 24M46 46l7-7M38 38l5-5"/></g><g fill="none" stroke="#f5b52e" stroke-width="5.500"><circle cx="22" cy="22" r="11"/><path d="m30 30 23 23M46 46l6-6M38 38l4-4"/></g><circle cx="22" cy="22" r="4.500" fill="#1fb57a"/>',
};
/* Medalhas dos mundos: céu, relevo e um símbolo. */
const worlds = {
  forest: ['#a9d86e', '#1f5a34', '#0f2e1c', '<path d="M0 92q30-18 60-8t68-10v54H0z" fill="#123c22"/><path d="M61 100V58h6v42z" fill="#4a2f18"/><path d="M64 22 40 56h12L34 78h60L76 56h12z" fill="#2f8f46"/><path d="M64 22 88 56H76l18 22H64z" fill="#226d37"/><path d="M8 100q14-34 28 0zM92 100q14-34 28 0z" fill="#1c5a30"/>'],
  desert: ['#ffd98a', '#e0813a', '#5a2a12', '<circle cx="86" cy="42" r="14" fill="#fff1c4"/><path d="M52 90 78 46l26 44z" fill="#b9692c"/><path d="M78 46l26 44H78z" fill="#8c4a1d"/><path d="M0 88q34-20 66-2t62-8v50H0z" fill="#d99a4e"/><path d="M0 104q44-18 128 0v24H0z" fill="#a8642b"/><path d="M27 98V58a5 5 0 0 1 10 0v40zM18 66v10h11v7H18a7 7 0 0 1-7-7V66a3.500 3.500 0 0 1 7 0zM46 60v8h-9v7h9a7 7 0 0 0 7-7v-8a3.500 3.500 0 0 0-7 0z" fill="#3f6b35"/>'],
  ice: ['#e6f8ff', '#5aa9d6', '#12344f', '<path d="M4 100 40 38l30 62z" fill="#8cc6e6"/><path d="M40 38l30 62H42z" fill="#5f9fc6"/><path d="M46 100 84 26l42 74z" fill="#b8e0f4"/><path d="M84 26l42 74H88z" fill="#76b3d6"/><path d="M84 26 70 54l8-4 6 7 7-6 8 5z" fill="#fff"/><path d="M40 38 30 56l6-3 5 5 8-4z" fill="#fff"/><path d="M0 98q40-10 128 0v30H0z" fill="#eefaff"/>'],
  volcano: ['#ff9d5c', '#7a1f14', '#1c0b0a', '<path d="M8 104 50 40h28l42 64z" fill="#2b1a18"/><path d="M64 40h14l42 64H70z" fill="#1b0f0e"/><path d="M50 40h28l-5 9-6-3-4 26-6 14-1-20-3-18z" fill="#ff6a1a"/><path d="M58 42h12l-6 24z" fill="#ffd257"/><g fill="#ff8a2a"><circle cx="46" cy="24" r="3"/><circle cx="82" cy="20" r="4"/><circle cx="64" cy="14" r="3"/><circle cx="94" cy="34" r="2.500"/></g><path d="M0 102q50-10 128 0v26H0z" fill="#d8420f"/>'],
};
const worldSvg = ([a, b, rim, art]) => `<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><clipPath id="c"><circle cx="64" cy="64" r="54"/></clipPath></defs><circle cx="64" cy="64" r="62" fill="${rim}"/><circle cx="64" cy="64" r="58" fill="#d9a441"/><g clip-path="url(#c)"><path d="M0 0h128v128H0z" fill="url(#s)"/>${art}</g><circle cx="64" cy="64" r="54" fill="none" stroke="${rim}" stroke-width="3"/>`;
/* Conquistas: id = o mesmo usado na tabela do GDD. */
const achievements = {
  first_steps: ['#3d7a45', 'jump'], forest_guardian: ['#2f8f46', 'skull'], desert_walker: ['#c9762f', 'skull'], frost_breaker: ['#3f8fbd', 'skull'], fire_tamer: ['#c03a12', 'skull'],
  star_hunter: ['#b8860b', 'star'], constellation: ['#7c5bc0', 'star'], untouchable: ['#a3273a', 'heart'], speedrunner: ['#1f8a8a', 'timer'], crawler_hunter: ['#6b5a48', 'attack'], treasure_seeker: ['#a86a1c', 'key'], legend: ['#d9a441', 'trophy'],
};
const glyph = { star: `<path d="${STAR}" fill="#fff3d0" transform="translate(32 30)"/>`, heart: `<path d="${HEART}" fill="#fff3d0" transform="translate(32 32)"/>`, key: '<g transform="translate(32 32)" fill="none" stroke="#fff3d0" stroke-width="6"><circle cx="22" cy="22" r="11"/><path d="m30 30 23 23M46 46l6-6M38 38l4-4"/></g>' };
const badge = ([color, icon]) => `<path d="M64 4 116 34v60L64 124 12 94V34z" fill="#1d1408"/><path d="M64 9.500 111 36.800v54.400L64 118.500 17 91.200V36.800z" fill="#d9a441"/><path d="M64 18 104 41v46L64 110 24 87V41z" fill="${color}"/><path d="M64 18 104 41 24 87V41z" fill="#fff" opacity=".12"/>${glyph[icon] ?? `<g transform="translate(34 34) scale(2.500)" fill="none" stroke="#fff3d0" color="#fff3d0" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round">${icons[icon]}</g>`}`;

const svg = (box, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box}" ${extra}>${body}</svg>\n`;
const line = 'fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"';
await Promise.all([
  ...Object.entries(icons).map(([n, b]) => fs.writeFile(dir('icons', `${n}.svg`), svg('24 24', b, line))),
  ...Object.entries(hud).map(([n, b]) => fs.writeFile(dir('icons', `${n}.svg`), svg('64 64', b))),
  ...Object.entries(worlds).map(([n, w]) => fs.writeFile(dir('worlds', `${n}.svg`), svg('128 128', worldSvg(w)))),
  ...Object.entries(achievements).map(([n, a]) => fs.writeFile(dir('achievements', `${n}.svg`), svg('128 128', badge(a)))),
]);

/* Favicon e ícones do aplicativo (PWA). */
const app = svg('128 128', worldSvg(worlds.forest));
await fs.writeFile(dir('favicon.svg'), app);
await Promise.all([192, 512].map((s) => sharp(Buffer.from(app), { density: 300 }).resize(s, s).png().toFile(dir(`icon-${s}.png`))));
console.log('ui ok');
