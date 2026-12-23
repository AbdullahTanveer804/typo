export const THEME_IDS = [
  'wwii',
  'botanical',
  'cyber',
  'mahogany',
  'daylight',
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  shortName: string;
  tagline: string;
  swatch: string;
  accentSwatch: string;
  isLight: boolean;

  // 3D room & lighting palette
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
  wallColorHex: number;
  wainscotColorHex: number;
  ceilingColorHex: number;
  floorColorHex: number;
  deskTopColorHex: number;
  blotterColorHex: number;
  shadeColorHex: number;
  bulbEmissiveHex: number;

  spotColor: number;
  spotIntensity: number;
  spotDimIntensity: number;
  bounceColor: number;
  bounceIntensity: number;
  bounceDimIntensity: number;
  wallFillColor: number;
  wallFillIntensity: number;
  wallFillDimIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  hemiDimIntensity: number;
  rimLeftColor: number;
  rimLeftIntensity: number;
  rimRightColor: number;
  rimRightIntensity: number;
  torchColor: number;
  torchIntensity: number;
  guideTorchColor: number;
  guideTorchIntensity: number;

  // Paper, ink & auto photo filter (shared by DOM editor & Canvas renderer)
  paperBgCenter: string;
  paperBgMid: string;
  paperBgEdge: string;
  paperBorder: string;
  paperMarginLine: string;
  inkColor: string;
  inkMuted: string;
  inkAccent: string;
  highlightBg: string;
  toolbarBg: string;
  toolbarBorder: string;
  guideGlowRgb: string;
  sheetDimAlpha: number;
  photoFilterCss: string;
  polaroidBg: string;
  tapeColor: string;

  // HUD styling
  hudBg: string;
  hudBorder: string;
  hudText: string;
  hudMuted: string;
  hudAccent: string;

  // Room acoustics (ConvolverNode reverb)
  reverbDuration: number;
  reverbDecay: number;
  wetGain: number;
  dryGain: number;
}

export const THEMES: Record<ThemeId, ThemeConfig> = {
  wwii: {
    id: 'wwii',
    name: 'WWII Secret Files',
    shortName: 'WWII Files',
    tagline: 'Archival bunker & tungsten lamp',
    swatch: '#454c3b',
    accentSwatch: '#c89b3c',
    isLight: false,

    backgroundHex: 0x0c0a08,
    fogHex: 0x100d0a,
    fogDensity: 0.085,
    wallColorHex: 0xffffff,
    wainscotColorHex: 0x362418,
    ceilingColorHex: 0x1c1c18,
    floorColorHex: 0xffffff,
    deskTopColorHex: 0xffffff,
    blotterColorHex: 0x263327,
    shadeColorHex: 0x263829,
    bulbEmissiveHex: 0xffb85c,

    spotColor: 0xffcb80,
    spotIntensity: 14,
    spotDimIntensity: 7.5,
    bounceColor: 0xffb968,
    bounceIntensity: 2.2,
    bounceDimIntensity: 1.0,
    wallFillColor: 0xd9b37c,
    wallFillIntensity: 2.8,
    wallFillDimIntensity: 0.9,
    hemiSkyColor: 0x6e6a5e,
    hemiGroundColor: 0x1d1610,
    hemiIntensity: 0.42,
    hemiDimIntensity: 0.22,
    rimLeftColor: 0xc89b3c,
    rimLeftIntensity: 0.0,
    rimRightColor: 0x6f7e4d,
    rimRightIntensity: 0.0,
    torchColor: 0xffd089,
    torchIntensity: 2.2,
    guideTorchColor: 0xffcf82,
    guideTorchIntensity: 1.85,

    paperBgCenter: '#f3ebd5',
    paperBgMid: '#e8dab7',
    paperBgEdge: '#cfba8e',
    paperBorder: 'rgba(124, 98, 56, 0.6)',
    paperMarginLine: 'rgba(162, 54, 48, 0.28)',
    inkColor: '#1c1610',
    inkMuted: '#5b482e',
    inkAccent: '#96241e',
    highlightBg: 'rgba(218, 178, 72, 0.38)',
    toolbarBg: 'rgba(230, 215, 180, 0.92)',
    toolbarBorder: 'rgba(122, 95, 55, 0.3)',
    guideGlowRgb: '255, 232, 178',
    sheetDimAlpha: 0.24,
    photoFilterCss: 'sepia(0.58) contrast(1.08) brightness(0.92) saturate(0.75)',
    polaroidBg: '#f5ebd2',
    tapeColor: 'rgba(216, 193, 139, 0.8)',

    hudBg: 'rgba(21, 17, 13, 0.78)',
    hudBorder: 'rgba(200, 155, 60, 0.38)',
    hudText: '#f0e4ca',
    hudMuted: '#b5a78a',
    hudAccent: '#c89b3c',

    reverbDuration: 0.48,
    reverbDecay: 3.8,
    wetGain: 0.2,
    dryGain: 0.86,
  },

  botanical: {
    id: 'botanical',
    name: 'Cozy Pastel Botanical',
    shortName: 'Botanical',
    tagline: 'Blush twilight & pressed flowers',
    swatch: '#d9a7b0',
    accentSwatch: '#8b5e6b',
    isLight: false,

    backgroundHex: 0x241c21,
    fogHex: 0x2a2026,
    fogDensity: 0.065,
    wallColorHex: 0xe6cfd1,
    wainscotColorHex: 0x8f7776,
    ceilingColorHex: 0x5c4a50,
    floorColorHex: 0xc2a999,
    deskTopColorHex: 0xeadcd2,
    blotterColorHex: 0x8c9b86,
    shadeColorHex: 0xdfbdc2,
    bulbEmissiveHex: 0xffd7c2,

    spotColor: 0xffe2cc,
    spotIntensity: 13.5,
    spotDimIntensity: 8.5,
    bounceColor: 0xf7c5cb,
    bounceIntensity: 3.0,
    bounceDimIntensity: 1.5,
    wallFillColor: 0xefc9d2,
    wallFillIntensity: 3.6,
    wallFillDimIntensity: 1.4,
    hemiSkyColor: 0xefd7d7,
    hemiGroundColor: 0x624d52,
    hemiIntensity: 0.72,
    hemiDimIntensity: 0.42,
    rimLeftColor: 0xf4b6c2,
    rimLeftIntensity: 1.6,
    rimRightColor: 0xd8e2c8,
    rimRightIntensity: 1.2,
    torchColor: 0xffe4cf,
    torchIntensity: 1.85,
    guideTorchColor: 0xffccb8,
    guideTorchIntensity: 1.55,

    paperBgCenter: '#fbf3ef',
    paperBgMid: '#f3e4df',
    paperBgEdge: '#e3ccca',
    paperBorder: 'rgba(139, 94, 107, 0.42)',
    paperMarginLine: 'rgba(176, 102, 118, 0.28)',
    inkColor: '#36232b',
    inkMuted: '#6f505c',
    inkAccent: '#9c4c63',
    highlightBg: 'rgba(229, 179, 190, 0.45)',
    toolbarBg: 'rgba(245, 229, 225, 0.92)',
    toolbarBorder: 'rgba(139, 94, 107, 0.26)',
    guideGlowRgb: '255, 226, 214',
    sheetDimAlpha: 0.14,
    photoFilterCss: 'sepia(0.24) saturate(0.88) brightness(1.06) contrast(0.94) hue-rotate(-8deg)',
    polaroidBg: '#fff8f5',
    tapeColor: 'rgba(218, 194, 198, 0.82)',

    hudBg: 'rgba(42, 30, 36, 0.76)',
    hudBorder: 'rgba(229, 180, 190, 0.42)',
    hudText: '#faf0ec',
    hudMuted: '#d2b8be',
    hudAccent: '#e2a3b0',

    reverbDuration: 0.36,
    reverbDecay: 4.4,
    wetGain: 0.18,
    dryGain: 0.88,
  },

  cyber: {
    id: 'cyber',
    name: 'Cyber Neon Desk',
    shortName: 'Cyber Neon',
    tagline: 'Midnight indigo & neon synthwave',
    swatch: '#1c2345',
    accentSwatch: '#33e1ed',
    isLight: false,

    backgroundHex: 0x070917,
    fogHex: 0x0a0d22,
    fogDensity: 0.078,
    wallColorHex: 0x3b4475,
    wainscotColorHex: 0x1a1e38,
    ceilingColorHex: 0x0b0e1f,
    floorColorHex: 0x262d4f,
    deskTopColorHex: 0x323956,
    blotterColorHex: 0x161c33,
    shadeColorHex: 0x18213d,
    bulbEmissiveHex: 0x5ff0ff,

    spotColor: 0x9ce9ff,
    spotIntensity: 12.5,
    spotDimIntensity: 7.2,
    bounceColor: 0x62d9f5,
    bounceIntensity: 2.2,
    bounceDimIntensity: 1.1,
    wallFillColor: 0xff4fb5,
    wallFillIntensity: 3.1,
    wallFillDimIntensity: 1.3,
    hemiSkyColor: 0x3f4c8f,
    hemiGroundColor: 0x1a0e28,
    hemiIntensity: 0.56,
    hemiDimIntensity: 0.3,
    rimLeftColor: 0x2ae3f2,
    rimLeftIntensity: 3.4,
    rimRightColor: 0xff3fae,
    rimRightIntensity: 3.2,
    torchColor: 0x7ef2ff,
    torchIntensity: 2.3,
    guideTorchColor: 0x3ef0ff,
    guideTorchIntensity: 2.25,

    // Soft slate/blueprint paper with high-contrast dark navy ink for effortless readability
    paperBgCenter: '#e9f2f9',
    paperBgMid: '#dae8f3',
    paperBgEdge: '#bdd1e3',
    paperBorder: 'rgba(51, 225, 237, 0.5)',
    paperMarginLine: 'rgba(218, 46, 138, 0.32)',
    inkColor: '#0e172a',
    inkMuted: '#3b4e6b',
    inkAccent: '#c41d7f',
    highlightBg: 'rgba(51, 225, 237, 0.32)',
    toolbarBg: 'rgba(214, 232, 244, 0.94)',
    toolbarBorder: 'rgba(24, 92, 128, 0.28)',
    guideGlowRgb: '126, 242, 255',
    sheetDimAlpha: 0.16,
    photoFilterCss: 'contrast(1.16) saturate(1.25) hue-rotate(-14deg) brightness(0.96)',
    polaroidBg: '#eef6fc',
    tapeColor: 'rgba(62, 208, 224, 0.52)',

    hudBg: 'rgba(11, 15, 34, 0.8)',
    hudBorder: 'rgba(51, 225, 237, 0.42)',
    hudText: '#e6f7fc',
    hudMuted: '#8eb2c9',
    hudAccent: '#33e1ed',

    reverbDuration: 0.42,
    reverbDecay: 4.1,
    wetGain: 0.26,
    dryGain: 0.84,
  },

  mahogany: {
    id: 'mahogany',
    name: 'Classic Mahogany Study',
    shortName: 'Mahogany',
    tagline: 'Banker’s lamp & library warmth',
    swatch: '#5e2c1e',
    accentSwatch: '#d4a24c',
    isLight: false,

    backgroundHex: 0x140b07,
    fogHex: 0x1a0e09,
    fogDensity: 0.074,
    wallColorHex: 0x8f6b54,
    wainscotColorHex: 0x422015,
    ceilingColorHex: 0x24130d,
    floorColorHex: 0x6e442c,
    deskTopColorHex: 0x85432d,
    blotterColorHex: 0x2f1c14,
    shadeColorHex: 0x1f5c3e,
    bulbEmissiveHex: 0xffc66e,

    spotColor: 0xffcf88,
    spotIntensity: 15,
    spotDimIntensity: 8.5,
    bounceColor: 0xffb35c,
    bounceIntensity: 2.6,
    bounceDimIntensity: 1.3,
    wallFillColor: 0xd99e62,
    wallFillIntensity: 3.1,
    wallFillDimIntensity: 1.2,
    hemiSkyColor: 0x7c5a44,
    hemiGroundColor: 0x24120b,
    hemiIntensity: 0.48,
    hemiDimIntensity: 0.26,
    rimLeftColor: 0x2e8b57,
    rimLeftIntensity: 1.4,
    rimRightColor: 0xd99c4a,
    rimRightIntensity: 1.1,
    torchColor: 0xffd28a,
    torchIntensity: 2.1,
    guideTorchColor: 0xffc873,
    guideTorchIntensity: 1.9,

    paperBgCenter: '#f8efd8',
    paperBgMid: '#efe0bd',
    paperBgEdge: '#dac397',
    paperBorder: 'rgba(130, 88, 36, 0.55)',
    paperMarginLine: 'rgba(138, 44, 34, 0.3)',
    inkColor: '#261910',
    inkMuted: '#634630',
    inkAccent: '#8a2d24',
    highlightBg: 'rgba(220, 168, 72, 0.36)',
    toolbarBg: 'rgba(238, 222, 186, 0.94)',
    toolbarBorder: 'rgba(122, 82, 34, 0.3)',
    guideGlowRgb: '255, 219, 152',
    sheetDimAlpha: 0.2,
    photoFilterCss: 'sepia(0.36) contrast(1.14) saturate(1.12) brightness(0.95)',
    polaroidBg: '#f9f1de',
    tapeColor: 'rgba(212, 178, 118, 0.78)',

    hudBg: 'rgba(26, 15, 10, 0.8)',
    hudBorder: 'rgba(212, 162, 76, 0.42)',
    hudText: '#f5e8ce',
    hudMuted: '#c2a782',
    hudAccent: '#d4a24c',

    reverbDuration: 0.58,
    reverbDecay: 3.1,
    wetGain: 0.27,
    dryGain: 0.82,
  },

  daylight: {
    id: 'daylight',
    name: 'Daylight Minimalist Studio',
    shortName: 'Daylight',
    tagline: 'Morning window & crisp cotton',
    swatch: '#e8e4dc',
    accentSwatch: '#4c7065',
    isLight: true,

    backgroundHex: 0xd8dce0,
    fogHex: 0xdde1e4,
    fogDensity: 0.04,
    wallColorHex: 0xedeae3,
    wainscotColorHex: 0xcfc8bc,
    ceilingColorHex: 0xf4f2ed,
    floorColorHex: 0xdccbb4,
    deskTopColorHex: 0xe6d3b8,
    blotterColorHex: 0xd1cfc9,
    shadeColorHex: 0xe8e4dc,
    bulbEmissiveHex: 0xfff8eb,

    spotColor: 0xfffaf0,
    spotIntensity: 11.5,
    spotDimIntensity: 8.5,
    bounceColor: 0xfff8eb,
    bounceIntensity: 3.4,
    bounceDimIntensity: 2.2,
    wallFillColor: 0xe8f2fa,
    wallFillIntensity: 4.5,
    wallFillDimIntensity: 2.6,
    hemiSkyColor: 0xffffff,
    hemiGroundColor: 0xbcb3a4,
    hemiIntensity: 1.05,
    hemiDimIntensity: 0.72,
    rimLeftColor: 0xfff2db,
    rimLeftIntensity: 1.4,
    rimRightColor: 0xd5ebfa,
    rimRightIntensity: 1.8,
    torchColor: 0xfff2d8,
    torchIntensity: 0.9,
    guideTorchColor: 0xffe9bf,
    guideTorchIntensity: 0.95,

    paperBgCenter: '#ffffff',
    paperBgMid: '#f8f7f3',
    paperBgEdge: '#eae6dc',
    paperBorder: 'rgba(116, 114, 108, 0.35)',
    paperMarginLine: 'rgba(76, 112, 101, 0.28)',
    inkColor: '#1f2326',
    inkMuted: '#5e6469',
    inkAccent: '#3d6357',
    highlightBg: 'rgba(244, 214, 128, 0.42)',
    toolbarBg: 'rgba(245, 243, 238, 0.94)',
    toolbarBorder: 'rgba(120, 116, 108, 0.24)',
    guideGlowRgb: '255, 240, 204',
    sheetDimAlpha: 0.08,
    photoFilterCss: 'contrast(1.03) saturate(0.92) brightness(1.04) sepia(0.06)',
    polaroidBg: '#ffffff',
    tapeColor: 'rgba(214, 212, 204, 0.85)',

    hudBg: 'rgba(250, 248, 244, 0.84)',
    hudBorder: 'rgba(76, 112, 101, 0.35)',
    hudText: '#1f2326',
    hudMuted: '#5c6469',
    hudAccent: '#4c7065',

    reverbDuration: 0.28,
    reverbDecay: 5.2,
    wetGain: 0.12,
    dryGain: 0.92,
  },
};

export const THEME_LIST: ThemeConfig[] = THEME_IDS.map((id) => THEMES[id]);

export function isValidThemeId(id: unknown): id is ThemeId {
  return typeof id === 'string' && THEME_IDS.includes(id as ThemeId);
}

export function resolveTheme(id?: string | null): ThemeConfig {
  if (isValidThemeId(id)) return THEMES[id];
  return THEMES.wwii;
}
