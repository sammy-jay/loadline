/** The stock sheet in the import screens: 248 rows, 12 that need a fix and 5 already in Loadline. */
export const SAMPLE_FILE = "Okun stock 2026.xlsx";
export const SAMPLE_SHEET = "Stock";
export const SAMPLE_COLUMNS = ["Item description", "S/N", "Loc", "Qty", "Min lvl", "Date in", "Remarks"];

const NAMES = ["Shackle, 12 t", "Wire sling, 2 m", "Filter element", "O-ring kit", "Hex bolt, M20", "Ball valve, 2 in", "Check valve, 3 in", "Pressure gauge", "Bearing, 6310", "V-belt, B60", "Grease, 18 kg", "Pump seal", "Coupling, 4 in", "Flange, 6 in", "Gasket, 6 in", "Relief valve", "Air hose, 20 m", "Welding rod, 5 kg", "Cable tray", "LED floodlight", "Fire blanket", "Safety boots", "Work gloves", "Hard hat", "Ear plugs, box", "Rope, 50 m", "Tarpaulin", "Drum pump", "Pipe wrench, 24 in", "Torque wrench"];
const TAGS = ["SHC", "WSL", "FLT", "ORK", "HXB", "BLV", "CKV", "PGA", "BRG", "VBT", "GRS", "PSL", "CPL", "FLG", "GSK", "RLV", "AHS", "WRD", "CTR", "LED", "FBL", "SBT", "GLV", "HHT", "EPL", "RPE", "TRP", "DPM", "PWR", "TQW"];
const Y = "Onne yard", R = "Okun Alpha";
/** Numbered as in the sheet, where row 1 holds the headings. */
const SET: Record<number, string[]> = {
  2: ["Barite 25kg", "BRT-2611", Y, "420", "800", "03/12/2026", "Keep dry"],
  3: ["Gate valve 4in", "VLV-44710", Y, "2", "6", "26/12/2026", ""],
  4: ["Harness", "HRN-0201", Y, "14", "40", "14/11/2026", ""],
  5: ["Empty gas racks", "GRK-0010", Y, "8", "6", "02/11/2026", ""],
  6: ["Hydraulic hose, 1 in", "HYD-7731", R, "52", "30", "27/12/2026", "In metres"],
  14: ["Gate valve, 4 in", "VLV-44802", Y, "six", "4", "09/12/2026", ""],
  22: ["Safety harness", "HRN-0233", "Onne yrd", "18", "10", "11/12/2026", ""],
  37: ["Shaker screen", "SHK-2044", R, "8", "4", "31/11/2026", ""],
  52: ["Drill bit, 12 1/4 in", "BIT-0091", R, "2", "1", "17/12/2026", "Checked"],
  53: ["Drill bit, 12 1/4 in", "BIT-0091", R, "1", "1", "17/12/2026", ""],
  88: ["Lube oil, drums", "LUB-0310", Y, "12", "", "05/12/2026", ""],
  120: ["Cement, 50 kg bags", "CEM-0077", Y, "-40", "100", "09/12/2026", ""],
  141: ["Chain block, 5 t", "CHB-0412", "Okun Alfa", "3", "2", "21/11/2026", ""],
  163: ["Mud mixer paddle", "MMP-0109", R, "ten", "4", "02/12/2026", ""],
  178: ["Diesel filter", "DFL-2207", Y, "24", "", "08/12/2026", ""],
  196: ["Wellhead gasket", "WHG-0031", R, "n/a", "6", "12/12/2026", "Ask Sola"],
  214: ["Fire extinguisher, 9 kg", "FEX-0518", "Warri store", "16", "12", "30/11/2026", ""],
  233: ["Drill collar, 8 in", "DCL-0016", R, "4", "2", "30/02/2026", ""],
};
const LOW = new Set([19, 44, 61, 97, 133, 188, 58, 110, 171]);
export const SAMPLE_ROWS: string[][] = Array.from({ length: 248 }, (_, n) => {
  const row = n + 2;
  if (SET[row]) return SET[row];
  const i = (row * 7) % NAMES.length, rig = [58, 110, 171].includes(row) || (row % 10 > 6 && !LOW.has(row) && row < 249), min = 2 + ((row * 3) % 12);
  const on = `${String(1 + ((row * 5) % 28)).padStart(2, "0")}/${row % 2 ? "11" : "10"}/2026`;
  return [NAMES[i], `${TAGS[i]}-${String(1000 + row * 13)}`, rig ? R : Y, String(LOW.has(row) ? min - 1 : min * 2 + (row % 5)), String(min), on, ""];
});
