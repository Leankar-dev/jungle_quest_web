import { type WorldId } from '@domain/shared/ids';
import { desertTheme } from './desert';
import { forestTheme } from './forest';
import { iceTheme } from './ice';
import { volcanoTheme } from './volcano';
import { type WorldTheme } from './WorldTheme';

const THEMES: Readonly<Record<WorldId, WorldTheme>> = {
  forest: forestTheme,
  desert: desertTheme,
  ice: iceTheme,
  volcano: volcanoTheme,
};

export function themeOf(world: WorldId, isStorm: boolean): WorldTheme {
  const theme = THEMES[world];
  return isStorm ? { ...theme, ...theme.storm } : theme;
}
