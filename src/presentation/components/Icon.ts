import achievements from '/assets/ui/icons/trophy.svg?raw';
import attack from '/assets/ui/icons/attack.svg?raw';
import back from '/assets/ui/icons/home.svg?raw';
import boss from '/assets/ui/icons/skull.svg?raw';
import check from '/assets/ui/icons/check.svg?raw';
import close from '/assets/ui/icons/close.svg?raw';
import jump from '/assets/ui/icons/jump.svg?raw';
import lock from '/assets/ui/icons/lock.svg?raw';
import map from '/assets/ui/icons/map.svg?raw';
import pause from '/assets/ui/icons/pause.svg?raw';
import play from '/assets/ui/icons/play.svg?raw';
import restart from '/assets/ui/icons/restart.svg?raw';
import settings from '/assets/ui/icons/settings.svg?raw';
import target from '/assets/ui/icons/target.svg?raw';
import timer from '/assets/ui/icons/timer.svg?raw';

const ICONS = {
  achievements,
  attack,
  back,
  boss,
  check,
  close,
  jump,
  lock,
  map,
  pause,
  play,
  restart,
  settings,
  target,
  timer,
} as const;
export type IconName = keyof typeof ICONS;

/** Inserido na página, e não em <img>: só assim `currentColor` segue a cor do texto. */
export function createIcon(name: IconName): SVGElement {
  // Seguro: o conteúdo vem dos nossos arquivos, juntado na montagem do jogo.
  const icon = new DOMParser().parseFromString(ICONS[name], 'image/svg+xml').documentElement;
  if (!(icon instanceof SVGElement)) throw new Error(`O ícone ${name} não é um SVG`);
  icon.setAttribute('class', 'icon');
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}
