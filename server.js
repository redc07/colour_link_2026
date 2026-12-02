// server.ts
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";

// src/data/avatars.ts
function buildPortrait(opts) {
  const row0 = "................";
  const row5 = `...${opts.sideHairCol3 ?? "H"}SSSSSSSS${opts.sideHairCol3 ?? "H"}...`;
  const brows = opts.browsRow6 ?? "...H.HH..HH.H...";
  const eyes = opts.eyesRow7 ?? "...hSEPSsSPESh..";
  const cheeks = opts.cheeksRow8 ?? "...sSSSSSSSSs...";
  const mouth = opts.mouthRow9 ?? "....sSSMMSSs....";
  const jaw = opts.jawRow10 ?? ".....sSSSSs.....";
  const neck = opts.neckRow11 ?? "......sSSs......";
  const applyLongHair = (rows) => {
    if (!opts.longHairOuter) return rows;
    const lc = opts.longHairChar ?? "H";
    return rows.map((r, idx) => {
      if (idx >= 5 && idx <= 13) {
        const arr = r.split("");
        if (idx <= 12) {
          if (arr[2] === ".") arr[2] = lc;
          if (arr[13] === ".") arr[13] = lc;
        }
        if (idx >= 6 && idx <= 11) {
          if (arr[3] === "." || arr[3] === "s") arr[3] = lc;
          if (arr[12] === "." || arr[12] === "s") arr[12] = lc;
        }
        return arr.join("");
      }
      return r;
    });
  };
  const defaultSprite = applyLongHair([
    row0,
    ...opts.hairTop,
    row5,
    brows,
    eyes,
    cheeks,
    mouth,
    jaw,
    neck,
    ...opts.outfitRows
  ]);
  const tBrows = opts.thinkingBrowsRow6 ?? "...H.Hh..HH.H...";
  const tEyes = opts.thinkingEyesRow7 ?? "...hSPEssSPEsh..";
  const tMouth = opts.thinkingMouthRow9 ?? "....sSSMsSSs....";
  const tJaw = "....sSSSSSss....";
  const tNeck = "....SSsSSs......";
  const tOutfit = opts.outfitRows.map((row, idx) => {
    const arr = row.split("");
    if (idx === 0) {
      arr[4] = "S";
      arr[5] = "S";
      arr[6] = "s";
    } else if (idx === 1) {
      arr[4] = "s";
      arr[5] = "S";
    } else if (idx === 2) {
      arr[4] = "O";
      arr[5] = "o";
    }
    return arr.join("");
  });
  const thinkingSprite = applyLongHair([
    row0,
    ...opts.hairTop,
    row5,
    tBrows,
    tEyes,
    cheeks,
    tMouth,
    tJaw,
    tNeck,
    ...tOutfit
  ]);
  return { defaultSprite, thinkingSprite };
}
var DEVILS_PLAN_3_AVATARS = [
  {
    id: "jang-dong-min",
    name: "\u5F20\u4E1C\u6C11",
    englishName: "Jang Dong-min",
    title: "\u751F\u5B58\u4E94\u51A0\u738B",
    accentHex: "#F59E0B",
    bgHex: "#1E2538",
    palette: {
      H: "#1E2028",
      h: "#3B4252",
      S: "#F2C19E",
      s: "#D59B74",
      E: "#FFFFFF",
      P: "#111827",
      M: "#9A4B3D",
      G: "#FBBF24",
      O: "#2B3344",
      o: "#1B202C",
      C: "#F8FAFC",
      A: "#EF4444"
    },
    ...buildPortrait({
      hairTop: [
        ".....HHHHHH.....",
        "....HHHHHHHH....",
        "...HHhHHHHHHH...",
        "...HHHHHHHHHH..."
      ],
      browsRow6: "...h.HH..HH.h...",
      eyesRow7: "...GGGPGGGPGG...",
      cheeksRow8: "...sSGGSSGGSs...",
      mouthRow9: "....sSSMMSSs....",
      outfitRows: [
        "...OOOCCCCOOO...",
        "..OOOOOCCAOOOO..",
        "..OOOOOCCAOOOO..",
        "..OooOOOOOOooO.."
      ],
      thinkingEyesRow7: "...GGPGGGGPGG..."
    })
  },
  {
    id: "ha-seok-jin",
    name: "\u6CB3\u9521\u8FB0",
    englishName: "Ha Seok-jin",
    title: "S1 \u521D\u4EE3\u9B54\u738B\u51A0\u519B",
    accentHex: "#38BDF8",
    bgHex: "#16243B",
    palette: {
      H: "#181C24",
      h: "#334155",
      S: "#F7CCB0",
      s: "#DDA584",
      E: "#FFFFFF",
      P: "#0F172A",
      M: "#B55B4E",
      O: "#1E3A5F",
      o: "#0F2540",
      C: "#F1F5F9",
      A: "#38BDF8"
    },
    ...buildPortrait({
      hairTop: [
        "....HHHHHHHH....",
        "...HHHHHHHHhH...",
        "...HHHHHHHHHH...",
        "...HHhHSSSSHH..."
      ],
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...hSEPSsSPESh..",
      outfitRows: [
        "...OOOCCACOOO...",
        "..OOOOOCCOOOOO..",
        "..OOOOoCCoOOOO..",
        "..OOOoOOOOoOOO.."
      ]
    })
  },
  {
    id: "jung-hyun-gyu",
    name: "\u90D1\u6CEB\u63C6",
    englishName: "Jung Hyun-gyu",
    title: "S2 \u536B\u5195\u51A0\u519B",
    accentHex: "#60A5FA",
    bgHex: "#1A2236",
    palette: {
      H: "#14171F",
      h: "#2D3548",
      S: "#FAE0CE",
      s: "#E0B598",
      E: "#FFFFFF",
      P: "#0F172A",
      M: "#C4685B",
      O: "#1E293B",
      o: "#0F172A",
      C: "#0B0F19",
      A: "#94A3B8"
    },
    ...buildPortrait({
      hairTop: [
        "....HHHHHHHH....",
        "...HHHHHHHHHH...",
        "..HHhHHHHHHhHH..",
        "..HHHSSSSSSHHH.."
      ],
      sideHairCol3: "H",
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...HSEPSsSPESH..",
      outfitRows: [
        "....OCCCCCCCO...",
        "..OOOCCCCCCOOO..",
        "..OOoOCCCCOoOO..",
        "..OOoOOOOOOoOO.."
      ]
    })
  },
  {
    id: "hong-jin-ho",
    name: "\u6D2A\u699B\u6D69",
    englishName: "Hong Jin-ho",
    title: "\u6251\u514B\u4E0E\u7535\u7ADE\u4F20\u8BF4",
    accentHex: "#F43F5E",
    bgHex: "#271726",
    palette: {
      H: "#271E1C",
      h: "#4A3933",
      S: "#F1BE9C",
      s: "#D39772",
      E: "#FFFFFF",
      P: "#111827",
      M: "#A85245",
      O: "#262936",
      o: "#161822",
      C: "#F8FAFC",
      A: "#E11D48"
    },
    ...buildPortrait({
      hairTop: [
        ".....HHHHHH.....",
        "....HHHHHHHH....",
        "...HHhHHHHHHH...",
        "...HHSSSHHHHH..."
      ],
      browsRow6: "...H.Hh..hH.H...",
      eyesRow7: "...hSEPSsSPESh..",
      outfitRows: [
        "...OOOCCCCOOO...",
        "..OOOOOCCAOOOO..",
        "..OOOOACCAOOOO..",
        "..OOOoOOOOoOOO.."
      ]
    })
  },
  {
    id: "oh-hyun-min",
    name: "\u5434\u70AB\u65FB",
    englishName: "Oh Hyun-min",
    title: "KAIST \u4EBA\u5F62\u8BA1\u7B97\u5668",
    accentHex: "#34D399",
    bgHex: "#132A27",
    palette: {
      H: "#1E1B18",
      h: "#3B342E",
      S: "#F8CEB3",
      s: "#DDA584",
      E: "#FFFFFF",
      P: "#0F172A",
      G: "#CBD5E1",
      M: "#B85F52",
      O: "#065F46",
      o: "#064E3B",
      C: "#F8FAFC",
      A: "#34D399"
    },
    ...buildPortrait({
      hairTop: [
        "....HHHHHHHH....",
        "...HHHHHHHHHH...",
        "...HHhHHHHhHH...",
        "...HHSSSSSSHH..."
      ],
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...GGGPGGGPGG...",
      cheeksRow8: "...sSGGSSGGSs...",
      outfitRows: [
        "...OOOCCACOOO...",
        "..OOOOOCCOOOOO..",
        "..OOOOoCCoOOOO..",
        "..OOOoOOOOoOOO.."
      ],
      thinkingEyesRow7: "...GGPGGGGPGG..."
    })
  },
  {
    id: "kim-dong-jae",
    name: "\u91D1\u4E1C\u8F7D",
    englishName: "Kim Dong-jae",
    title: "\u804C\u4E1A\u5FB7\u5DDE\u724C\u624B",
    accentHex: "#818CF8",
    bgHex: "#181E38",
    palette: {
      H: "#1F1B24",
      h: "#3E364A",
      S: "#F5CAB0",
      s: "#D8A181",
      E: "#FFFFFF",
      P: "#0F172A",
      M: "#B45B50",
      O: "#312E81",
      o: "#1E1B4B",
      C: "#E2E8F0",
      A: "#A5B4FC"
    },
    ...buildPortrait({
      hairTop: [
        "...HHHHHHHHH....",
        "..HHHHhHHHHHH...",
        "..HHHHHHHHHHH...",
        "..HHHSSSSSSHH..."
      ],
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...hSEPSsSPESh..",
      outfitRows: [
        "...OOOCCACOOO...",
        "..OOOOOCCOOOOO..",
        "..OOOoOCCOoOOO..",
        "..OOoOOOOOOoOO.."
      ]
    })
  },
  {
    id: "hyun-kyung-ryeol",
    name: "\u7384\u5E86\u70C8",
    englishName: "Hyun Kyung-ryeol",
    title: "Google CS \u535A\u58EB",
    accentHex: "#22D3EE",
    bgHex: "#132433",
    palette: {
      H: "#1B1F27",
      h: "#363F4F",
      S: "#F3C4A4",
      s: "#D59C78",
      E: "#FFFFFF",
      P: "#0F172A",
      G: "#0F172A",
      M: "#A8564B",
      O: "#334155",
      o: "#1E293B",
      C: "#E0F2FE",
      A: "#06B6D4"
    },
    ...buildPortrait({
      hairTop: [
        "....HHHHHHHH....",
        "...HHHHHHHHHH...",
        "...HHhHHHHHHH...",
        "...HHHHHHHHHH..."
      ],
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...GGGPGGGPGG...",
      cheeksRow8: "...sSGGSSGGSs...",
      outfitRows: [
        "...OOOCCACOOO...",
        "..OOOOCCCCOOOO..",
        "..OOOoOCCOoOOO..",
        "..OOOoOOOOoOOO.."
      ],
      thinkingEyesRow7: "...GGPGGGGPGG..."
    })
  },
  {
    id: "john-park",
    name: "John Park",
    englishName: "John Park",
    title: "\u65F6\u95F4\u9152\u5E97\u51A0\u519B",
    accentHex: "#FBBF24",
    bgHex: "#261E18",
    palette: {
      H: "#241B15",
      h: "#46352B",
      S: "#F3C6A6",
      s: "#D49E7B",
      E: "#FFFFFF",
      P: "#111827",
      M: "#B35D52",
      O: "#92400E",
      o: "#78350F",
      C: "#FEF3C7",
      A: "#FBBF24"
    },
    ...buildPortrait({
      hairTop: [
        "....HHHHHHHH....",
        "...HHhHHHHHHH...",
        "...HHHHHHHHHH...",
        "...HHSSSSSSHH..."
      ],
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...hSEPSsSPESh..",
      outfitRows: [
        "...OOOCCACOOO...",
        "..OOOOCCCCOOOO..",
        "..OOOoOCCOoOOO..",
        "..OOOoOOOOoOOO.."
      ]
    })
  },
  {
    id: "yurisa",
    name: "\u5C24\u4E3D\u838E",
    englishName: "Yurisa",
    title: "\u95E8\u8428 IQ156 \u51A0\u519B\u724C\u624B",
    accentHex: "#C084FC",
    bgHex: "#261635",
    palette: {
      H: "#2E1A47",
      h: "#7E22CE",
      S: "#FCE3D4",
      s: "#E2B9A1",
      E: "#FFFFFF",
      P: "#3B0764",
      M: "#E11D48",
      O: "#4C1D95",
      o: "#2E1065",
      C: "#FAF5FF",
      A: "#E879F9"
    },
    ...buildPortrait({
      hairTop: [
        "...HHHHHHHHHH...",
        "..HHhHHHHHHhHH..",
        "..HHHHHHHHHHHH..",
        "..HHHSSSSSSHHH.."
      ],
      sideHairCol3: "H",
      longHairOuter: true,
      longHairChar: "H",
      browsRow6: "...H.hH..Hh.H...",
      eyesRow7: "...HSEPSsSPESH..",
      mouthRow9: "....sSSMMSSs....",
      outfitRows: [
        "..HOOOCCCCOOOH..",
        "..HOOOACCAOOOH..",
        "..HOOoOOOOoOOH..",
        "..HOOOOOOOOOOH.."
      ]
    })
  },
  {
    id: "xitsuh",
    name: "\u897F\u51FA\u53E3",
    englishName: "XITSUH",
    title: "\u9AD8\u9891\u8BA1\u7B97\u8BF4\u5531\u624B",
    accentHex: "#FACC15",
    bgHex: "#1F1E18",
    palette: {
      H: "#18181B",
      h: "#3F3F46",
      S: "#EEBD9B",
      s: "#CD946E",
      E: "#FFFFFF",
      P: "#09090B",
      G: "#09090B",
      M: "#A34F43",
      O: "#18181B",
      o: "#27272A",
      C: "#FACC15",
      A: "#E5E7EB"
    },
    ...buildPortrait({
      hairTop: [
        "....HHHHHHHH....",
        "...HHHHHHHHHH...",
        "..HHhHHHHHHhHH..",
        "..HHHHHHHHHHHH.."
      ],
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...GGGPGGGPGG...",
      cheeksRow8: "..AsSGGSSGGSsA..",
      outfitRows: [
        "...OOOCCACOOO...",
        "..OOOOOCCOOOOO..",
        "..OOOCOOOOOCOO..",
        "..OOoOOOOOOoOO.."
      ],
      thinkingEyesRow7: "...GGPGGGGPGG..."
    })
  },
  {
    id: "jung-won-young",
    name: "\u90D1\u5143\u6CF3",
    englishName: "Jung Won-young",
    title: "\u95E8\u8428\u684C\u6E38\u5934\u8111\u6D3E",
    accentHex: "#A78BFA",
    bgHex: "#1D1D36",
    palette: {
      H: "#272220",
      h: "#4B413D",
      S: "#F5CBB0",
      s: "#D8A282",
      E: "#FFFFFF",
      P: "#0F172A",
      G: "#475569",
      M: "#B55D50",
      O: "#6D28D9",
      o: "#4C1D95",
      C: "#F8FAFC",
      A: "#DDD6FE"
    },
    ...buildPortrait({
      hairTop: [
        "....HHHHHHHH....",
        "...HHHHHHHHHH...",
        "...HHhHHHHhHH...",
        "...HHHHHHHHHH..."
      ],
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...GGGPGGGPGG...",
      cheeksRow8: "...sSGGSSGGSs...",
      outfitRows: [
        "...OOOCCACOOO...",
        "..OOOOCCCCOOOO..",
        "..OOOoOCCOoOOO..",
        "..OOOoOOOOoOOO.."
      ],
      thinkingEyesRow7: "...GGPGGGGPGG..."
    })
  },
  {
    id: "shindong",
    name: "\u795E\u7AE5",
    englishName: "Shindong",
    title: "\u5927\u9003\u51FA\u63A8\u7406\u9B3C\u624D",
    accentHex: "#FB923C",
    bgHex: "#2B1B15",
    palette: {
      H: "#1E293B",
      h: "#38BDF8",
      S: "#F7C9AC",
      s: "#DA9F7C",
      E: "#FFFFFF",
      P: "#0F172A",
      M: "#C05A4E",
      O: "#EA580C",
      o: "#9A3412",
      C: "#FFF7ED",
      A: "#FDBA74"
    },
    ...buildPortrait({
      hairTop: [
        "...HHHHHHHHHH...",
        "..HHhHHHHHHhHH..",
        "..HHHHHHHHHHHH..",
        "..HHHSSSSSSHHH.."
      ],
      cheeksRow8: "..sSSSSSSSSSSs..",
      mouthRow9: "...sSSSMMSSSs...",
      jawRow10: "....sSSSSSSs....",
      outfitRows: [
        "..OOOOCCCCOOOO..",
        ".OOOOOOCCOOOOOO.",
        ".OOOOoOCCOoOOOO.",
        ".OOOoOOOOOOoOOO."
      ]
    })
  },
  {
    id: "jaejae",
    name: "JaeJae",
    englishName: "JaeJae",
    title: "\u5973\u9AD8\u63A8\u7406\u73ED\u667A\u56CA",
    accentHex: "#F472B6",
    bgHex: "#2D1729",
    palette: {
      H: "#DC2626",
      h: "#FB7185",
      S: "#FAE0CE",
      s: "#DFB398",
      E: "#FFFFFF",
      P: "#111827",
      G: "#1E293B",
      M: "#E11D48",
      O: "#EAB308",
      o: "#A16207",
      C: "#FFFFFF",
      A: "#F472B6"
    },
    ...buildPortrait({
      hairTop: [
        "...HHHHHHHHHH...",
        "..HHhHHHHHHhHH..",
        "..HHHHHHHHHHHH..",
        "..HHHSSSSSSHHH.."
      ],
      sideHairCol3: "H",
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...GGGPGGGPGG...",
      cheeksRow8: "...sSGGSSGGSs...",
      outfitRows: [
        "...OOOCCACOOO...",
        "..OOOOCCCCOOOO..",
        "..OOOoOCCOoOOO..",
        "..OOOoOOOOoOOO.."
      ],
      thinkingEyesRow7: "...GGPGGGGPGG..."
    })
  },
  {
    id: "nucksal",
    name: "Nucksal",
    englishName: "Nucksal",
    title: "\u8BF4\u5531\u793E\u4EA4\u8C08\u5224\u738B",
    accentHex: "#D97706",
    bgHex: "#241B14",
    palette: {
      H: "#29201B",
      h: "#4E3D34",
      S: "#F1C1A1",
      s: "#D39975",
      E: "#FFFFFF",
      P: "#111827",
      M: "#9C4C40",
      O: "#78350F",
      o: "#451A03",
      C: "#FEF3C7",
      A: "#F59E0B"
    },
    ...buildPortrait({
      hairTop: [
        "...HHHHHHHHHH...",
        "..HHHHhHHhHHHH..",
        "..HHHHHHHHHHHH..",
        "..HHHSSSSSSHHH.."
      ],
      sideHairCol3: "H",
      longHairOuter: true,
      longHairChar: "H",
      browsRow6: "...H.HH..HH.H...",
      eyesRow7: "...HSEPSsSPESH..",
      mouthRow9: "....sHHMMHHs....",
      jawRow10: ".....sHHHHs.....",
      outfitRows: [
        "..HOOOCCCCOOOH..",
        "..HOOOACCAOOOH..",
        "..HOOoOOOOoOOH..",
        "..HOOOOOOOOOOH.."
      ]
    })
  },
  {
    id: "lee-do",
    name: "\u674E\u9053",
    englishName: "Lee Do",
    title: "\u9996\u5C14\u5927\u660E\u661F\u8BB2\u5E08",
    accentHex: "#93C5FD",
    bgHex: "#182436",
    palette: {
      H: "#4B3629",
      h: "#785845",
      S: "#FCE3D4",
      s: "#E2B89F",
      E: "#FFFFFF",
      P: "#1E293B",
      M: "#E11D48",
      O: "#E2E8F0",
      o: "#94A3B8",
      C: "#FFFFFF",
      A: "#60A5FA"
    },
    ...buildPortrait({
      hairTop: [
        "...HHHHHHHHHH...",
        "..HHhHHHHHHhHH..",
        "..HHHHHHHHHHHH..",
        "..HHHSSSSSSHHH.."
      ],
      sideHairCol3: "H",
      longHairOuter: true,
      longHairChar: "H",
      browsRow6: "...H.hH..Hh.H...",
      eyesRow7: "...HSEPSsSPESH..",
      cheeksRow8: "..AsSSSSSSSSsA..",
      outfitRows: [
        "..HOOOCCCCOOOH..",
        "..HOOOACCAOOOH..",
        "..HOOoOOOOoOOH..",
        "..HOOOOOOOOOOH.."
      ]
    })
  },
  {
    id: "stella-jang",
    name: "Stella Jang",
    englishName: "Stella Jang",
    title: "\u56DB\u8BED\u5168\u80FD\u624D\u5973",
    accentHex: "#10B981",
    bgHex: "#142923",
    palette: {
      H: "#271E1D",
      h: "#4B3A38",
      S: "#FBE0CF",
      s: "#DFB398",
      E: "#FFFFFF",
      P: "#111827",
      M: "#E11D48",
      O: "#047857",
      o: "#064E3B",
      C: "#ECFDF5",
      A: "#BE123C"
      // Burgundy French beret
    },
    ...buildPortrait({
      hairTop: [
        "....AAAAAAAA....",
        "...AAAAAAAAAA...",
        "..HHHHHHHHHHHH..",
        "..HHHSSSSSSHHH.."
      ],
      sideHairCol3: "H",
      longHairOuter: true,
      longHairChar: "H",
      browsRow6: "...H.hH..Hh.H...",
      eyesRow7: "...HSEPSsSPESH..",
      outfitRows: [
        "..HOOOCCCCOOOH..",
        "..HOOOACCAOOOH..",
        "..HOOoOOOOoOOH..",
        "..HOOOOOOOOOOH.."
      ]
    })
  }
];
var AVATAR_MAP = Object.fromEntries(
  DEVILS_PLAN_3_AVATARS.map((a) => [a.id, a])
);
var DEFAULT_AVATAR_ID = "jang-dong-min";

// src/data/boards.ts
var PLAYER_COLORS = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
  "K",
  "L",
  "M",
  "N"
];
var MARKERS = {
  X: {
    id: "X",
    label: "X",
    hex: "#A8998F",
    bgClass: "bg-[#26201E]",
    textClass: "text-[#FAF5EE]",
    borderClass: "border-[#A8998F]",
    isPreset: true
  },
  Y: {
    id: "Y",
    label: "Y",
    hex: "#E2E8F0",
    bgClass: "bg-slate-100",
    textClass: "text-slate-950",
    borderClass: "border-slate-300",
    isPreset: true
  },
  A: {
    id: "A",
    label: "A",
    hex: "#EF4444",
    bgClass: "bg-red-500",
    textClass: "text-white",
    borderClass: "border-red-300"
  },
  B: {
    id: "B",
    label: "B",
    hex: "#F97316",
    bgClass: "bg-orange-500",
    textClass: "text-white",
    borderClass: "border-orange-300"
  },
  C: {
    id: "C",
    label: "C",
    hex: "#EAB308",
    bgClass: "bg-yellow-500",
    textClass: "text-slate-950",
    borderClass: "border-yellow-200"
  },
  D: {
    id: "D",
    label: "D",
    hex: "#84CC16",
    bgClass: "bg-lime-500",
    textClass: "text-slate-950",
    borderClass: "border-lime-200"
  },
  E: {
    id: "E",
    label: "E",
    hex: "#10B981",
    bgClass: "bg-emerald-500",
    textClass: "text-slate-950",
    borderClass: "border-emerald-200"
  },
  F: {
    id: "F",
    label: "F",
    hex: "#14B8A6",
    bgClass: "bg-teal-500",
    textClass: "text-slate-950",
    borderClass: "border-teal-200"
  },
  G: {
    id: "G",
    label: "G",
    hex: "#06B6D4",
    bgClass: "bg-cyan-500",
    textClass: "text-slate-950",
    borderClass: "border-cyan-200"
  },
  H: {
    id: "H",
    label: "H",
    hex: "#3B82F6",
    bgClass: "bg-blue-500",
    textClass: "text-white",
    borderClass: "border-blue-300"
  },
  I: {
    id: "I",
    label: "I",
    hex: "#6366F1",
    bgClass: "bg-indigo-500",
    textClass: "text-white",
    borderClass: "border-indigo-300"
  },
  J: {
    id: "J",
    label: "J",
    hex: "#8B5CF6",
    bgClass: "bg-violet-500",
    textClass: "text-white",
    borderClass: "border-violet-300"
  },
  K: {
    id: "K",
    label: "K",
    hex: "#D946EF",
    bgClass: "bg-fuchsia-500",
    textClass: "text-white",
    borderClass: "border-fuchsia-300"
  },
  L: {
    id: "L",
    label: "L",
    hex: "#F43F5E",
    bgClass: "bg-rose-500",
    textClass: "text-white",
    borderClass: "border-rose-300"
  },
  M: {
    id: "M",
    label: "M",
    hex: "#D97706",
    bgClass: "bg-amber-600",
    textClass: "text-white",
    borderClass: "border-amber-300"
  },
  N: {
    id: "N",
    label: "N",
    hex: "#BE185D",
    bgClass: "bg-pink-700",
    textClass: "text-white",
    borderClass: "border-pink-300"
  }
};
function parseGrid(rows) {
  return rows.map(
    (row) => row.split("").map((ch) => {
      if (ch === "#") return "WALL";
      if (ch === " ") return "VOID";
      return "EMPTY";
    })
  );
}
var BOARD_PRESETS = [
  {
    id: "r1",
    roundNumber: 1,
    name: "\u7B2C\u4E00\u5C40 \xB7 \u6807\u51C6 9\xD79 \u4EA4\u53C9\u5C40",
    subtitle: "9\xD79 \u6807\u51C6\u65B9\u683C \xB7 \u9884\u8BBE\u4EA4\u53C9 X\u2013X \u4E0E Y\u2013Y",
    rows: 9,
    cols: 9,
    layout: parseGrid([
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
      "........."
    ]),
    initialMarkers: [
      { id: "X", pos: { r: 1, c: 1 } },
      { id: "X", pos: { r: 6, c: 2 } },
      { id: "Y", pos: { r: 1, c: 6 } },
      { id: "Y", pos: { r: 3, c: 1 } }
    ],
    strategyNote: "X\u2013X \u4E0E Y\u2013Y \u5448\u5BF9\u89D2\u4EA4\u53C9\uFF0C\u4ECE\u9996\u56DE\u5408\u8D77\u5C31\u8FEB\u4F7F\u8DEF\u5F84\u5728\u5916\u4FA7\u7ED5\u884C\u3002\u8D34\u8FB9\u653E\u7F6E\u540C\u8272\u5E76\u7ED5\u5927\u73AF\u53EF\u77AC\u95F4\u538B\u7F29\u5BF9\u624B\u53EF\u7528\u7A7A\u95F4\u3002"
  },
  {
    id: "r2",
    roundNumber: 2,
    name: "\u7B2C\u4E8C\u5C40 \xB7 \u540C\u5FC3\u201C\u56DE\u201D\u5B57\u73AF\u5ECA",
    subtitle: "11\xD711 \u591A\u5C42\u969C\u788D \xB7 \u53CC\u5C42\u73AF\u5ECA\u4E0E\u4E2D\u5FC3\u67F1",
    rows: 11,
    cols: 11,
    layout: parseGrid([
      "...........",
      ".#########.",
      ".#.......#.",
      ".#.##.##.#.",
      ".#.#...#.#.",
      ".#.#.#.#.#.",
      ".#.#...#.#.",
      ".#.#####.#.",
      ".#.......#.",
      ".####.####.",
      "..........."
    ]),
    initialMarkers: [],
    strategyNote: "11\xD711 \u53CC\u5C42\u201C\u56DE\u201D\u5B57\u73AF\u5ECA\u4EC5\u9760\u5357\u4FA7\u5916\u95E8\u4E0E\u5317\u4FA7\u5185\u95E8\u8FDE\u901A\uFF0C\u4EFB\u4F55\u7A7F\u95E8\u8DEF\u5F84\u90FD\u4F1A\u5F7B\u5E95\u9501\u6B7B\u901A\u9053\uFF0C\u6781\u6613\u5F62\u6210\u62D3\u6251\u6B7B\u9501\u3002"
  },
  {
    id: "r3",
    roundNumber: 3,
    name: "\u7B2C\u4E09\u5C40 \xB7 \u659C\u5411\u7BAD\u5934 \u2197 \u5F02\u5F62\u76D8",
    subtitle: "11\xD711 \u969C\u788D\u5899\u5F02\u5F62\u8FB9\u754C \xB7 61 \u683C\u7D27\u51D1\u7A7A\u95F4\u4E0E X\u2013X",
    rows: 11,
    cols: 11,
    layout: parseGrid([
      "####.......",
      "#####......",
      "######.....",
      "#####......",
      "####.......",
      "###.....#..",
      "##.....###.",
      "#.....#####",
      ".....######",
      "....#######",
      "...########"
    ]),
    initialMarkers: [
      { id: "X", pos: { r: 0, c: 10 } },
      { id: "X", pos: { r: 10, c: 0 } }
    ],
    strategyNote: "\u659C\u5411\u7BAD\u5934\u5916\u7684\u9ED1\u8272\u969C\u58C1\u5927\u5E45\u524A\u51CF\u53EF\u7528\u683C\u6570\uFF08\u4EC5 61 \u683C\uFF09\uFF0CX\u2013X \u5206\u5C45\u7BAD\u5C16\u4E0E\u7BAD\u5C3E\uFF0C\u6781\u6613\u51FA\u73B0\u201C\u5269\u4F59\u683C\u6570\u4E0D\u8DB3 6 \u683C\u201D\u7684\u7B97\u672F\u9677\u9631\u3002"
  },
  {
    id: "r4",
    roundNumber: 4,
    name: "\u7B2C\u56DB\u5C40 \xB7 11\xD710 \u5B8F\u5927\u51B3\u6218",
    subtitle: "11\xD710 \u767E\u4E00\u5341\u683C\u5168\u5F00 \xB7 \u65E0\u9884\u8BBE\u969C\u788D\u957F\u7EBF\u535A\u5F08",
    rows: 11,
    cols: 10,
    layout: parseGrid([
      "..........",
      "..........",
      "..........",
      "..........",
      "..........",
      "..........",
      "..........",
      "..........",
      "..........",
      "..........",
      ".........."
    ]),
    initialMarkers: [],
    strategyNote: "11\xD710 \u5171 110 \u683C\u7684\u5F00\u9614\u6218\u573A\uFF0C\u51E0\u4E4E\u53EF\u5BB9\u7EB3\u5168\u90E8 14 \u5BF9\u6807\u8BB0\u3002\u80DC\u8D1F\u5173\u952E\u5728\u4E8E\u4E2D\u540E\u671F\u5BF9\u5168\u5C40\u5206\u5272\u533A\u57DF\u548C\u5947\u5076\u683C\u6570\u7684\u7CBE\u5BC6\u63A8\u6F14\u3002"
  },
  {
    id: "r5",
    roundNumber: 5,
    name: "\u7B2C\u4E94\u5C40 \xB7 \u6A2A\u5411\u969C\u58C1\u5BF9\u5CD9",
    subtitle: "11\xD79 \u53CC\u9ED1\u5899\u4E09\u901A\u9053\u5206\u9694 \xB7 \u9884\u8BBE X\u2013X \u4E0E Y\u2013Y",
    rows: 11,
    cols: 9,
    layout: parseGrid([
      ".........",
      ".........",
      ".........",
      ".........",
      ".........",
      ".###.###.",
      ".........",
      ".........",
      ".........",
      ".........",
      "........."
    ]),
    initialMarkers: [
      { id: "X", pos: { r: 1, c: 2 } },
      { id: "X", pos: { r: 9, c: 7 } },
      { id: "Y", pos: { r: 2, c: 6 } },
      { id: "Y", pos: { r: 8, c: 1 } }
    ],
    strategyNote: "11\xD79 \u7EB5\u5411\u957F\u76D8\u88AB\u4E2D\u6392\u4E24\u6BB5\u6A2A\u5411\u9ED1\u5899\u5206\u9694\uFF0C\u4EC5\u7559\u5DE6\uFF085,0\uFF09\u3001\u4E2D\uFF085,4\uFF09\u3001\u53F3\uFF085,8\uFF09\u4E09\u5904\u5355\u683C\u901A\u9053\u3002\u8DE8\u533A\u8FDE\u7EBF\u901A\u9053\u4E89\u593A\u4E0E\u683C\u6570\u8BA1\u7B97\u96BE\u5EA6\u8FBE\u5230\u9876\u5CF0\u3002"
  }
];

// src/engine/solver.ts
function keyOf(pos) {
  return `${pos.r},${pos.c}`;
}
function parseKey(k) {
  const [r, c] = k.split(",").map(Number);
  return { r, c };
}
function isPlayableCell(board, pos) {
  if (pos.r < 0 || pos.r >= board.rows || pos.c < 0 || pos.c >= board.cols) {
    return false;
  }
  return board.layout[pos.r][pos.c] === "EMPTY";
}
function getMarkerPositions(markers) {
  const map = /* @__PURE__ */ new Map();
  for (const [k, id] of Object.entries(markers)) {
    const list = map.get(id) ?? [];
    list.push(parseKey(k));
    map.set(id, list);
  }
  return map;
}
function getColorUsage(markers) {
  const counts = {};
  for (const c of PLAYER_COLORS) counts[c] = 0;
  for (const id of Object.values(markers)) {
    if (id !== "X" && id !== "Y") {
      counts[id] = (counts[id] ?? 0) + 1;
    }
  }
  return counts;
}
function getSingletons(markers) {
  const usage = getColorUsage(markers);
  return PLAYER_COLORS.filter((c) => usage[c] === 1);
}
function validateProofPaths(board, markers, paths) {
  const byMarker = getMarkerPositions(markers);
  const singletonsRemaining = getSingletons(markers);
  const cellOwner = /* @__PURE__ */ new Map();
  const overlapErrors = /* @__PURE__ */ new Set();
  for (const [markerId, endpoints] of byMarker.entries()) {
    if (endpoints.length !== 2) continue;
    const path2 = paths[markerId] ?? [];
    for (let i = 0; i < path2.length; i++) {
      const k = keyOf(path2[i]);
      const existing = cellOwner.get(k);
      if (existing && existing !== markerId) {
        overlapErrors.add(markerId);
        overlapErrors.add(existing);
      } else {
        cellOwner.set(k, markerId);
      }
    }
  }
  const validations = [];
  let allValid = singletonsRemaining.length === 0;
  for (const [markerId, endpoints] of byMarker.entries()) {
    if (endpoints.length !== 2) {
      allValid = false;
      validations.push({
        markerId,
        endpoints,
        connected: false,
        length: 0,
        valid: false,
        reason: "\u5C1A\u6709\u843D\u5355\u6807\u8BB0\u672A\u8865\u9F50\u914D\u5BF9"
      });
      continue;
    }
    const path2 = paths[markerId] ?? [];
    if (path2.length === 0) {
      allValid = false;
      validations.push({
        markerId,
        endpoints,
        connected: false,
        length: 0,
        valid: false,
        reason: "\u5C1A\u672A\u8FDE\u7EBF"
      });
      continue;
    }
    const [e1, e2] = endpoints;
    const first = path2[0];
    const last = path2[path2.length - 1];
    const matchesEndpoints = keyOf(first) === keyOf(e1) && keyOf(last) === keyOf(e2) || keyOf(first) === keyOf(e2) && keyOf(last) === keyOf(e1);
    let contiguous = true;
    let hitsObstacleOrOtherMarker = false;
    const seenInSelf = /* @__PURE__ */ new Set();
    for (let i = 0; i < path2.length; i++) {
      const p = path2[i];
      const pk = keyOf(p);
      if (!isPlayableCell(board, p)) {
        hitsObstacleOrOtherMarker = true;
      }
      if (seenInSelf.has(pk)) {
        contiguous = false;
      }
      seenInSelf.add(pk);
      const markerAtCell = markers[pk];
      if (i > 0 && i < path2.length - 1 && markerAtCell) {
        hitsObstacleOrOtherMarker = true;
      }
      if (i > 0) {
        const prev = path2[i - 1];
        const dist = Math.abs(p.r - prev.r) + Math.abs(p.c - prev.c);
        if (dist !== 1) contiguous = false;
      }
    }
    const hasOverlap = overlapErrors.has(markerId);
    const connected = matchesEndpoints && contiguous && !hitsObstacleOrOtherMarker && !hasOverlap;
    const valid = connected && path2.length >= 6;
    let reason;
    if (hasOverlap) reason = "\u4E0E\u5176\u4ED6\u989C\u8272\u8DEF\u5F84\u91CD\u53E0/\u4EA4\u53C9";
    else if (hitsObstacleOrOtherMarker) reason = "\u8DEF\u5F84\u7A7F\u8FC7\u969C\u788D\u6216\u5176\u5B83\u6807\u8BB0";
    else if (!contiguous || !matchesEndpoints) reason = "\u672A\u5B8C\u6574\u8FDE\u63A5\u4E24\u4E2A\u540C\u8272\u6807\u8BB0";
    else if (path2.length < 6) reason = `\u4EC5 ${path2.length} \u683C\uFF08\u9700\u81F3\u5C11 6 \u683C\uFF09`;
    if (!valid) allValid = false;
    validations.push({
      markerId,
      endpoints,
      connected,
      length: path2.length,
      valid,
      reason
    });
  }
  return { validations, allValid, singletonsRemaining };
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var DEFAULT_TURN_SECONDS = 180;
var DEFAULT_PROOF_SECONDS = 300;
var ROOM_IDLE_TTL_MS = 30 * 60 * 1e3;
var VALID_MARKERS = /* @__PURE__ */ new Set(["X", "Y", ...PLAYER_COLORS]);
var VALID_AVATARS = new Set(DEVILS_PLAN_3_AVATARS.map((a) => a.id));
function sanitizeAvatarId(raw) {
  return typeof raw === "string" && VALID_AVATARS.has(raw) ? raw : DEFAULT_AVATAR_ID;
}
var rooms = /* @__PURE__ */ new Map();
var socketMeta = /* @__PURE__ */ new Map();
function sanitizeServerBoard(raw) {
  if (!raw || typeof raw !== "object") return null;
  const rows = Math.max(4, Math.min(15, Math.floor(Number(raw.rows) || 0)));
  const cols = Math.max(4, Math.min(15, Math.floor(Number(raw.cols) || 0)));
  if (rows < 4 || cols < 4) return null;
  if (!Array.isArray(raw.layout) || raw.layout.length !== rows) return null;
  const layout = [];
  for (let r = 0; r < rows; r++) {
    const row = raw.layout[r];
    if (!Array.isArray(row) || row.length !== cols) return null;
    layout.push(row.map((cell) => cell === "WALL" || cell === "VOID" ? cell : "EMPTY"));
  }
  const initialMarkers = [];
  if (Array.isArray(raw.initialMarkers)) {
    const seen = /* @__PURE__ */ new Set();
    const counts = {};
    for (const m of raw.initialMarkers) {
      if (!m || !m.pos || !VALID_MARKERS.has(m.id)) continue;
      const r = Math.floor(Number(m.pos.r));
      const c = Math.floor(Number(m.pos.c));
      if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
      if (layout[r][c] !== "EMPTY") continue;
      const k = `${r},${c}`;
      if (seen.has(k)) continue;
      if ((counts[m.id] ?? 0) >= 2) continue;
      seen.add(k);
      counts[m.id] = (counts[m.id] ?? 0) + 1;
      initialMarkers.push({ id: m.id, pos: { r, c } });
    }
  }
  return {
    id: String(raw.id || "custom").slice(0, 40),
    roundNumber: 1,
    name: String(raw.name || `\u81EA\u5B9A\u4E49\u68CB\u76D8 (${rows}\xD7${cols})`).slice(0, 32),
    subtitle: String(raw.subtitle || `${rows}\xD7${cols} \u81EA\u5B9A\u4E49\u68CB\u76D8`).slice(0, 48),
    rows,
    cols,
    layout,
    initialMarkers,
    strategyNote: String(raw.strategyNote || "\u623F\u4E3B\u81EA\u9009\u62D3\u6251\u68CB\u76D8\u3002").slice(0, 140),
    isCustom: true
  };
}
function getRoomBoard(room) {
  if (room.customBoard) {
    return {
      ...room.customBoard,
      roundNumber: room.roundIndex + 1
    };
  }
  return BOARD_PRESETS[room.roundIndex] ?? BOARD_PRESETS[0];
}
function formatDurationLabel(sec) {
  if (sec % 60 === 0) return `${sec / 60} \u5206\u949F`;
  return `${sec} \u79D2`;
}
function buildInitialMarkers(board) {
  const map = {};
  for (const m of board.initialMarkers) {
    map[keyOf(m.pos)] = m.id;
  }
  return map;
}
function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}
function generatePublicId() {
  const id = `pub_${Math.random().toString(36).slice(2, 10)}`;
  for (const r of rooms.values()) {
    if (r.publicId === id) return generatePublicId();
  }
  return id;
}
function findRoomByLookup(roomCode, roomId) {
  if (roomCode && roomCode.trim()) {
    return rooms.get(roomCode.trim().toUpperCase());
  }
  if (roomId && roomId.trim()) {
    const cleanId = roomId.trim();
    for (const r of rooms.values()) {
      if (r.publicId === cleanId && r.isPublic) return r;
    }
  }
  return void 0;
}
function sendWS(ws, msg) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}
function toPublicState(room, viewerSide) {
  const board = getRoomBoard(room);
  const hideInviteCode = room.isPublic && viewerSide !== "P1";
  const safeBanner = hideInviteCode && room.banner.includes(room.roomCode) ? room.banner.split(room.roomCode).join("\u516C\u5F00\u623F") : room.banner;
  return {
    roomId: room.publicId,
    roomCode: hideInviteCode ? "" : room.roomCode,
    isPublic: room.isPublic,
    spectatorCount: room.spectators.size,
    timerEnabled: room.timerEnabled,
    turnSeconds: room.turnSeconds,
    proofSeconds: room.proofSeconds,
    phase: room.phase,
    players: {
      P1: room.p1 ? {
        side: "P1",
        name: room.p1.name,
        avatarId: room.p1.avatarId,
        connected: room.p1.connected,
        uid: room.p1.uid
      } : null,
      P2: room.p2 ? {
        side: "P2",
        name: room.p2.name,
        avatarId: room.p2.avatarId,
        connected: room.p2.connected,
        uid: room.p2.uid
      } : null
    },
    scores: room.scores,
    roundIndex: room.roundIndex,
    board,
    previousLoser: room.previousLoser,
    roundHistory: room.roundHistory,
    activePlayer: room.activePlayer,
    turnCount: room.turnCount,
    markers: room.markers,
    lastMovedCoords: room.lastMovedCoords,
    provingPlayer: room.provingPlayer,
    challengerPlayer: room.challengerPlayer,
    proofInitialMarkers: room.proofInitialMarkers,
    proofHadSingletons: room.proofHadSingletons,
    proofPaths: room.proofPaths,
    remainingSeconds: room.remainingSeconds,
    coinResult: room.coinResult,
    banner: safeBanner,
    roundResult: room.roundResult
  };
}
function broadcastRoomState(room) {
  if (room.p1?.ws) {
    sendWS(room.p1.ws, { type: "room:state", room: toPublicState(room, "P1"), youAre: "P1" });
  }
  if (room.p2?.ws) {
    sendWS(room.p2.ws, { type: "room:state", room: toPublicState(room, "P2"), youAre: "P2" });
  }
  if (room.spectators.size > 0) {
    const spectatorState = toPublicState(room, null);
    for (const specWs of room.spectators) {
      sendWS(specWs, { type: "room:state", room: spectatorState, youAre: null });
    }
  }
}
function broadcastRoomFX(room, fx) {
  sendWS(room.p1?.ws, { type: "room:fx", fx });
  sendWS(room.p2?.ws, { type: "room:fx", fx });
  for (const specWs of room.spectators) {
    sendWS(specWs, { type: "room:fx", fx });
  }
}
function getPublicLobbyList() {
  const list = [];
  for (const room of rooms.values()) {
    if (!room.isPublic) continue;
    const count = (room.p1 ? 1 : 0) + (room.p2 ? 1 : 0);
    if (count === 0) continue;
    if (room.phase === "MATCH_OVER") continue;
    const board = getRoomBoard(room);
    list.push({
      roomId: room.publicId,
      hostName: room.p1?.name ?? "\u623F\u4E3B",
      playerCount: count,
      maxPlayers: 2,
      spectatorCount: room.spectators.size,
      roundNumber: board.roundNumber,
      boardName: board.name,
      turnSeconds: room.turnSeconds,
      proofSeconds: room.proofSeconds,
      timerEnabled: room.timerEnabled,
      phase: room.phase,
      scores: room.scores,
      createdAt: room.lastActivityAt
    });
  }
  return list.sort((a, b) => b.createdAt - a.createdAt);
}
function broadcastLobbyList() {
  const roomsList = getPublicLobbyList();
  for (const [ws, meta] of socketMeta.entries()) {
    if (meta.inLobby && ws.readyState === WebSocket.OPEN) {
      sendWS(ws, { type: "lobby:list", rooms: roomsList });
    }
  }
}
function finishServerRound(room, winner, reason) {
  const board = getRoomBoard(room);
  const loser = winner === "P1" ? "P2" : "P1";
  const outcome = {
    roundNumber: board.roundNumber,
    boardName: board.name,
    winner,
    reason
  };
  room.scores = { ...room.scores, [winner]: room.scores[winner] + 1 };
  room.phase = room.scores.P1 >= 3 || room.scores.P2 >= 3 ? "MATCH_OVER" : "ROUND_OVER";
  room.previousLoser = loser;
  room.roundResult = outcome;
  room.roundHistory = [...room.roundHistory, outcome];
  room.banner = reason;
  room.lastActivityAt = Date.now();
  broadcastRoomState(room);
  broadcastRoomFX(room, {
    type: "WIN",
    actor: winner,
    colorHex: "#F59E0B",
    label: "+1 \u5206"
  });
  broadcastLobbyList();
}
function startNextRoundOnRoom(room, nextIdx) {
  room.roundIndex = room.customBoard ? nextIdx : Math.max(0, Math.min(BOARD_PRESETS.length - 1, nextIdx));
  const board = getRoomBoard(room);
  room.markers = buildInitialMarkers(board);
  room.lastMovedCoords = [];
  room.proofInitialMarkers = {};
  room.proofHadSingletons = false;
  room.proofPaths = {};
  room.turnCount = 0;
  room.remainingSeconds = room.turnSeconds;
  room.coinResult = null;
  room.roundResult = null;
  room.phase = "ORDER_SELECT";
  room.banner = `\u7B2C ${board.roundNumber} \u5C40\u68CB\u76D8\uFF08${board.name}\uFF09\u5DF2\u63ED\u6653\uFF0C\u6B63\u5728\u51B3\u5B9A\u5148\u540E\u624B\u3002`;
  room.lastActivityAt = Date.now();
  broadcastRoomState(room);
  broadcastLobbyList();
}
async function bootstrap() {
  const app = express();
  app.use(express.json());
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws) => {
    socketMeta.set(ws, { roomCode: null, side: null, isSpectator: false, inLobby: true });
    sendWS(ws, { type: "lobby:list", rooms: getPublicLobbyList() });
    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const meta = socketMeta.get(ws) ?? {
        roomCode: null,
        side: null,
        isSpectator: false,
        inLobby: true
      };
      if (msg.type === "lobby:subscribe") {
        meta.inLobby = true;
        socketMeta.set(ws, meta);
        sendWS(ws, { type: "lobby:list", rooms: getPublicLobbyList() });
        return;
      }
      if (msg.type === "lobby:create") {
        const wantsPublic = Boolean(msg.isPublic);
        if (wantsPublic && !msg.isVerifiedUser) {
          sendWS(ws, {
            type: "room:error",
            code: "AUTH_REQUIRED",
            message: "\u521B\u5EFA\u516C\u5F00\u623F\u95F4\u9700\u5148\u5B8C\u6210\u90AE\u7BB1\u9A8C\u8BC1\u6CE8\u518C\u5E76\u767B\u5F55\u3002"
          });
          return;
        }
        const cleanName = (msg.playerName || "\u73A9\u5BB6 1").trim().slice(0, 16) || "\u73A9\u5BB6 1";
        const code = generateRoomCode();
        const publicId = generatePublicId();
        const customBoard = sanitizeServerBoard(msg.customBoard);
        const requestedStart = typeof msg.startRoundIndex === "number" ? Math.max(0, Math.min(BOARD_PRESETS.length - 1, Math.floor(msg.startRoundIndex))) : 0;
        const roundIdx = customBoard ? 0 : requestedStart;
        const turnSeconds = typeof msg.turnSeconds === "number" ? Math.max(30, Math.min(1800, Math.floor(msg.turnSeconds))) : DEFAULT_TURN_SECONDS;
        const proofSeconds = typeof msg.proofSeconds === "number" ? Math.max(60, Math.min(1800, Math.floor(msg.proofSeconds))) : DEFAULT_PROOF_SECONDS;
        const safeUid = msg.isVerifiedUser && typeof msg.userUid === "string" && msg.userUid.trim() ? msg.userUid.trim().slice(0, 128) : null;
        const room2 = {
          publicId,
          roomCode: code,
          isPublic: wantsPublic,
          timerEnabled: Boolean(msg.timerEnabled),
          turnSeconds,
          proofSeconds,
          initialRoundIndex: roundIdx,
          customBoard,
          phase: "WAITING",
          p1: {
            token: msg.playerToken,
            name: cleanName,
            avatarId: sanitizeAvatarId(msg.avatarId),
            uid: safeUid,
            connected: true,
            ws
          },
          p2: null,
          spectators: /* @__PURE__ */ new Set(),
          scores: { P1: 0, P2: 0 },
          roundIndex: roundIdx,
          previousLoser: null,
          roundHistory: [],
          activePlayer: "P1",
          turnCount: 0,
          markers: {},
          lastMovedCoords: [],
          provingPlayer: "P1",
          challengerPlayer: "P2",
          proofInitialMarkers: {},
          proofHadSingletons: false,
          proofPaths: {},
          remainingSeconds: turnSeconds,
          coinResult: null,
          banner: wantsPublic ? `\u516C\u5F00\u5BF9\u5C40\u5BA4\u5DF2\u521B\u5EFA\uFF0C\u7B49\u5F85\u6311\u6218\u8005\u52A0\u5165...` : `\u623F\u95F4 ${code} \u5DF2\u521B\u5EFA\uFF0C\u7B49\u5F85\u5BF9\u624B\u52A0\u5165...`,
          roundResult: null,
          lastActivityAt: Date.now()
        };
        room2.markers = buildInitialMarkers(getRoomBoard(room2));
        rooms.set(code, room2);
        socketMeta.set(ws, { roomCode: code, side: "P1", isSpectator: false, inLobby: false });
        broadcastRoomState(room2);
        broadcastLobbyList();
        return;
      }
      if (msg.type === "lobby:spectate") {
        const room2 = findRoomByLookup(msg.roomCode, msg.roomId);
        if (!room2) {
          sendWS(ws, {
            type: "room:error",
            code: "ROOM_NOT_FOUND",
            message: "\u672A\u627E\u5230\u53EF\u89C2\u6218\u7684\u623F\u95F4\uFF0C\u53EF\u80FD\u5DF2\u5173\u95ED\u6216\u89E3\u6563\u3002"
          });
          return;
        }
        if (meta.roomCode && meta.isSpectator) {
          const prevRoom = rooms.get(meta.roomCode);
          if (prevRoom && prevRoom !== room2) {
            prevRoom.spectators.delete(ws);
            broadcastRoomState(prevRoom);
          }
        }
        room2.spectators.add(ws);
        socketMeta.set(ws, {
          roomCode: room2.roomCode,
          side: null,
          isSpectator: true,
          inLobby: false
        });
        broadcastRoomState(room2);
        broadcastLobbyList();
        return;
      }
      if (msg.type === "lobby:join" || msg.type === "room:reconnect") {
        const room2 = findRoomByLookup(msg.roomCode, msg.roomId);
        if (!room2) {
          sendWS(ws, {
            type: "room:error",
            code: "ROOM_NOT_FOUND",
            message: msg.roomCode ? `\u672A\u627E\u5230\u623F\u95F4 ${msg.roomCode.trim().toUpperCase()}\uFF0C\u53EF\u80FD\u5DF2\u5173\u95ED\u6216\u8D85\u65F6\u89E3\u6563\u3002` : "\u672A\u627E\u5230\u8BE5\u516C\u5F00\u623F\u95F4\uFF0C\u53EF\u80FD\u5DF2\u5173\u95ED\u6216\u8D85\u65F6\u89E3\u6563\u3002"
          });
          return;
        }
        const code = room2.roomCode;
        const cleanName = (msg.playerName || "\u6311\u6218\u8005").trim().slice(0, 16) || "\u6311\u6218\u8005";
        const safeUid = msg.isVerifiedUser && typeof msg.userUid === "string" && msg.userUid.trim() ? msg.userUid.trim().slice(0, 128) : null;
        room2.lastActivityAt = Date.now();
        if (room2.p1 && room2.p1.token === msg.playerToken) {
          room2.spectators.delete(ws);
          room2.p1.ws = ws;
          room2.p1.connected = true;
          if (cleanName) room2.p1.name = cleanName;
          if (msg.avatarId) room2.p1.avatarId = sanitizeAvatarId(msg.avatarId);
          if (safeUid) room2.p1.uid = safeUid;
          socketMeta.set(ws, { roomCode: code, side: "P1", isSpectator: false, inLobby: false });
          broadcastRoomState(room2);
          return;
        }
        if (room2.p2 && room2.p2.token === msg.playerToken) {
          room2.spectators.delete(ws);
          room2.p2.ws = ws;
          room2.p2.connected = true;
          if (cleanName) room2.p2.name = cleanName;
          if (msg.avatarId) room2.p2.avatarId = sanitizeAvatarId(msg.avatarId);
          if (safeUid) room2.p2.uid = safeUid;
          socketMeta.set(ws, { roomCode: code, side: "P2", isSpectator: false, inLobby: false });
          broadcastRoomState(room2);
          return;
        }
        if (msg.type === "room:reconnect") {
          sendWS(ws, {
            type: "room:error",
            code: "ROOM_NOT_FOUND",
            message: "\u91CD\u8FDE\u4F1A\u8BDD\u5DF2\u8FC7\u671F\u3002"
          });
          return;
        }
        if (room2.isPublic && !msg.isVerifiedUser) {
          sendWS(ws, {
            type: "room:error",
            code: "AUTH_REQUIRED",
            message: "\u53C2\u52A0\u516C\u5F00\u623F\u95F4\u9700\u5148\u5B8C\u6210\u90AE\u7BB1\u9A8C\u8BC1\u6CE8\u518C\u5E76\u767B\u5F55\uFF08\u672A\u6CE8\u518C\u7528\u6237\u53EF\u70B9\u51FB\u89C2\u6218\uFF09\u3002"
          });
          return;
        }
        if (!room2.p2) {
          room2.spectators.delete(ws);
          room2.p2 = {
            token: msg.playerToken,
            name: cleanName,
            avatarId: sanitizeAvatarId(msg.avatarId),
            uid: safeUid,
            connected: true,
            ws
          };
          socketMeta.set(ws, { roomCode: code, side: "P2", isSpectator: false, inLobby: false });
          if (room2.phase === "WAITING") {
            room2.phase = "ORDER_SELECT";
            room2.banner = `${cleanName} \u5DF2\u52A0\u5165\u623F\u95F4\uFF01\u8BF7\u51B3\u5B9A\u7B2C ${room2.roundIndex + 1} \u5C40\u5148\u540E\u624B\u3002`;
          }
          broadcastRoomState(room2);
          broadcastLobbyList();
          return;
        }
        sendWS(ws, {
          type: "room:error",
          code: "ROOM_FULL",
          message: "\u8BE5\u623F\u95F4\u5DF2\u6EE1\uFF082/2\uFF09\uFF0C\u4F60\u53EF\u4EE5\u70B9\u51FB\u300C\u89C2\u6218\u300D\u5B9E\u65F6\u89C2\u770B\u672C\u573A\u5BF9\u5C40\u3002"
        });
        return;
      }
      if (msg.type === "room:leave") {
        if (meta.roomCode && meta.isSpectator && !meta.side) {
          const room2 = rooms.get(meta.roomCode);
          if (room2) {
            room2.spectators.delete(ws);
            broadcastRoomState(room2);
          }
          socketMeta.set(ws, { roomCode: null, side: null, isSpectator: false, inLobby: true });
          broadcastLobbyList();
          return;
        }
        if (meta.roomCode && meta.side) {
          const room2 = rooms.get(meta.roomCode);
          if (room2) {
            const leaverSide = meta.side;
            const leaverSlot = leaverSide === "P1" ? room2.p1 : room2.p2;
            const winnerSide = leaverSide === "P1" ? "P2" : "P1";
            const winnerSlot = winnerSide === "P1" ? room2.p1 : room2.p2;
            if (room2.phase === "WAITING") {
              if (leaverSide === "P1" && !room2.p2) {
                for (const specWs of room2.spectators) {
                  sendWS(specWs, {
                    type: "room:error",
                    code: "ROOM_NOT_FOUND",
                    message: "\u623F\u4E3B\u5DF2\u53D6\u6D88\u8BE5\u623F\u95F4\u3002"
                  });
                  socketMeta.set(specWs, {
                    roomCode: null,
                    side: null,
                    isSpectator: false,
                    inLobby: true
                  });
                }
                rooms.delete(room2.roomCode);
              } else {
                if (leaverSide === "P2") {
                  room2.p2 = null;
                } else if (room2.p1) {
                  room2.p1.connected = false;
                  room2.p1.ws = null;
                }
                broadcastRoomState(room2);
              }
            } else if (room2.phase === "ORDER_SELECT" && room2.roundIndex === 0 && room2.roundHistory.length === 0) {
              if (leaverSide === "P2") {
                room2.p2 = null;
                room2.phase = "WAITING";
                room2.coinResult = null;
                room2.banner = "\u5BF9\u624B\u5DF2\u9000\u51FA\u623F\u95F4\uFF0C\u7EE7\u7EED\u7B49\u5F85\u65B0\u73A9\u5BB6\u52A0\u5165...";
                room2.lastActivityAt = Date.now();
                broadcastRoomState(room2);
              } else if (room2.p2 && room2.p2.connected && room2.p2.ws) {
                const promotedWs = room2.p2.ws;
                room2.p1 = room2.p2;
                room2.p2 = null;
                room2.phase = "WAITING";
                room2.coinResult = null;
                room2.banner = "\u539F\u623F\u4E3B\u5DF2\u9000\u51FA\uFF0C\u4F60\u5DF2\u6210\u4E3A\u65B0\u623F\u4E3B\uFF0C\u7B49\u5F85\u5176\u4ED6\u73A9\u5BB6\u52A0\u5165...";
                room2.lastActivityAt = Date.now();
                socketMeta.set(promotedWs, {
                  roomCode: room2.roomCode,
                  side: "P1",
                  isSpectator: false,
                  inLobby: false
                });
                broadcastRoomState(room2);
              } else {
                for (const specWs of room2.spectators) {
                  sendWS(specWs, {
                    type: "room:error",
                    code: "ROOM_NOT_FOUND",
                    message: "\u623F\u4E3B\u5DF2\u5173\u95ED\u8BE5\u623F\u95F4\u3002"
                  });
                  socketMeta.set(specWs, {
                    roomCode: null,
                    side: null,
                    isSpectator: false,
                    inLobby: true
                  });
                }
                rooms.delete(room2.roomCode);
              }
            } else if (room2.phase === "MATCH_OVER") {
              if (leaverSlot) {
                leaverSlot.connected = false;
                leaverSlot.ws = null;
                leaverSlot.token = "";
              }
              if (!room2.p1?.ws && !room2.p2?.ws && room2.spectators.size === 0) {
                rooms.delete(room2.roomCode);
              } else {
                broadcastRoomState(room2);
              }
            } else {
              const board2 = getRoomBoard(room2);
              const leaverName = leaverSlot?.name ?? (leaverSide === "P1" ? "\u73A9\u5BB6 1" : "\u73A9\u5BB6 2");
              const winnerName = winnerSlot?.name ?? (winnerSide === "P1" ? "\u73A9\u5BB6 1" : "\u73A9\u5BB6 2");
              if (leaverSlot) {
                leaverSlot.connected = false;
                leaverSlot.ws = null;
                leaverSlot.token = "";
              }
              const reason = `${leaverName} \u4E3B\u52A8\u8BA4\u8F93\u9000\u51FA\u5BF9\u5C40\uFF08\u81EA\u52A8\u5224\u8D1F\uFF09\uFF0C${winnerName} \u76F4\u63A5\u83B7\u80DC\uFF01`;
              const outcome = {
                roundNumber: board2.roundNumber,
                boardName: board2.name,
                winner: winnerSide,
                reason
              };
              room2.scores = {
                ...room2.scores,
                [winnerSide]: Math.max(3, room2.scores[winnerSide])
              };
              room2.phase = "MATCH_OVER";
              room2.previousLoser = leaverSide;
              room2.roundResult = outcome;
              room2.roundHistory = [...room2.roundHistory, outcome];
              room2.banner = reason;
              room2.lastActivityAt = Date.now();
              broadcastRoomState(room2);
              broadcastRoomFX(room2, {
                type: "WIN",
                actor: winnerSide,
                colorHex: "#F59E0B",
                label: "\u5BF9\u65B9\u8BA4\u8F93\u9000\u51FA \xB7 \u81EA\u52A8\u83B7\u80DC\uFF01"
              });
            }
          }
        }
        socketMeta.set(ws, { roomCode: null, side: null, isSpectator: false, inLobby: true });
        broadcastLobbyList();
        return;
      }
      if (!meta.roomCode || !meta.side) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const side = meta.side;
      const board = getRoomBoard(room);
      room.lastActivityAt = Date.now();
      if (msg.type === "room:update_profile") {
        const slot = side === "P1" ? room.p1 : room.p2;
        if (slot) {
          const clean = (msg.playerName || "").trim().slice(0, 16);
          if (clean) slot.name = clean;
          if (msg.avatarId) slot.avatarId = sanitizeAvatarId(msg.avatarId);
          broadcastRoomState(room);
          broadcastLobbyList();
        }
        return;
      }
      if (msg.type === "room:coin_flip") {
        if (room.phase !== "ORDER_SELECT" || room.coinResult !== null) return;
        room.coinResult = Math.random() < 0.5 ? "P1" : "P2";
        broadcastRoomState(room);
        return;
      }
      if (msg.type === "room:select_order") {
        if (room.phase !== "ORDER_SELECT") return;
        if (room.previousLoser && room.previousLoser !== side) {
          sendWS(ws, { type: "room:error", message: "\u9700\u7531\u4E0A\u4E00\u5C40\u8D25\u8005\u51B3\u5B9A\u5148\u540E\u624B\u3002" });
          return;
        }
        room.activePlayer = msg.firstPlayer;
        room.turnCount = 0;
        room.remainingSeconds = room.turnSeconds;
        room.phase = "PLAYING";
        const firstName = msg.firstPlayer === "P1" ? room.p1?.name ?? "\u73A9\u5BB6 1" : room.p2?.name ?? "\u73A9\u5BB6 2";
        room.banner = `${firstName} \u5148\u624B\uFF01\u9996\u56DE\u5408\u8BF7\u5728\u68CB\u76D8\u4E0A\u653E\u7F6E 1 \u679A\u6807\u8BB0\u3002`;
        broadcastRoomState(room);
        broadcastLobbyList();
        return;
      }
      if (msg.type === "room:place") {
        if (room.phase !== "PLAYING" || room.activePlayer !== side) return;
        const required = room.turnCount === 0 ? 1 : 2;
        if (!Array.isArray(msg.placements) || msg.placements.length !== required) return;
        const usage = getColorUsage(room.markers);
        const seenColors = /* @__PURE__ */ new Set();
        const seenKeys = /* @__PURE__ */ new Set();
        for (const pl of msg.placements) {
          if (!PLAYER_COLORS.includes(pl.markerId)) return;
          if (seenColors.has(pl.markerId)) return;
          seenColors.add(pl.markerId);
          if (usage[pl.markerId] >= 2) return;
          if (!isPlayableCell(board, pl.pos)) return;
          const k = keyOf(pl.pos);
          if (room.markers[k] || seenKeys.has(k)) return;
          seenKeys.add(k);
        }
        const movedCoords = [];
        for (const pl of msg.placements) {
          room.markers[keyOf(pl.pos)] = pl.markerId;
          movedCoords.push(pl.pos);
        }
        const moverName = side === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
        const nextSide = side === "P1" ? "P2" : "P1";
        const nextName = nextSide === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
        const placedText = msg.placements.map((p) => `${p.markerId}(${p.pos.r},${p.pos.c})`).join("\u3001");
        room.lastMovedCoords = movedCoords;
        room.turnCount += 1;
        room.activePlayer = nextSide;
        room.remainingSeconds = room.turnSeconds;
        room.banner = `${moverName} \u843D\u5B50 ${placedText}\u3002\u8F6E\u5230 ${nextName} \u884C\u52A8\u3002`;
        const lastColorHex = MARKERS[msg.placements[msg.placements.length - 1].markerId].hex;
        broadcastRoomState(room);
        broadcastRoomFX(room, {
          type: "PLACE",
          actor: side,
          colorHex: lastColorHex,
          coords: movedCoords
        });
        return;
      }
      if (msg.type === "room:challenge") {
        if (room.phase !== "PLAYING" || room.turnCount === 0 || room.activePlayer !== side) return;
        const challenger = side;
        const prover = side === "P1" ? "P2" : "P1";
        const challengerName = challenger === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
        const proverName = prover === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
        room.phase = "PROOF";
        room.challengerPlayer = challenger;
        room.provingPlayer = prover;
        room.proofInitialMarkers = { ...room.markers };
        room.proofHadSingletons = getSingletons(room.markers).length > 0;
        room.proofPaths = {};
        room.remainingSeconds = room.proofSeconds;
        room.banner = `${challengerName} \u5BA3\u5E03\u201C\u4E0D\u53EF\u80FD\u201D\uFF01${proverName} \u987B\u5728 ${formatDurationLabel(room.proofSeconds)}\u5185\u5B8C\u6210\u73B0\u573A\u8BC1\u660E\u3002`;
        broadcastRoomState(room);
        broadcastRoomFX(room, {
          type: "CHALLENGE",
          actor: challenger,
          colorHex: "#F43F5E",
          label: "\u4E0D\u53EF\u80FD\uFF01"
        });
        broadcastLobbyList();
        return;
      }
      if (msg.type === "room:proof_place") {
        if (room.phase !== "PROOF" || room.provingPlayer !== side) return;
        const singletons = getSingletons(room.markers);
        if (!singletons.includes(msg.markerId)) return;
        if (!isPlayableCell(board, msg.pos)) return;
        const k = keyOf(msg.pos);
        if (room.markers[k]) return;
        room.markers[k] = msg.markerId;
        broadcastRoomState(room);
        broadcastRoomFX(room, {
          type: "PLACE",
          actor: side,
          colorHex: MARKERS[msg.markerId].hex,
          coords: [msg.pos]
        });
        return;
      }
      if (msg.type === "room:proof_remove") {
        if (room.phase !== "PROOF" || room.provingPlayer !== side) return;
        const k = keyOf(msg.pos);
        if (room.proofInitialMarkers[k] || !room.markers[k]) return;
        const removedId = room.markers[k];
        delete room.markers[k];
        delete room.proofPaths[removedId];
        broadcastRoomState(room);
        return;
      }
      if (msg.type === "room:proof_reset_singletons") {
        if (room.phase !== "PROOF" || room.provingPlayer !== side) return;
        const restored = { ...room.proofInitialMarkers };
        const singletons = getSingletons(restored);
        room.markers = restored;
        for (const s of singletons) {
          delete room.proofPaths[s];
        }
        broadcastRoomState(room);
        return;
      }
      if (msg.type === "room:proof_path") {
        if (room.phase !== "PROOF" || room.provingPlayer !== side) return;
        const prevLen = room.proofPaths[msg.markerId]?.length ?? 0;
        room.proofPaths = { ...room.proofPaths, [msg.markerId]: msg.path };
        const endpoints = Object.entries(room.markers).filter(([, v]) => v === msg.markerId).map(([k]) => k);
        const justLinked = endpoints.length === 2 && msg.path.length >= 6 && prevLen < msg.path.length && (keyOf(msg.path[0]) === endpoints[0] && keyOf(msg.path[msg.path.length - 1]) === endpoints[1] || keyOf(msg.path[0]) === endpoints[1] && keyOf(msg.path[msg.path.length - 1]) === endpoints[0]);
        const oppWs = side === "P1" ? room.p2?.ws : room.p1?.ws;
        sendWS(oppWs, { type: "room:proof_sync", proofPaths: room.proofPaths });
        for (const specWs of room.spectators) {
          sendWS(specWs, { type: "room:proof_sync", proofPaths: room.proofPaths });
        }
        if (justLinked) {
          const fxPayload = {
            type: "PAIR_LINKED",
            actor: side,
            colorHex: MARKERS[msg.markerId].hex,
            label: `${msg.markerId} \u8FDE\u901A \xB7 ${msg.path.length}\u683C \u2713`
          };
          sendWS(oppWs, { type: "room:fx", fx: fxPayload });
          for (const specWs of room.spectators) {
            sendWS(specWs, { type: "room:fx", fx: fxPayload });
          }
        }
        return;
      }
      if (msg.type === "room:proof_clear_all") {
        if (room.phase !== "PROOF" || room.provingPlayer !== side) return;
        room.proofPaths = {};
        broadcastRoomState(room);
        return;
      }
      if (msg.type === "room:proof_submit") {
        if (room.phase !== "PROOF" || room.provingPlayer !== side) return;
        if (msg.proofPaths && typeof msg.proofPaths === "object") {
          room.proofPaths = msg.proofPaths;
        }
        const check = validateProofPaths(board, room.markers, room.proofPaths);
        if (!check.allValid) {
          sendWS(ws, { type: "room:error", message: "\u8BC1\u660E\u8DEF\u5F84\u5C1A\u4E0D\u5B8C\u6574\u6216\u5B58\u5728\u957F\u5EA6\u4E0D\u8DB3 6 \u683C\u7684\u8FDE\u7EBF\u3002" });
          return;
        }
        const proverName = side === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
        finishServerRound(room, side, `${proverName} \u73B0\u573A\u8BC1\u660E\u6210\u529F\uFF01\u5168\u90E8\u8DEF\u5F84 \u2265 6 \u683C\u4E14\u4E92\u4E0D\u76F8\u4EA4\u3002`);
        return;
      }
      if (msg.type === "room:proof_concede") {
        if (room.phase !== "PROOF" || room.provingPlayer !== side) return;
        const proverName = side === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
        const challengerName = room.challengerPlayer === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
        finishServerRound(
          room,
          room.challengerPlayer,
          `${proverName} \u653E\u5F03\u8BC1\u660E\uFF0C${challengerName} \u6311\u6218\u6210\u529F\u5F97 1 \u5206\uFF01`
        );
        return;
      }
      if (msg.type === "room:next_round") {
        if (room.phase !== "ROUND_OVER") return;
        const nextIdx = room.customBoard ? room.roundIndex + 1 : Math.min(room.roundIndex + 1, BOARD_PRESETS.length - 1);
        startNextRoundOnRoom(room, nextIdx);
        return;
      }
      if (msg.type === "room:rematch") {
        if (room.phase !== "MATCH_OVER") return;
        room.scores = { P1: 0, P2: 0 };
        room.previousLoser = null;
        room.roundHistory = [];
        startNextRoundOnRoom(room, room.initialRoundIndex);
        return;
      }
    });
    ws.on("close", () => {
      const meta = socketMeta.get(ws);
      socketMeta.delete(ws);
      if (meta?.roomCode) {
        const room = rooms.get(meta.roomCode);
        if (room) {
          if (meta.isSpectator) {
            room.spectators.delete(ws);
          }
          if (meta.side === "P1" && room.p1?.ws === ws) {
            room.p1.connected = false;
            room.p1.ws = null;
          }
          if (meta.side === "P2" && room.p2?.ws === ws) {
            room.p2.connected = false;
            room.p2.ws = null;
          }
          broadcastRoomState(room);
          broadcastLobbyList();
        }
      }
    });
  });
  setInterval(() => {
    const now = Date.now();
    let lobbyDirty = false;
    for (const [code, room] of rooms.entries()) {
      const anyConnected = Boolean(room.p1?.connected || room.p2?.connected || room.spectators.size > 0);
      if (!anyConnected && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
        rooms.delete(code);
        lobbyDirty = true;
        continue;
      }
      if (room.timerEnabled && (room.phase === "PLAYING" || room.phase === "PROOF" || room.phase === "ORDER_SELECT" && room.previousLoser !== null)) {
        room.remainingSeconds = Math.max(0, room.remainingSeconds - 1);
        const tickMsg = {
          type: "room:tick",
          remainingSeconds: room.remainingSeconds,
          phase: room.phase
        };
        sendWS(room.p1?.ws, tickMsg);
        sendWS(room.p2?.ws, tickMsg);
        for (const specWs of room.spectators) {
          sendWS(specWs, tickMsg);
        }
        if (room.remainingSeconds === 0) {
          if (room.phase === "ORDER_SELECT" && room.previousLoser) {
            const winner = room.previousLoser === "P1" ? "P2" : "P1";
            const loserName = room.previousLoser === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
            finishServerRound(
              room,
              winner,
              `${loserName} \u9009\u62E9\u5148\u540E\u624B\u8D85\u8FC7 ${formatDurationLabel(room.turnSeconds)}\uFF0C\u8D85\u65F6\u5224\u8D1F\uFF01`
            );
          } else if (room.phase === "PLAYING") {
            const winner = room.activePlayer === "P1" ? "P2" : "P1";
            const loserName = room.activePlayer === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
            finishServerRound(
              room,
              winner,
              `${loserName} \u601D\u8003\u8D85\u8FC7 ${formatDurationLabel(room.turnSeconds)}\uFF0C\u8D85\u65F6\u5224\u8D1F\uFF01`
            );
          } else {
            const proverName = room.provingPlayer === "P1" ? room.p1?.name ?? "P1" : room.p2?.name ?? "P2";
            finishServerRound(
              room,
              room.challengerPlayer,
              `${proverName} ${formatDurationLabel(room.proofSeconds)}\u8BC1\u660E\u8D85\u65F6\uFF0C\u6311\u6218\u65B9\u5BA3\u5E03\u201C\u4E0D\u53EF\u80FD\u201D\u6210\u529F\uFF01`
            );
          }
        }
      }
    }
    if (lobbyDirty) {
      broadcastLobbyList();
    }
  }, 1e3);
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Color Link server listening on http://0.0.0.0:${PORT}`);
  });
}
bootstrap();
