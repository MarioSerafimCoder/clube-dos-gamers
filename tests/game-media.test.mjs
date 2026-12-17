import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameMediaKind } from '../shared/game-media.ts';

test('Mídia representa a plataforma identificada e mantém suporte a aliases', () => {
  for (const [platform, media] of [
    ['Super Nintendo', 'snes'], ['SNES', 'snes'], ['Super Nintendo Entertainment System', 'snes'],
    ['Nintendo 64', 'n64'], ['Nintendo Entertainment System', 'nes'], ['Game Boy', 'gb'],
    ['Game Boy Color', 'gbc'], ['Game Boy Advance', 'gba'], ['Nintendo DS', 'ds'],
    ['Nintendo Switch', 'switch'], ['Mega Drive', 'megadrive'], ['Sega Genesis', 'megadrive'],
    ['Master System', 'master'], ['Sega Game Gear', 'gamegear'], ['Atari 2600', 'atari'],
    ['PlayStation', 'disc'], ['PS2', 'disc'], ['Sega Saturn', 'disc'], ['Dreamcast', 'disc'],
    ['Xbox 360', 'disc'], ['Nintendo Wii', 'disc'], ['GameCube', 'minidisc'],
    ['PlayStation Portable', 'umd'], ['PS Vita', 'vita'],
  ]) assert.equal(gameMediaKind(platform), media, platform);
});
test('Plataformas desconhecidas, digitais e múltiplas não recebem mídia física inventada', () => {
  for (const platform of ['', 'PC', 'Arcade', 'SNES, PlayStation', 'Super Nintendo / PC', 'PlayStation 9']) {
    assert.equal(gameMediaKind(platform), 'cover', platform);
  }
});
