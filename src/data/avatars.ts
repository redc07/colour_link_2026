import { AvatarId } from '../types/game';

export interface PixelAvatarDef {
  id: AvatarId;
  name: string;
  englishName: string;
  title: string;
  traitLabel: string;
  imageUrl: string;
  thinkingImageUrl: string;
  accentHex: string;
  bgHex: string;
  palette: Record<string, string>;
  /** 24 rows of 24 chars ('.' = transparent/bg) fallback sprite */
  defaultSprite: string[];
  /** Explicit thinking pose fallback sprite (24x24) */
  thinkingSprite: string[];
}

type FaceShape = 'STANDARD' | 'SLIM' | 'ROUND';
type HairStyle =
  | 'SWEPT_UP'
  | 'COMMA_BANGS'
  | 'CURTAIN_PART'
  | 'SPIKY_FRONT'
  | 'NEAT_BANGS'
  | 'VOLUME_SIDE'
  | 'SHORT_TECH'
  | 'WAVY_PART'
  | 'LONG_VIOLET_TIARA'
  | 'BEANIE'
  | 'SOFT_PART'
  | 'CYAN_STREAK'
  | 'FIERY_BOB'
  | 'SHOULDER_WAVY'
  | 'LONG_WAVY_CHESTNUT'
  | 'PARIS_BERET';

type GlassesStyle =
  | 'NONE'
  | 'GOLD_WIRE'
  | 'ROUND_SILVER'
  | 'THICK_DARK'
  | 'SUNGLASSES'
  | 'TITANIUM_SQ'
  | 'BOLD_BLACK';

type MouthStyle = 'SMIRK' | 'CALM' | 'SMILE' | 'CHIC';
type OutfitStyle =
  | 'SUIT_TIE'
  | 'TURTLENECK_COAT'
  | 'CARDIGAN_SHIRT'
  | 'TECH_BLAZER'
  | 'CAMEL_COAT'
  | 'GOTHIC_RIBBON'
  | 'HOODIE_CHAIN'
  | 'STREET_JACKET'
  | 'MUSTARD_BLAZER'
  | 'VINTAGE_SCARF'
  | 'TWEED_BOW'
  | 'PARIS_KNIT';

type PropStyle =
  | 'CROWN_PIECE'
  | 'SILVER_PIECE'
  | 'DIAMOND_S2'
  | 'ACE_CARD'
  | 'MATH_PI'
  | 'POKER_CHIP'
  | 'CODE_NODE'
  | 'POCKET_WATCH'
  | 'AMETHYST_SPARK'
  | 'GOLD_VINYL'
  | 'DICE_SIX'
  | 'MAGNIFIER'
  | 'STUDIO_MIC'
  | 'AMBER_BADGE'
  | 'CHALK_STAR'
  | 'MUSIC_NOTE';

interface PortraitSpec {
  faceShape?: FaceShape;
  hair: HairStyle;
  glasses?: GlassesStyle;
  mouth?: MouthStyle;
  outfit: OutfitStyle;
  prop: PropStyle;
  blush?: boolean;
  beard?: boolean;
  earrings?: 'NONE' | 'PEARL' | 'SILVER_HOOP';
  bigEyes?: boolean;
}

function createGrid(): string[][] {
  return Array.from({ length: 24 }, () => Array(24).fill('.'));
}

function setPx(g: string[][], x: number, y: number, ch: string) {
  if (x >= 0 && x < 24 && y >= 0 && y < 24) {
    g[y][x] = ch;
  }
}

function fillRect(g: string[][], x1: number, y1: number, x2: number, y2: number, ch: string) {
  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++) {
      setPx(g, x, y, ch);
    }
  }
}

function drawProp(g: string[][], prop: PropStyle) {
  switch (prop) {
    case 'CROWN_PIECE':
      // Mini golden 3-point crown in top-left corner (x:1..5, y:1..4)
      setPx(g, 1, 1, 'K');
      setPx(g, 3, 1, 'K');
      setPx(g, 5, 1, 'K');
      fillRect(g, 1, 2, 5, 3, 'K');
      setPx(g, 2, 2, 'k');
      setPx(g, 4, 2, 'k');
      fillRect(g, 1, 4, 5, 4, 'k');
      break;
    case 'SILVER_PIECE':
      // Faceted S1 Piece diamond in top-left (x:1..5, y:1..5)
      setPx(g, 3, 1, 'K');
      fillRect(g, 2, 2, 4, 2, 'K');
      fillRect(g, 1, 3, 5, 3, 'K');
      fillRect(g, 2, 4, 4, 4, 'k');
      setPx(g, 3, 5, 'k');
      setPx(g, 3, 3, 'W');
      break;
    case 'DIAMOND_S2':
      // Sleek S2 sapphire double-diamond in top-left
      setPx(g, 3, 1, 'K');
      setPx(g, 2, 2, 'K');
      setPx(g, 4, 2, 'K');
      setPx(g, 1, 3, 'K');
      setPx(g, 3, 3, 'W');
      setPx(g, 5, 3, 'K');
      setPx(g, 2, 4, 'k');
      setPx(g, 4, 4, 'k');
      setPx(g, 3, 5, 'k');
      break;
    case 'ACE_CARD':
      // Crisp pixel Ace playing card in bottom-right (x:19..22, y:17..22)
      fillRect(g, 19, 17, 22, 22, 'W');
      setPx(g, 20, 18, 'K');
      setPx(g, 20, 19, 'K');
      setPx(g, 21, 19, 'K');
      setPx(g, 21, 20, 'K');
      setPx(g, 21, 21, 'k');
      break;
    case 'MATH_PI':
      // Glowing emerald π symbol in top-left (x:1..5, y:2..5)
      fillRect(g, 1, 2, 5, 2, 'K');
      fillRect(g, 2, 3, 2, 5, 'K');
      fillRect(g, 4, 3, 4, 5, 'K');
      setPx(g, 5, 5, 'k');
      break;
    case 'POKER_CHIP':
      // Stacked casino poker chip in bottom-right (x:18..22, y:18..22)
      fillRect(g, 19, 18, 21, 18, 'K');
      fillRect(g, 18, 19, 22, 21, 'K');
      fillRect(g, 19, 22, 21, 22, 'k');
      setPx(g, 20, 18, 'W');
      setPx(g, 18, 20, 'W');
      setPx(g, 22, 20, 'W');
      setPx(g, 20, 22, 'W');
      setPx(g, 20, 20, 'W');
      break;
    case 'CODE_NODE':
      // Glowing cyan </> bracket in top-left (x:1..5, y:2..5)
      setPx(g, 2, 2, 'K');
      setPx(g, 1, 3, 'K');
      setPx(g, 2, 4, 'K');
      setPx(g, 4, 2, 'K');
      setPx(g, 5, 3, 'K');
      setPx(g, 4, 4, 'K');
      setPx(g, 3, 3, 'W');
      break;
    case 'POCKET_WATCH':
      // Antique gold pocket watch in bottom-right (x:19..22, y:18..22)
      fillRect(g, 20, 17, 21, 17, 'K');
      fillRect(g, 19, 18, 22, 22, 'K');
      fillRect(g, 20, 19, 21, 21, 'W');
      setPx(g, 20, 20, 'k');
      setPx(g, 21, 20, 'k');
      break;
    case 'AMETHYST_SPARK':
      // Shimmering 4-point violet star in top-left
      setPx(g, 3, 1, 'K');
      setPx(g, 3, 2, 'W');
      setPx(g, 1, 3, 'K');
      setPx(g, 2, 3, 'W');
      setPx(g, 3, 3, 'W');
      setPx(g, 4, 3, 'W');
      setPx(g, 5, 3, 'K');
      setPx(g, 3, 4, 'W');
      setPx(g, 3, 5, 'K');
      break;
    case 'GOLD_VINYL':
      // Gold disc / hip-hop glint in top-left
      fillRect(g, 2, 1, 4, 5, 'K');
      fillRect(g, 1, 2, 5, 4, 'K');
      setPx(g, 3, 3, 'k');
      setPx(g, 2, 2, 'W');
      break;
    case 'DICE_SIX':
      // Crisp 6-sided board game die in bottom-right (x:18..22, y:18..22)
      fillRect(g, 18, 18, 22, 22, 'W');
      setPx(g, 19, 19, 'k');
      setPx(g, 21, 19, 'k');
      setPx(g, 19, 20, 'k');
      setPx(g, 21, 20, 'k');
      setPx(g, 19, 21, 'k');
      setPx(g, 21, 21, 'k');
      break;
    case 'MAGNIFIER':
      // Detective magnifying glass in bottom-right (x:18..22, y:17..22)
      fillRect(g, 19, 17, 21, 17, 'K');
      fillRect(g, 18, 18, 22, 20, 'K');
      fillRect(g, 19, 18, 21, 20, 'W');
      setPx(g, 20, 19, 'k');
      setPx(g, 21, 21, 'K');
      setPx(g, 22, 22, 'K');
      break;
    case 'STUDIO_MIC':
      // Sleek broadcast studio mic in bottom-right (x:19..22, y:17..22)
      fillRect(g, 20, 17, 21, 19, 'W');
      setPx(g, 20, 18, 'k');
      fillRect(g, 19, 19, 22, 20, 'K');
      fillRect(g, 20, 21, 21, 22, 'k');
      break;
    case 'AMBER_BADGE':
      // Warm amber hip-hop medallion star in top-left
      setPx(g, 3, 1, 'K');
      fillRect(g, 2, 2, 4, 4, 'K');
      setPx(g, 1, 3, 'K');
      setPx(g, 5, 3, 'K');
      setPx(g, 3, 5, 'K');
      setPx(g, 3, 3, 'W');
      break;
    case 'CHALK_STAR':
      // Bright lecture star sparkle in top-left
      setPx(g, 3, 1, 'W');
      setPx(g, 3, 2, 'K');
      fillRect(g, 1, 3, 5, 3, 'K');
      setPx(g, 3, 3, 'W');
      setPx(g, 3, 4, 'K');
      setPx(g, 3, 5, 'W');
      break;
    case 'MUSIC_NOTE':
      // Crisp golden eighth note ♪ in bottom-right (x:19..22, y:17..22)
      fillRect(g, 20, 17, 22, 18, 'K');
      fillRect(g, 20, 18, 20, 21, 'K');
      fillRect(g, 19, 20, 20, 22, 'K');
      setPx(g, 19, 21, 'W');
      break;
  }
}

function build24Portrait(spec: PortraitSpec): {
  defaultSprite: string[];
  thinkingSprite: string[];
} {
  const render = (thinking: boolean): string[] => {
    const g = createGrid();
    const shape = spec.faceShape ?? 'STANDARD';
    const leftX = shape === 'ROUND' ? 5 : shape === 'SLIM' ? 7 : 6;
    const rightX = shape === 'ROUND' ? 18 : shape === 'SLIM' ? 16 : 17;

    // 1. Back long hair layer (behind shoulders & neck)
    if (
      spec.hair === 'LONG_VIOLET_TIARA' ||
      spec.hair === 'LONG_WAVY_CHESTNUT' ||
      spec.hair === 'SHOULDER_WAVY' ||
      spec.hair === 'PARIS_BERET'
    ) {
      const bottomY = spec.hair === 'SHOULDER_WAVY' || spec.hair === 'PARIS_BERET' ? 22 : 23;
      fillRect(g, 4, 7, 19, bottomY, 'H');
      // Wavy hair highlight streaks along outer edges
      for (let y = 9; y <= bottomY - 1; y += 3) {
        setPx(g, 5, y, 'h');
        setPx(g, 18, y, 'h');
      }
      if (spec.hair === 'SHOULDER_WAVY') {
        // Taper outer shoulders slightly for natural Nucksal wavy silhouette
        setPx(g, 4, 21, '.');
        setPx(g, 4, 22, '.');
        setPx(g, 19, 21, '.');
        setPx(g, 19, 22, '.');
      }
    } else if (spec.hair === 'FIERY_BOB') {
      // Bright fiery-red chin-length bob framing face cleanly
      fillRect(g, 4, 6, 19, 17, 'H');
      setPx(g, 4, 17, '.');
      setPx(g, 19, 17, '.');
      setPx(g, 5, 10, 'h');
      setPx(g, 18, 10, 'h');
      setPx(g, 5, 14, 'h');
      setPx(g, 18, 14, 'h');
    }

    // 2. Neck & Shoulders / Outfit (y: 16..23)
    fillRect(g, 10, 16, 13, 18, 'S');
    fillRect(g, 10, 16, 13, 16, 's'); // chin shadow on neck

    // Base torso shoulders
    const shoulderLeft = shape === 'ROUND' ? 2 : 3;
    const shoulderRight = shape === 'ROUND' ? 21 : 20;
    fillRect(g, shoulderLeft + 1, 18, shoulderRight - 1, 18, 'O');
    fillRect(g, shoulderLeft, 19, shoulderRight, 23, 'O');

    // Subtle shoulder shading
    fillRect(g, shoulderLeft, 20, shoulderLeft + 1, 23, 'o');
    fillRect(g, shoulderRight - 1, 20, shoulderRight, 23, 'o');

    // Outfit bespoke details
    switch (spec.outfit) {
      case 'SUIT_TIE':
        // Crisp white V-shirt + power tie + lapel shadows
        fillRect(g, 9, 18, 14, 19, 'C');
        fillRect(g, 10, 20, 13, 22, 'C');
        fillRect(g, 11, 23, 12, 23, 'C');
        // Tie
        fillRect(g, 11, 19, 12, 23, 'A');
        // Suit lapels
        setPx(g, 8, 18, 'o');
        setPx(g, 15, 18, 'o');
        setPx(g, 9, 20, 'o');
        setPx(g, 14, 20, 'o');
        setPx(g, 10, 22, 'o');
        setPx(g, 13, 22, 'o');
        break;
      case 'TURTLENECK_COAT':
        // Sleek high-neck black turtleneck + structured overcoat lapels
        fillRect(g, 9, 16, 14, 23, 'C');
        fillRect(g, 9, 17, 14, 17, 'A'); // subtle collar sheen rib
        setPx(g, 8, 18, 'o');
        setPx(g, 15, 18, 'o');
        setPx(g, 8, 19, 'o');
        setPx(g, 15, 19, 'o');
        setPx(g, 7, 21, 'o');
        setPx(g, 16, 21, 'o');
        break;
      case 'CARDIGAN_SHIRT':
        // Collegiate cardigan over collared white shirt + slim tie
        fillRect(g, 9, 18, 14, 19, 'C');
        fillRect(g, 10, 20, 13, 23, 'C');
        fillRect(g, 11, 20, 12, 23, 'A');
        setPx(g, 8, 19, 'o');
        setPx(g, 15, 19, 'o');
        setPx(g, 9, 21, 'o');
        setPx(g, 14, 21, 'o');
        break;
      case 'TECH_BLAZER':
        // Tech blazer with sharp cyan trim + light shirt
        fillRect(g, 9, 18, 14, 23, 'C');
        fillRect(g, 11, 20, 12, 23, 'A');
        fillRect(g, 8, 18, 8, 22, 'o');
        fillRect(g, 15, 18, 15, 22, 'o');
        setPx(g, 7, 20, 'A');
        setPx(g, 16, 20, 'A');
        break;
      case 'CAMEL_COAT':
        // Warm camel cashmere coat over cream turtleneck
        fillRect(g, 9, 17, 14, 23, 'C');
        fillRect(g, 7, 18, 8, 23, 'o');
        fillRect(g, 15, 18, 16, 23, 'o');
        setPx(g, 8, 20, 'A');
        setPx(g, 15, 20, 'A');
        break;
      case 'GOTHIC_RIBBON':
        // Royal plum blouse with bright collar & ribbon bow
        fillRect(g, 9, 18, 14, 20, 'C');
        fillRect(g, 10, 19, 13, 20, 'A');
        setPx(g, 11, 21, 'A');
        setPx(g, 12, 21, 'A');
        setPx(g, 10, 22, 'A');
        setPx(g, 13, 22, 'A');
        break;
      case 'HOODIE_CHAIN':
        // Streetwear hoodie + gleaming gold hip-hop chain!
        fillRect(g, 8, 18, 15, 19, 'o');
        // Gold chain V-curve across chest
        setPx(g, 8, 19, 'C');
        setPx(g, 9, 20, 'C');
        setPx(g, 10, 21, 'C');
        fillRect(g, 11, 21, 12, 22, 'C');
        setPx(g, 13, 21, 'C');
        setPx(g, 14, 20, 'C');
        setPx(g, 15, 19, 'C');
        // Hoodie drawstrings
        fillRect(g, 9, 22, 9, 23, 'A');
        fillRect(g, 14, 22, 14, 23, 'A');
        break;
      case 'STREET_JACKET':
        // Vibrant orange jacket with crisp white inner tee & accent stripes
        fillRect(g, 9, 18, 14, 23, 'C');
        fillRect(g, 8, 18, 8, 23, 'A');
        fillRect(g, 15, 18, 15, 23, 'A');
        break;
      case 'MUSTARD_BLAZER':
        // Bright mustard blazer over clean white tee
        fillRect(g, 9, 18, 14, 23, 'C');
        setPx(g, 8, 18, 'o');
        setPx(g, 15, 18, 'o');
        setPx(g, 8, 20, 'A');
        setPx(g, 15, 20, 'A');
        break;
      case 'VINTAGE_SCARF':
        // Earth-tone jacket with warm patterned collar/scarf
        fillRect(g, 8, 18, 15, 20, 'C');
        fillRect(g, 9, 19, 14, 19, 'A');
        fillRect(g, 10, 20, 13, 23, 'A');
        setPx(g, 11, 21, 'C');
        setPx(g, 12, 22, 'C');
        break;
      case 'TWEED_BOW':
        // Ivory-pearl tweed jacket with sky-blue silk bow
        fillRect(g, 9, 18, 14, 20, 'C');
        fillRect(g, 10, 19, 13, 20, 'A');
        setPx(g, 11, 21, 'A');
        setPx(g, 12, 21, 'A');
        setPx(g, 7, 21, 'o');
        setPx(g, 16, 21, 'o');
        break;
      case 'PARIS_KNIT':
        // Emerald Parisian knit top with cream scalloped collar & burgundy trim
        fillRect(g, 9, 18, 14, 19, 'C');
        fillRect(g, 10, 20, 13, 20, 'C');
        setPx(g, 11, 21, 'C');
        setPx(g, 12, 21, 'C');
        setPx(g, 11, 23, 'C');
        setPx(g, 12, 23, 'C');
        break;
    }

    // Re-layer front long hair locks gently over outer shoulders
    if (spec.hair === 'LONG_VIOLET_TIARA' || spec.hair === 'LONG_WAVY_CHESTNUT') {
      fillRect(g, 5, 16, 6, 23, 'H');
      fillRect(g, 17, 16, 18, 23, 'H');
      setPx(g, 5, 19, 'h');
      setPx(g, 18, 20, 'h');
    } else if (spec.hair === 'SHOULDER_WAVY' || spec.hair === 'PARIS_BERET') {
      fillRect(g, 5, 15, 6, 21, 'H');
      fillRect(g, 17, 15, 18, 21, 'H');
      setPx(g, 5, 18, 'h');
      setPx(g, 18, 18, 'h');
    }

    // 3. Head & Ears (y: 5..16)
    fillRect(g, leftX, 6, rightX, 14, 'S');
    fillRect(g, leftX + 1, 5, rightX - 1, 5, 'S');
    fillRect(g, leftX + 1, 15, rightX - 1, 15, 'S');
    fillRect(g, leftX + 2, 16, rightX - 2, 16, 's'); // chin edge

    // Subtle cheek/jaw shading
    fillRect(g, leftX, 12, leftX, 14, 's');
    fillRect(g, rightX, 12, rightX, 14, 's');
    setPx(g, leftX + 1, 15, 's');
    setPx(g, rightX - 1, 15, 's');

    // Ears (only if not fully covered by long hair)
    const hideEars =
      spec.hair === 'LONG_VIOLET_TIARA' ||
      spec.hair === 'LONG_WAVY_CHESTNUT' ||
      spec.hair === 'SHOULDER_WAVY' ||
      spec.hair === 'FIERY_BOB' ||
      spec.hair === 'PARIS_BERET';
    if (!hideEars) {
      setPx(g, leftX - 1, 10, 'S');
      setPx(g, leftX - 1, 11, 's');
      setPx(g, rightX + 1, 10, 'S');
      setPx(g, rightX + 1, 11, 's');
    }

    // Earrings
    if (spec.earrings === 'PEARL') {
      setPx(g, leftX, 12, 'W');
      setPx(g, leftX, 13, 'W');
      setPx(g, rightX, 12, 'W');
      setPx(g, rightX, 13, 'W');
    } else if (spec.earrings === 'SILVER_HOOP') {
      setPx(g, leftX - 1, 12, 'W');
      setPx(g, rightX + 1, 12, 'W');
    }

    // 4. Eyes & Eyebrows
    if (thinking) {
      // Furrowed focused brows + upward-right calculating gaze
      fillRect(g, 8, 8, 10, 8, 'H');
      setPx(g, 10, 9, 'H'); // furrowed inner brow
      fillRect(g, 13, 8, 15, 8, 'H');
      setPx(g, 13, 9, 'H');

      if (spec.bigEyes) {
        fillRect(g, 8, 10, 10, 11, 'E');
        fillRect(g, 13, 10, 15, 11, 'E');
        fillRect(g, 9, 10, 10, 11, 'P');
        fillRect(g, 14, 10, 15, 11, 'P');
        setPx(g, 9, 10, 'W');
        setPx(g, 14, 10, 'W');
      } else {
        setPx(g, 8, 10, 'E');
        setPx(g, 9, 10, 'P');
        setPx(g, 10, 10, 'P');
        setPx(g, 13, 10, 'E');
        setPx(g, 14, 10, 'P');
        setPx(g, 15, 10, 'P');
      }
    } else {
      // Normal charismatic brows & eyes
      fillRect(g, 8, 8, 10, 8, 'H');
      fillRect(g, 13, 8, 15, 8, 'H');

      if (spec.bigEyes) {
        fillRect(g, 8, 10, 10, 11, 'E');
        fillRect(g, 13, 10, 15, 11, 'E');
        fillRect(g, 9, 10, 10, 11, 'P');
        fillRect(g, 13, 10, 14, 11, 'P');
        setPx(g, 9, 10, 'W');
        setPx(g, 13, 10, 'W');
      } else {
        setPx(g, 8, 10, 'E');
        setPx(g, 9, 10, 'P');
        setPx(g, 10, 10, 'E');
        setPx(g, 13, 10, 'E');
        setPx(g, 14, 10, 'P');
        setPx(g, 15, 10, 'E');
        // Subtle lower lash/lid depth
        setPx(g, 9, 11, 's');
        setPx(g, 14, 11, 's');
      }
    }

    // Subtle nose highlight/shadow
    setPx(g, 12, 12, 's');

    // Rosy cheek blush
    if (spec.blush) {
      setPx(g, 7, 12, 'B');
      setPx(g, 8, 12, 'B');
      setPx(g, 15, 12, 'B');
      setPx(g, 16, 12, 'B');
    }

    // 5. Mouth & Beard
    if (thinking) {
      // Concentrated tight thinking mouth
      fillRect(g, 10, 14, 13, 14, 'M');
    } else {
      switch (spec.mouth ?? 'CALM') {
        case 'SMIRK':
          fillRect(g, 10, 14, 13, 14, 'M');
          setPx(g, 14, 13, 'M');
          break;
        case 'SMILE':
          setPx(g, 9, 13, 'M');
          fillRect(g, 10, 14, 13, 14, 'M');
          setPx(g, 14, 13, 'M');
          setPx(g, 11, 13, 'W');
          setPx(g, 12, 13, 'W');
          break;
        case 'CHIC':
          fillRect(g, 10, 14, 13, 14, 'M');
          setPx(g, 11, 13, 'M');
          setPx(g, 12, 13, 'M');
          break;
        case 'CALM':
        default:
          fillRect(g, 10, 14, 13, 14, 'M');
          break;
      }
    }

    if (spec.beard) {
      // Nucksal's signature trimmed mustache + chin goatee
      fillRect(g, 9, 13, 14, 13, 'H');
      setPx(g, 9, 14, 'H');
      setPx(g, 14, 14, 'H');
      fillRect(g, 10, 15, 13, 16, 'H');
    }

    // 6. Front Hairstyles & Headgear (y: 1..10)
    switch (spec.hair) {
      case 'SWEPT_UP':
        // Jang Dong-min sharp swept-up hair
        fillRect(g, 8, 2, 16, 3, 'H');
        fillRect(g, 6, 4, 17, 6, 'H');
        fillRect(g, 6, 6, 7, 8, 'H');
        fillRect(g, 16, 6, 17, 8, 'H');
        setPx(g, 9, 3, 'h');
        setPx(g, 11, 3, 'h');
        setPx(g, 14, 4, 'h');
        setPx(g, 8, 5, 'h');
        break;
      case 'COMMA_BANGS':
        // Ha Seok-jin iconic Korean actor comma bangs
        fillRect(g, 7, 2, 16, 3, 'H');
        fillRect(g, 6, 4, 17, 6, 'H');
        fillRect(g, 6, 6, 9, 7, 'H');
        setPx(g, 9, 8, 'H'); // curved comma bang tip!
        setPx(g, 8, 7, 'H');
        fillRect(g, 14, 6, 17, 7, 'H');
        setPx(g, 6, 8, 'H');
        setPx(g, 17, 8, 'H');
        fillRect(g, 9, 3, 13, 3, 'h');
        setPx(g, 14, 4, 'h');
        break;
      case 'CURTAIN_PART':
        // Jung Hyun-gyu sleek middle-parted curtain hair
        fillRect(g, 7, 2, 16, 3, 'H');
        fillRect(g, 6, 4, 17, 6, 'H');
        // Distinct center part gap at x=11..12
        setPx(g, 11, 6, 'S');
        setPx(g, 12, 6, 'S');
        fillRect(g, 6, 6, 10, 7, 'H');
        fillRect(g, 13, 6, 17, 7, 'H');
        setPx(g, 6, 8, 'H');
        setPx(g, 7, 8, 'H');
        setPx(g, 16, 8, 'H');
        setPx(g, 17, 8, 'H');
        fillRect(g, 8, 4, 10, 4, 'h');
        fillRect(g, 14, 4, 16, 4, 'h');
        break;
      case 'SPIKY_FRONT':
        // Hong Jin-ho textured spiked front hair
        setPx(g, 9, 1, 'H');
        setPx(g, 12, 1, 'H');
        setPx(g, 15, 2, 'H');
        fillRect(g, 7, 2, 16, 4, 'H');
        fillRect(g, 6, 4, 17, 6, 'H');
        setPx(g, 6, 7, 'H');
        setPx(g, 17, 7, 'H');
        setPx(g, 9, 3, 'h');
        setPx(g, 12, 3, 'h');
        setPx(g, 14, 4, 'h');
        break;
      case 'NEAT_BANGS':
        // Oh Hyun-min neat straight collegiate bangs
        fillRect(g, 7, 2, 16, 3, 'H');
        fillRect(g, 6, 4, 17, 7, 'H');
        setPx(g, 6, 8, 'H');
        setPx(g, 17, 8, 'H');
        fillRect(g, 8, 4, 15, 4, 'h');
        break;
      case 'VOLUME_SIDE':
        // Kim Dong-jae voluminous styled side-part
        fillRect(g, 6, 2, 16, 3, 'H');
        fillRect(g, 5, 4, 17, 6, 'H');
        fillRect(g, 5, 6, 8, 8, 'H');
        fillRect(g, 16, 6, 17, 8, 'H');
        fillRect(g, 7, 3, 12, 3, 'h');
        setPx(g, 6, 5, 'h');
        break;
      case 'SHORT_TECH':
        // Hyun Kyung-ryeol crisp short academic hair
        fillRect(g, 7, 3, 16, 4, 'H');
        fillRect(g, 6, 4, 17, 6, 'H');
        setPx(g, 6, 7, 'H');
        setPx(g, 17, 7, 'H');
        fillRect(g, 9, 4, 13, 4, 'h');
        break;
      case 'WAVY_PART':
        // John Park warm wavy parted hair
        fillRect(g, 7, 2, 16, 3, 'H');
        fillRect(g, 6, 4, 17, 6, 'H');
        fillRect(g, 6, 6, 9, 7, 'H');
        fillRect(g, 15, 6, 17, 7, 'H');
        setPx(g, 6, 8, 'H');
        setPx(g, 17, 8, 'H');
        setPx(g, 8, 3, 'h');
        setPx(g, 11, 3, 'h');
        setPx(g, 14, 3, 'h');
        break;
      case 'LONG_VIOLET_TIARA':
        // Yurisa flowing violet hair + twin side locks + mini silver tiara
        fillRect(g, 6, 3, 17, 6, 'H');
        fillRect(g, 5, 5, 18, 7, 'H');
        setPx(g, 10, 7, 'S');
        setPx(g, 13, 7, 'S');
        fillRect(g, 5, 8, 6, 15, 'H');
        fillRect(g, 17, 8, 18, 15, 'H');
        fillRect(g, 8, 4, 15, 4, 'h');
        // Mini silver tiara/hairpin crown on top!
        fillRect(g, 9, 2, 14, 2, 'W');
        setPx(g, 10, 1, 'W');
        setPx(g, 12, 1, 'A');
        setPx(g, 13, 1, 'W');
        break;
      case 'BEANIE':
        // XITSUH signature black ribbed knitted beanie hat!
        fillRect(g, 8, 1, 15, 2, 'H');
        fillRect(g, 6, 3, 17, 5, 'H');
        fillRect(g, 5, 5, 18, 7, 'h'); // folded ribbed cuff!
        setPx(g, 7, 6, 'H');
        setPx(g, 10, 6, 'H');
        setPx(g, 13, 6, 'H');
        setPx(g, 16, 6, 'H');
        // Tiny woven logo tab on beanie cuff
        fillRect(g, 14, 6, 15, 6, 'C');
        break;
      case 'SOFT_PART':
        // Jung Won-young soft textured hair
        fillRect(g, 7, 2, 16, 3, 'H');
        fillRect(g, 6, 4, 17, 7, 'H');
        setPx(g, 11, 7, 'S');
        setPx(g, 6, 8, 'H');
        setPx(g, 17, 8, 'H');
        fillRect(g, 8, 4, 14, 4, 'h');
        break;
      case 'CYAN_STREAK':
        // Shindong stylish voluminous hair with unmistakable bright cyan dyed streaks!
        fillRect(g, 6, 2, 17, 3, 'H');
        fillRect(g, 5, 4, 18, 6, 'H');
        fillRect(g, 5, 6, 7, 8, 'H');
        fillRect(g, 16, 6, 18, 8, 'H');
        // Vibrant cyan dyed streaks
        fillRect(g, 8, 3, 10, 5, 'h');
        fillRect(g, 13, 4, 15, 6, 'h');
        setPx(g, 7, 5, 'h');
        break;
      case 'FIERY_BOB':
        // JaeJae unmistakable fiery-red bob hair
        fillRect(g, 6, 2, 17, 3, 'H');
        fillRect(g, 5, 4, 18, 7, 'H');
        setPx(g, 10, 7, 'S');
        setPx(g, 13, 7, 'S');
        fillRect(g, 5, 8, 6, 15, 'H');
        fillRect(g, 17, 8, 18, 15, 'H');
        fillRect(g, 8, 3, 14, 4, 'h');
        break;
      case 'SHOULDER_WAVY':
        // Nucksal unmistakable center-parted wavy long hair
        fillRect(g, 6, 2, 17, 4, 'H');
        fillRect(g, 5, 4, 18, 6, 'H');
        // Clear center part showing forehead
        fillRect(g, 11, 5, 12, 7, 'S');
        fillRect(g, 5, 7, 6, 15, 'H');
        fillRect(g, 17, 7, 18, 15, 'H');
        fillRect(g, 7, 3, 10, 3, 'h');
        fillRect(g, 13, 3, 16, 3, 'h');
        break;
      case 'LONG_WAVY_CHESTNUT':
        // Lee Do graceful chestnut long hair with airy bangs
        fillRect(g, 6, 2, 17, 4, 'H');
        fillRect(g, 5, 4, 18, 6, 'H');
        // Airy see-through bangs
        setPx(g, 8, 7, 'H');
        setPx(g, 11, 7, 'H');
        setPx(g, 15, 7, 'H');
        fillRect(g, 5, 7, 6, 15, 'H');
        fillRect(g, 17, 7, 18, 15, 'H');
        fillRect(g, 8, 3, 15, 4, 'h');
        break;
      case 'PARIS_BERET':
        // Stella Jang signature tilted burgundy French beret + dark wavy hair!
        fillRect(g, 5, 5, 18, 7, 'H');
        fillRect(g, 5, 7, 6, 15, 'H');
        fillRect(g, 17, 7, 18, 15, 'H');
        // Tilted burgundy beret (y: 1..5)
        fillRect(g, 7, 1, 16, 2, 'A');
        fillRect(g, 5, 2, 18, 4, 'A');
        fillRect(g, 6, 5, 17, 5, 'A');
        setPx(g, 11, 0, 'A'); // beret stem nub!
        fillRect(g, 8, 2, 14, 2, 'K'); // subtle highlight sheen on beret
        break;
    }

    // 7. Glasses (drawn cleanly over eyes)
    const glasses = spec.glasses ?? 'NONE';
    if (glasses !== 'NONE') {
      if (glasses === 'SUNGLASSES') {
        // Bold dark hip-hop sunglasses
        fillRect(g, 6, 9, 11, 11, 'G');
        fillRect(g, 12, 10, 12, 10, 'G');
        fillRect(g, 13, 9, 17, 11, 'G');
        // Crisp diagonal white specular gleam
        setPx(g, 7, 10, 'W');
        setPx(g, 8, 9, 'W');
        setPx(g, 14, 10, 'W');
        setPx(g, 15, 9, 'W');
      } else {
        // Framed optical glasses (wire, round, thick dark, titanium)
        // Left frame
        fillRect(g, 7, 9, 11, 9, 'G');
        fillRect(g, 7, 12, 11, 12, 'G');
        fillRect(g, 7, 9, 7, 12, 'G');
        fillRect(g, 11, 9, 11, 12, 'G');
        // Bridge
        setPx(g, 12, 10, 'G');
        // Right frame
        fillRect(g, 13, 9, 17, 9, 'G');
        fillRect(g, 13, 12, 17, 12, 'G');
        fillRect(g, 13, 9, 13, 12, 'G');
        fillRect(g, 17, 9, 17, 12, 'G');
        // Corner softening for round glasses
        if (glasses === 'ROUND_SILVER') {
          setPx(g, 7, 9, 'S');
          setPx(g, 11, 9, 'S');
          setPx(g, 7, 12, 'S');
          setPx(g, 11, 12, 'S');
          setPx(g, 13, 9, 'S');
          setPx(g, 17, 9, 'S');
          setPx(g, 13, 12, 'S');
          setPx(g, 17, 12, 'S');
        }
        // Subtle lens glint when thinking!
        if (thinking) {
          setPx(g, 8, 10, 'W');
          setPx(g, 14, 10, 'W');
        }
      }
    }

    // 8. Thinking Pose Hand (adjusting glasses or resting on chin!)
    if (thinking) {
      if (glasses !== 'NONE') {
        // Iconic "pushing up glasses" calculating pose on right temple!
        fillRect(g, 17, 11, 19, 13, 'S');
        setPx(g, 17, 11, 's');
        fillRect(g, 18, 14, 20, 17, 'S');
        fillRect(g, 18, 18, 21, 22, 'O');
      } else {
        // Classic strategist hand resting on chin!
        fillRect(g, 7, 15, 11, 16, 'S');
        fillRect(g, 7, 17, 10, 18, 'S');
        setPx(g, 10, 15, 's');
        fillRect(g, 6, 19, 9, 22, 'O');
      }
    }

    // 9. Bespoke Character Signature Prop
    drawProp(g, spec.prop);

    return g.map((row) => row.join(''));
  };

  return {
    defaultSprite: render(false),
    thinkingSprite: render(true),
  };
}

const RAW_DEVILS_PLAN_3_AVATARS: Array<Omit<PixelAvatarDef, 'imageUrl' | 'thinkingImageUrl'>> = [
  {
    id: 'jang-dong-min',
    name: '张东民',
    englishName: 'Jang Dong-min',
    title: '生存五冠王',
    traitLabel: '生存王者 · 政治博弈',
    accentHex: '#F59E0B',
    bgHex: '#1D1812',
    palette: {
      H: '#1A1C24',
      h: '#3B4254',
      S: '#F1BE9B',
      s: '#CF936C',
      E: '#FFFFFF',
      P: '#0F172A',
      W: '#FFFDF5',
      M: '#99473B',
      G: '#FBBF24',
      O: '#252B3B',
      o: '#161A26',
      C: '#F8FAFC',
      A: '#DC2626',
      K: '#FBBF24',
      k: '#B45309',
    },
    ...build24Portrait({
      hair: 'SWEPT_UP',
      glasses: 'GOLD_WIRE',
      mouth: 'SMIRK',
      outfit: 'SUIT_TIE',
      prop: 'CROWN_PIECE',
    }),
  },
  {
    id: 'ha-seok-jin',
    name: '河锡辰',
    englishName: 'Ha Seok-jin',
    title: 'S1 初代魔王冠军',
    traitLabel: 'S1 冠军 · 工大男神',
    accentHex: '#38BDF8',
    bgHex: '#121E2F',
    palette: {
      H: '#161A22',
      h: '#334155',
      S: '#F6CBB0',
      s: '#D8A07E',
      E: '#FFFFFF',
      P: '#0F172A',
      W: '#F0F9FF',
      M: '#B0574B',
      O: '#1E3A5F',
      o: '#10243E',
      C: '#F8FAFC',
      A: '#38BDF8',
      K: '#7DD3FC',
      k: '#0284C7',
    },
    ...build24Portrait({
      hair: 'COMMA_BANGS',
      mouth: 'CALM',
      outfit: 'SUIT_TIE',
      prop: 'SILVER_PIECE',
    }),
  },
  {
    id: 'jung-hyun-gyu',
    name: '郑泫揆',
    englishName: 'Jung Hyun-gyu',
    title: 'S2 卫冕冠军',
    traitLabel: 'S2 冠军 · 门萨会员',
    accentHex: '#60A5FA',
    bgHex: '#141B2D',
    palette: {
      H: '#12151C',
      h: '#2D364A',
      S: '#FAE0CE',
      s: '#DCB093',
      E: '#FFFFFF',
      P: '#0F172A',
      W: '#EFF6FF',
      M: '#BF6458',
      O: '#1E293B',
      o: '#0F172A',
      C: '#090D16',
      A: '#64748B',
      K: '#60A5FA',
      k: '#2563EB',
    },
    ...build24Portrait({
      faceShape: 'SLIM',
      hair: 'CURTAIN_PART',
      mouth: 'CALM',
      outfit: 'TURTLENECK_COAT',
      prop: 'DIAMOND_S2',
    }),
  },
  {
    id: 'hong-jin-ho',
    name: '洪榛浩',
    englishName: 'Hong Jin-ho',
    title: '扑克与电竞传说',
    traitLabel: '星际传奇 · 德州职业牌手',
    accentHex: '#F43F5E',
    bgHex: '#25141E',
    palette: {
      H: '#241B19',
      h: '#4D3B35',
      S: '#F0BC9A',
      s: '#CF936E',
      E: '#FFFFFF',
      P: '#111827',
      W: '#FFF1F2',
      M: '#A64E42',
      O: '#262936',
      o: '#161822',
      C: '#F8FAFC',
      A: '#E11D48',
      K: '#F43F5E',
      k: '#9F1239',
    },
    ...build24Portrait({
      hair: 'SPIKY_FRONT',
      mouth: 'SMIRK',
      outfit: 'SUIT_TIE',
      prop: 'ACE_CARD',
    }),
  },
  {
    id: 'oh-hyun-min',
    name: '吴炫旻',
    englishName: 'Oh Hyun-min',
    title: 'KAIST 人形计算器',
    traitLabel: 'KAIST 数学 · 天才少年',
    accentHex: '#34D399',
    bgHex: '#102420',
    palette: {
      H: '#1B1816',
      h: '#3C3530',
      S: '#F7CEB3',
      s: '#D9A180',
      E: '#FFFFFF',
      P: '#0F172A',
      W: '#ECFDF5',
      G: '#CBD5E1',
      M: '#B55B4E',
      O: '#065F46',
      o: '#064E3B',
      C: '#F8FAFC',
      A: '#34D399',
      K: '#34D399',
      k: '#059669',
    },
    ...build24Portrait({
      hair: 'NEAT_BANGS',
      glasses: 'ROUND_SILVER',
      mouth: 'SMILE',
      outfit: 'CARDIGAN_SHIRT',
      prop: 'MATH_PI',
    }),
  },
  {
    id: 'kim-dong-jae',
    name: '金东载',
    englishName: 'Kim Dong-jae',
    title: '职业德州牌手',
    traitLabel: 'S1 人气选手 · 德州牌手',
    accentHex: '#818CF8',
    bgHex: '#161A33',
    palette: {
      H: '#1D1924',
      h: '#3F3750',
      S: '#F4C9AE',
      s: '#D69E7E',
      E: '#FFFFFF',
      P: '#0F172A',
      W: '#EEF2FF',
      M: '#B0574C',
      O: '#312E81',
      o: '#1E1B4B',
      C: '#E2E8F0',
      A: '#A5B4FC',
      K: '#EF4444',
      k: '#991B1B',
    },
    ...build24Portrait({
      hair: 'VOLUME_SIDE',
      mouth: 'SMIRK',
      outfit: 'SUIT_TIE',
      prop: 'POKER_CHIP',
    }),
  },
  {
    id: 'hyun-kyung-ryeol',
    name: '玄庆烈',
    englishName: 'Hyun Kyung-ryeol',
    title: 'Google CS 博士',
    traitLabel: '首尔大博士 · S3 冠军',
    accentHex: '#22D3EE',
    bgHex: '#10212E',
    palette: {
      H: '#181C24',
      h: '#363F50',
      S: '#F3C3A3',
      s: '#D39975',
      E: '#FFFFFF',
      P: '#0F172A',
      W: '#ECFEFF',
      G: '#0B1220',
      M: '#A55348',
      O: '#334155',
      o: '#1E293B',
      C: '#E0F2FE',
      A: '#06B6D4',
      K: '#22D3EE',
      k: '#0891B2',
    },
    ...build24Portrait({
      hair: 'SHORT_TECH',
      glasses: 'THICK_DARK',
      mouth: 'CALM',
      outfit: 'TECH_BLAZER',
      prop: 'CODE_NODE',
    }),
  },
  {
    id: 'john-park',
    name: 'John Park',
    englishName: 'John Park',
    title: '时间酒店冠军',
    traitLabel: '时间旅馆冠军 · 冷静博弈',
    accentHex: '#FBBF24',
    bgHex: '#241B14',
    palette: {
      H: '#241B15',
      h: '#4B392D',
      S: '#F2C5A5',
      s: '#D29B77',
      E: '#FFFFFF',
      P: '#111827',
      W: '#FFFBEB',
      M: '#B0594E',
      O: '#92400E',
      o: '#6B2F0A',
      C: '#FEF3C7',
      A: '#FBBF24',
      K: '#FBBF24',
      k: '#B45309',
    },
    ...build24Portrait({
      hair: 'WAVY_PART',
      mouth: 'SMILE',
      outfit: 'CAMEL_COAT',
      prop: 'POCKET_WATCH',
    }),
  },
  {
    id: 'yurisa',
    name: '尤丽莎',
    englishName: 'Yurisa',
    title: '门萨 IQ156 冠军牌手',
    traitLabel: '门萨高智商 · 死亡游戏冠军',
    accentHex: '#C084FC',
    bgHex: '#231433',
    palette: {
      H: '#2C1847',
      h: '#8B3DFF',
      S: '#FCE3D4',
      s: '#DFB69E',
      E: '#FFFFFF',
      P: '#3B0764',
      W: '#FAF5FF',
      B: '#F9A8D4',
      M: '#E11D48',
      O: '#4C1D95',
      o: '#2E1065',
      C: '#FAF5FF',
      A: '#E879F9',
      K: '#C084FC',
      k: '#7E22CE',
    },
    ...build24Portrait({
      faceShape: 'SLIM',
      hair: 'LONG_VIOLET_TIARA',
      mouth: 'CHIC',
      outfit: 'GOTHIC_RIBBON',
      prop: 'AMETHYST_SPARK',
      blush: true,
      bigEyes: true,
    }),
  },
  {
    id: 'xitsuh',
    name: '西出口',
    englishName: 'XITSUH',
    title: '高频计算说唱手',
    traitLabel: '血之游戏老将 · 即兴奇才',
    accentHex: '#FACC15',
    bgHex: '#1C1B15',
    palette: {
      H: '#18181B',
      h: '#2E2E35',
      S: '#EEBC9A',
      s: '#CC926C',
      E: '#FFFFFF',
      P: '#09090B',
      W: '#FEF9C3',
      G: '#09090B',
      M: '#A04B40',
      O: '#18181B',
      o: '#27272A',
      C: '#FACC15',
      A: '#D4D4D8',
      K: '#FACC15',
      k: '#A16207',
    },
    ...build24Portrait({
      hair: 'BEANIE',
      glasses: 'SUNGLASSES',
      mouth: 'CALM',
      outfit: 'HOODIE_CHAIN',
      prop: 'GOLD_VINYL',
      earrings: 'SILVER_HOOP',
    }),
  },
  {
    id: 'jung-won-young',
    name: '郑元泳',
    englishName: 'Jung Won-young',
    title: '门萨桌游头脑派',
    traitLabel: '桌游大师 · 门萨策略家',
    accentHex: '#A78BFA',
    bgHex: '#1A1933',
    palette: {
      H: '#25201E',
      h: '#4B413D',
      S: '#F5CAB0',
      s: '#D69F80',
      E: '#FFFFFF',
      P: '#0F172A',
      W: '#F5F3FF',
      G: '#64748B',
      M: '#B25A4E',
      O: '#6D28D9',
      o: '#4C1D95',
      C: '#F8FAFC',
      A: '#C4B5FD',
      K: '#A78BFA',
      k: '#1E1B4B',
    },
    ...build24Portrait({
      hair: 'SOFT_PART',
      glasses: 'TITANIUM_SQ',
      mouth: 'SMILE',
      outfit: 'CARDIGAN_SHIRT',
      prop: 'DICE_SIX',
    }),
  },
  {
    id: 'shindong',
    name: '神童',
    englishName: 'Shindong',
    title: '大逃出推理鬼才',
    traitLabel: '大逃脱老将 · 推理担当',
    accentHex: '#FB923C',
    bgHex: '#281812',
    palette: {
      H: '#1E293B',
      h: '#38BDF8',
      S: '#F7C9AC',
      s: '#D89D7A',
      E: '#FFFFFF',
      P: '#0F172A',
      W: '#FFF7ED',
      B: '#FCA5A5',
      M: '#BE574B',
      O: '#EA580C',
      o: '#9A3412',
      C: '#FFF7ED',
      A: '#FDBA74',
      K: '#38BDF8',
      k: '#0369A1',
    },
    ...build24Portrait({
      faceShape: 'ROUND',
      hair: 'CYAN_STREAK',
      mouth: 'SMILE',
      outfit: 'STREET_JACKET',
      prop: 'MAGNIFIER',
      blush: true,
    }),
  },
  {
    id: 'jaejae',
    name: 'JaeJae',
    englishName: 'JaeJae',
    title: '女高推理班智囊',
    traitLabel: '女高推理班 · 控场主持',
    accentHex: '#F472B6',
    bgHex: '#2A1424',
    palette: {
      H: '#DC2626',
      h: '#FB7185',
      S: '#FAE0CE',
      s: '#DCB095',
      E: '#FFFFFF',
      P: '#111827',
      W: '#FDF2F8',
      B: '#FDA4AF',
      G: '#111827',
      M: '#E11D48',
      O: '#EAB308',
      o: '#A16207',
      C: '#FFFFFF',
      A: '#F472B6',
      K: '#F472B6',
      k: '#475569',
    },
    ...build24Portrait({
      hair: 'FIERY_BOB',
      glasses: 'BOLD_BLACK',
      mouth: 'SMILE',
      outfit: 'MUSTARD_BLAZER',
      prop: 'STUDIO_MIC',
      blush: true,
    }),
  },
  {
    id: 'nucksal',
    name: 'Nucksal',
    englishName: 'Nucksal',
    title: '说唱社交谈判王',
    traitLabel: '说唱鬼才 · 气氛掌控者',
    accentHex: '#D97706',
    bgHex: '#231A12',
    palette: {
      H: '#271E19',
      h: '#4E3C33',
      S: '#F1C0A0',
      s: '#D09672',
      E: '#FFFFFF',
      P: '#111827',
      W: '#FEF3C7',
      M: '#9C4B3F',
      O: '#78350F',
      o: '#451A03',
      C: '#FEF3C7',
      A: '#F59E0B',
      K: '#F59E0B',
      k: '#92400E',
    },
    ...build24Portrait({
      hair: 'SHOULDER_WAVY',
      mouth: 'SMILE',
      outfit: 'VINTAGE_SCARF',
      prop: 'AMBER_BADGE',
      beard: true,
    }),
  },
  {
    id: 'lee-do',
    name: '李道',
    englishName: 'Lee Do',
    title: '首尔大明星讲师',
    traitLabel: '地理名师 · 冷静分析派',
    accentHex: '#93C5FD',
    bgHex: '#152234',
    palette: {
      H: '#4D3628',
      h: '#84604B',
      S: '#FCE3D4',
      s: '#DFB59C',
      E: '#FFFFFF',
      P: '#1E293B',
      W: '#FFFFFF',
      B: '#FBCFE8',
      M: '#E11D48',
      O: '#E2E8F0',
      o: '#94A3B8',
      C: '#FFFFFF',
      A: '#60A5FA',
      K: '#93C5FD',
      k: '#3B82F6',
    },
    ...build24Portrait({
      faceShape: 'SLIM',
      hair: 'LONG_WAVY_CHESTNUT',
      mouth: 'SMILE',
      outfit: 'TWEED_BOW',
      prop: 'CHALK_STAR',
      blush: true,
      earrings: 'PEARL',
      bigEyes: true,
    }),
  },
  {
    id: 'stella-jang',
    name: 'Stella Jang',
    englishName: 'Stella Jang',
    title: '四语全能才女',
    traitLabel: '法国工学硕士 · 创作歌手',
    accentHex: '#10B981',
    bgHex: '#11251F',
    palette: {
      H: '#241B1A',
      h: '#4B3937',
      S: '#FBE0CF',
      s: '#DCB095',
      E: '#FFFFFF',
      P: '#111827',
      W: '#ECFDF5',
      B: '#FDA4AF',
      M: '#E11D48',
      O: '#047857',
      o: '#064E3B',
      C: '#ECFDF5',
      A: '#BE123C', // Signature burgundy French beret
      K: '#FBBF24', // Golden musical note & beret highlight
      k: '#B45309',
    },
    ...build24Portrait({
      faceShape: 'SLIM',
      hair: 'PARIS_BERET',
      mouth: 'SMILE',
      outfit: 'PARIS_KNIT',
      prop: 'MUSIC_NOTE',
      blush: true,
      bigEyes: true,
    }),
  },
];

const ASSET_BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

export const DEVILS_PLAN_3_AVATARS: PixelAvatarDef[] = RAW_DEVILS_PLAN_3_AVATARS.map((a) => ({
  ...a,
  imageUrl: `${ASSET_BASE}assets/avatars/${a.id}.png?v=3`,
  thinkingImageUrl: `${ASSET_BASE}assets/avatars/${a.id}-thinking.png?v=3`,
}));

export const AVATAR_MAP: Record<AvatarId, PixelAvatarDef> = Object.fromEntries(
  DEVILS_PLAN_3_AVATARS.map((a) => [a.id, a])
) as Record<AvatarId, PixelAvatarDef>;

export const DEFAULT_AVATAR_ID: AvatarId = 'jang-dong-min';
export const STORY_AI_AVATAR_ID: AvatarId = 'hyun-kyung-ryeol';
