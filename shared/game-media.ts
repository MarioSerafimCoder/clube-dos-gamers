/** Match an identified platform; unknown or ambiguous platforms retain a neutral cover. */
export function gameMediaKind(platform: string) {
  const name = platform.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const formats = [
    ["snes", /^(snes|super nintendo( entertainment system)?|super famicom)$/],
    ["nes", /^(nes|nintendo entertainment system|famicom)$/],
    ["n64", /^(n64|nintendo 64)$/],
    ["gb", /^(gb|game boy|gameboy)$/],
    ["gbc", /^(gbc|game boy color|gameboy color)$/],
    ["gba", /^(gba|game boy advance|gameboy advance)$/],
    ["ds", /^(nintendo )?(ds|3ds|nds|n3ds)$/],
    ["switch", /^(nintendo )?switch( 2)?$/],
    ["megadrive", /^(sega )?(mega drive|megadrive|genesis)$/],
    ["master", /^(sega )?master system$/],
    ["gamegear", /^(sega )?game gear$/],
    ["atari", /^(atari )?(2600|5200|7800)$/],
    ["minidisc", /^(nintendo )?gamecube$/],
    ["umd", /^(sony )?(psp|playstation portable)$/],
    ["disc", /^(sony )?(playstation( [1-5])?|ps[1-5]|psx)$|^(sega )?(saturn|dreamcast|sega cd|mega cd)$|^(nintendo )?(wii|wii u)$|^(microsoft )?xbox( 360| one| series x)?$/],
    ["vita", /^(sony )?(playstation vita|ps vita)$/],
  ] as const;
  return formats.find(([, pattern]) => pattern.test(name))?.[0] ?? "cover";
}
