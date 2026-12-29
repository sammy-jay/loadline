import { eq } from "drizzle-orm";
import type { DB } from "./index";
import * as t from "./schema";
import { SAMPLE_COLUMNS, SAMPLE_FILE, SAMPLE_ROWS, SAMPLE_SHEET } from "./sample";
import { matchColumns } from "@/lib/import";
import { hashPassword } from "@/lib/passwords";
import { moment, addDays, dayNumber } from "@/lib/dates";
import { AGO_SERVICES } from "@/lib/ago";

export const DEMO_EMAIL = "tari@marlinridge.example";
export const DEMO_PASSWORD = "loadline-demo";

/** Shares one sample day over the services. The generator takes whatever the others leave. */
function sampleUse(d: { companyId: number; siteId: number; on: string; used: number }, services: { id: number; name: string }[]) {
  const n = dayNumber(d.on), today = d.on === "2026-12-28";
  const rentals = today ? 300 : [620, 700, 540, 660, 580, 640, 720][n % 7], cranes = today ? 200 : [420, null, 350, 480, 200, 390, 310][n % 7];
  const trucks = today ? 50 : [180, 150, 210, 50, 160, 120, 190][n % 7], cleaning = today ? 30 : n % 3 ? null : [30, 60, 45][n % 4 % 3], camp = today ? 120 : 220 + ((n * 7) % 9) * 10;
  const rest = d.used - rentals - (cranes ?? 0) - trucks - (cleaning ?? 0) - camp;
  const notes: Record<string, string> = today ? { Cranes: "Crane 2, casing lifts", "Company trucks": "Truck 4, crew change", Cleaning: "Mud pit" } : { Cleaning: n % 2 ? "Mud pit" : "Deck and shakers" };
  return AGO_SERVICES.flatMap((name, i) => {
    const litres = [rest, rentals, cranes, trucks, cleaning, camp][i], service = services.find((s) => s.name === name);
    return litres === null || !service ? [] : [{ companyId: d.companyId, siteId: d.siteId, on: d.on, serviceId: service.id, litres, note: notes[name] ?? null, by: "Ebi Okoro" }];
  });
}
/** A sample company made before use was kept by service gets its December split, unless someone already started. */
async function splitOldDays(db: DB) {
  const [co] = await db.select({ id: t.users.companyId }).from(t.users).where(eq(t.users.email, DEMO_EMAIL));
  const [any] = await db.select({ id: t.agoUses.id }).from(t.agoUses).where(eq(t.agoUses.companyId, co.id)).limit(1);
  if (any) return;
  const services = await db.select().from(t.agoServices).where(eq(t.agoServices.companyId, co.id));
  const days = (await db.select().from(t.agoDays).where(eq(t.agoDays.companyId, co.id))).filter((d) => d.on.startsWith("2026-12") && d.used >= 3000);
  const rows = days.flatMap((d) => sampleUse(d, services));
  if (rows.length) await db.insert(t.agoUses).values(rows).onConflictDoNothing();
}

/** The sample company from the design. All people, companies and prices are made up. */
export async function seedDemo(db: DB) {
  const [found] = await db.select({ id: t.users.id }).from(t.users).where(eq(t.users.email, DEMO_EMAIL));
  if (found) return splitOldDays(db);
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  await db.transaction(async (tx) => {
    const [co] = await tx.insert(t.companies).values({
      name: "Marlin Ridge Energy", field: "Okun field", fxRate: 1500, agoMinimum: 40000, warnDays: 3,
      fxChangedAt: moment("2026-12-28", "08:20"), fxChangedBy: "Nkem Adu",
    }).returning();
    const c = { companyId: co.id };
    const [yard, rig] = await tx.insert(t.sites).values([
      { ...c, name: "Onne yard", kind: "yard", port: "Onne base" },
      { ...c, name: "Okun Alpha", kind: "field", port: "Okun Alpha" },
    ]).returning();

    const person = (name: string, role: t.Role, siteId: number | null, seen: Date, extra = {}) =>
      ({ ...c, name, email: `${name.split(" ")[0].toLowerCase()}@marlinridge.example`, role, siteId, lastActiveAt: seen, passwordHash, ...extra });
    await tx.insert(t.users).values([
      person("Tari Briggs", "Super admin", null, moment("2026-12-28", "14:54")),
      person("Nkem Adu", "Finance", null, moment("2026-12-28", "09:14")),
      person("Dayo Finch", "Manager", null, moment("2026-12-28", "08:40")),
      person("Sola Hart", "Materials", yard.id, moment("2026-12-28", "08:05")),
      person("Ebi Okoro", "Field", rig.id, moment("2026-12-28", "07:10")),
      person("Amara Lewis", "Viewer", null, moment("2026-12-26", "11:20")),
      person("Bode Marsh", "Materials", yard.id, moment("2026-11-30", "09:40"), { status: "removed", removedAt: moment("2026-11-30", "10:02") }),
    ]);

    // Contractors. Amounts are in whole units here and kept in cents or kobo.
    const con = (name: string, service: string, contractNo: string, currency: t.Currency, value: number, certified: number, paid: number, contactName: string, contactRole = "Contract manager") => ({
      ...c, name, shortName: name.split(" ")[0], service, contractNo, currency, contractValue: value * 100, openingCertified: certified * 100, openingPaid: paid * 100,
      contactName, contactRole, contactEmail: `${contactName.split(" ")[0].toLowerCase()}@${name.split(" ")[0].toLowerCase()}.example`,
    });
    const cs = await tx.insert(t.contractors).values([
      con("Kestrel Lifting", "Lifting and crane crew", "OK-C-014", "USD", 480000, 168000, 168000, "Dami Cole"),
      con("Ironleaf Fabrication", "Fabrication and welding", "OK-C-021", "NGN", 283000000, 106500000, 106500000, "Uche Bello"),
      con("Palmcourt Camps", "Catering and camp", "OK-C-011", "NGN", 398000000, 240300000, 240300000, "Efe Udo"),
      con("Harrow Well Services", "Drilling support", "OK-C-009", "USD", 1240000, 610000, 610000, "Grace Oni"),
      con("Brightwater Environmental", "Waste handling", "OK-C-019", "NGN", 210000000, 71250000, 71250000, "Musa Lawal"),
      con("Tidewell Marine", "Supply vessels and AGO", "OK-C-006", "USD", 900000, 395000, 395000, "Ijeoma Eze"),
      con("Northgate Power", "Power and maintenance", "OK-C-017", "USD", 320000, 142000, 142000, "Femi Ojo"),
    ]).returning();
    const [kestrel, ironleaf, palmcourt, harrow, brightwater, tidewell, northgate] = cs;

    const [kl318] = await tx.insert(t.invoices).values([
      { ...c, contractorId: kestrel.id, number: "KL-318", period: "November", amount: 4440000, dueOn: "2026-12-12", remindedOn: "2026-12-28", remindedTo: "Nkem Adu" },
      { ...c, contractorId: ironleaf.id, number: null, period: "November", amount: 3795000000, dueOn: "2026-12-23", remindedOn: "2026-12-28", remindedTo: "Nkem Adu" },
      { ...c, contractorId: palmcourt.id, number: "PC-112", period: "November", amount: 4260000000, dueOn: "2026-12-30" },
      { ...c, contractorId: harrow.id, number: "HW-2071", period: "November", amount: 7450000, dueOn: "2027-01-04" },
      { ...c, contractorId: brightwater.id, number: "BE-0094", period: "November", amount: 1710000000, dueOn: "2027-01-08" },
      { ...c, contractorId: tidewell.id, number: "TM-5530", period: "December", amount: 3800000, dueOn: "2027-01-11" },
    ]).returning();

    const hire = (code: string, name: string, shortName: string, contractorId: number, serial: string, waybill: string, startOn: string, endOn: string, currency: t.Currency, rate: number, returnedOn: string | null = null) =>
      ({ ...c, code, name, shortName, contractorId, siteId: rig.id, serial, waybill, startOn, endOn, currency, dayRate: rate * 100, returnedOn });
    const rs = await tx.insert(t.rentals).values([
      hire("RN-1042", "Crawler crane, 80 t", "Crane", kestrel.id, "KLU-0080", "WB-51640", "2026-10-01", "2026-12-20", "USD", 1450),
      hire("RN-1058", "Mud tanks, 500 bbl, 4 off", "Mud tanks", harrow.id, "HWS-4410", "WB-51833", "2026-11-01", "2026-12-24", "USD", 380),
      hire("RN-1060", "Welding sets, 400 A, 6 off", "Welding sets", ironleaf.id, "WLD-2201", "WB-52018", "2026-12-01", "2026-12-29", "NGN", 142500),
      hire("RN-1051", "Air compressor, 1,600 cfm", "Compressor", northgate.id, "NGP-1187", "WB-51870", "2026-11-09", "2026-12-31", "NGN", 315000),
      hire("RN-1063", "Forklift, 10 t", "Forklift", kestrel.id, "KLU-0114", "WB-52071", "2026-12-07", "2027-01-05", "NGN", 360000),
      hire("RN-1047", "Generator, 500 kVA", "Generator", northgate.id, "NGP-0932", "WB-51774", "2026-10-26", "2027-01-25", "USD", 320),
      hire("RN-1055", "Drill pipe, 5 in, 120 joints", "Drill pipe", harrow.id, "HWS-5071", "WB-51902", "2026-11-16", "2027-02-16", "USD", 860),
      hire("RN-1031", "Office cabins, 20 ft, 3 off", "Office cabins", palmcourt.id, "PCC-0208", "WB-51402", "2026-09-01", "2027-02-28", "NGN", 202500),
      hire("RN-1044", "Telehandler, 4 t", "Telehandler", kestrel.id, "KLU-0121", "WB-51688", "2026-10-12", "2026-11-30", "NGN", 285000, "2026-11-30"),
    ]).returning();
    await tx.insert(t.history).values(rs.map((r) => ({
      ...c, entity: "rental" as const, entityId: r.id, at: moment(r.startOn, "08:15"), who: "Sola Hart",
      text: r.code === "RN-1058" ? "Rental added, waybill WB-51833" : "Went on hire, Sola Hart",
    })));
    const [, mud, welding] = rs;
    await tx.insert(t.history).values([
      { ...c, entity: "rental", entityId: mud.id, at: moment("2026-12-26", "16:40"), who: "Dayo Finch", text: "Off-hire moved to 24 December" },
      { ...c, entity: "rental", entityId: mud.id, at: moment("2026-12-26", "16:40"), who: "Loadline", text: "Marked past off-hire", panel: false },
      { ...c, entity: "contractor", entityId: kestrel.id, at: moment("2026-12-05", "10:00"), who: "Sola Hart", text: "Slings and shackles arrived" },
    ]);

    // Stock
    const item = (code: string, name: string, shortName: string, unit: string, serial: string, siteId: number, onHand: number, minimum: number, atRepair = 0) =>
      ({ ...c, code, name, shortName, unit, serial, siteId, onHand, minimum, atRepair });
    const ss = await tx.insert(t.stock).values([
      item("MAT-0112", "Barite, 25 kg sacks", "Barite", "sacks", "BRT-2611", yard.id, 420, 800),
      item("MAT-0348", "Gate valves, 4 in", "Gate valves", "off", "VLV-44710", yard.id, 2, 6),
      item("MAT-0507", "Safety harnesses", "Harnesses", "off", "HRN-0201", yard.id, 14, 40),
      item("MAT-0201", "Casing, 9 5/8 in, joints", "Casing", "joints", "CSG-95-2207", yard.id, 148, 120),
      item("MAT-0330", "Empty gas racks", "Empty gas racks", "off", "GRK-0010", yard.id, 8, 6),
      item("MAT-0415", "Hydraulic hose, 1 in, m", "Hydraulic hose", "m", "HYD-7731", rig.id, 52, 30),
      item("MAT-0288", "Mud pump liners", "Mud pump liners", "off", "MPL-6605", rig.id, 6, 4, 5),
      item("MAT-0266", "Shaker screens", "Shaker screens", "off", "SHK-1902", rig.id, 26, 12),
      item("MAT-0402", "Generator parts", "Generator parts", "off", "GEN-3320", rig.id, 0, 0, 3),
    ]).returning();
    const [barite, valves, harness, casing, racks, hose, liners, , genParts] = ss;

    const inbound = (label: string, longLabel: string, waybill: string | null, supplier: string, dueOn: string, status: "expected" | "arrived" | "received", stockId: number | null = null, quantity: number | null = null, unit: string | null = null) =>
      ({ ...c, label, longLabel, waybill, supplier, dueOn, status, stockId, quantity, unit, siteId: yard.id });
    await tx.insert(t.deliveries).values([
      inbound("Gate valves, 2", "Gate valves, 2", "WB-52040", "Fenwick Minerals", "2026-12-03", "received"),
      inbound("Slings, shackles", "Slings and shackles", "WB-52055", "Kestrel Lifting", "2026-12-05", "received"),
      inbound("Cement, 30 t", "Cement, 30 t", "WB-52083", "Fenwick Minerals", "2026-12-09", "received"),
      inbound("Drill bits, 3", "Drill bits, 3", "WB-52140", "Harrow Well Services", "2026-12-17", "received"),
      inbound("Lube oil, 12", "Lube oil, 12 drums", "WB-52177", "Tidewell Marine", "2026-12-21", "received"),
      inbound("Harnesses, 40", "Harnesses, 40", "WB-52226", "Fenwick Minerals", "2026-12-26", "arrived", harness.id, 40, "off"),
      inbound("Rig spares", "Rig spares", "WB-52228", "Harrow Well Services", "2026-12-27", "received"),
      inbound("Gate valves, 6", "Gate valves, 6", "WB-52231", "Fenwick Minerals", "2026-12-28", "expected", valves.id, 6, "off"),
      inbound("Catering, 3.2 t", "Catering stores, 3.2 t", "WB-52230", "Palmcourt Camps", "2026-12-28", "received"),
      inbound("Casing, 60", "Casing, 60 joints", "WB-52233", "Fenwick Minerals", "2026-12-30", "expected", casing.id, 60, "joints"),
      inbound("Barite, 45 t", "Barite, 45 t", "WB-52236", "Fenwick Minerals", "2027-01-02", "expected", barite.id, 1800, "sacks"),
    ]);

    // Backloads
    const load = (number: string, vessel: string, waybill: string, sailOn: string, status: t.BackloadStatus, more = {}) =>
      ({ ...c, number, vessel, waybill, fromSiteId: rig.id, toSiteId: yard.id, sailOn, status, packedBy: "Ebi Okoro", receiver: "Sola Hart", ...more });
    const gone = (d: string) => ({
      checkedBy: "Sola Hart", loadedBy: "Vessel master", signedAt: moment(d, "09:10"), departedAt: moment(d, "09:30"), dueAt: moment(d, "17:15"), receivedAt: moment(d, "17:40"), receivedBy: "Sola Hart",
    });
    const bs = await tx.insert(t.backloads).values([
      load("BL-0415", "MV Tidewell Hope", "WB-70415", "2026-12-08", "received", gone("2026-12-08")),
      load("BL-0416", "MV Tidewell Grace", "WB-70416", "2026-12-15", "received", gone("2026-12-15")),
      load("BL-0417", "MV Tidewell Hope", "WB-70417", "2026-12-22", "received", gone("2026-12-22")),
      load("BL-0418", "MV Tidewell Grace", "WB-70418", "2026-12-28", "sailing", {
        checkedBy: "Sola Hart", loadedBy: "Vessel master", signedAt: moment("2026-12-28", "09:32"), departedAt: moment("2026-12-28", "09:40"), dueAt: moment("2026-12-28", "17:30"),
      }),
      load("BL-0419", "MV Tidewell Grace", "WB-70419", "2027-01-05", "packing"),
    ]).returning();
    type L = [unit: string, contents: string, owner: string, tonnes: number, reason: t.Reason, more?: object];
    const lines = (b: { id: number; status: string }, list: L[]) => list.map(([unitNo, contents, owner, kg, reason, more], i) => ({
      ...c, backloadId: b.id, line: i + 1, unitNo, contents, owner, kg: Math.round(kg * 1000), reason,
      outcome: b.status === "received" ? (reason === "Waste" ? "Left inventory for good" : reason === "Repair" ? "Sent for repair" : "No change to your stock") : null, ...more,
    }));
    const BW = "Brightwater Environmental", OK = "Okun stock";
    await tx.insert(t.backloadLines).values([
      ...lines(bs[0], [["TWU-3044", "Drill cuttings skip", BW, 7.2, "Waste"], ["TWU-3051", "Drill cuttings skip", BW, 6.9, "Waste"], ["TWU-3060", "Scrap steel", BW, 3.4, "Waste"], ["TWU-3022", "Empty chemical totes", OK, 2.1, "Return"], ["TWU-3063", "Valve spares", OK, 1.6, "Return"], ["KLU-0205", "Lifting frame", "Kestrel Lifting", 1.2, "Off-hire"]]),
      ...lines(bs[1], [["TWU-3072", "Drill cuttings skip", BW, 7.6, "Waste"], ["TWU-3075", "Drill cuttings skip", BW, 7.0, "Waste"], ["TWU-3078", "Oily rags and filters", BW, 3.3, "Waste"], ["TWU-3080", "Mixed pipe", OK, 3.1, "Return"], ["TWU-3084", "Pump motor", "Harrow Well Services", 2.6, "Repair"], ["TWU-3086", "Empty gas racks, 4 off", OK, 1.8, "Return"], ["HWS-4402", "Mud mixer", "Harrow Well Services", 1.5, "Off-hire"]]),
      ...lines(bs[2], [["TWU-3090", "Drill cuttings skip", BW, 7.3, "Waste"], ["TWU-3091", "Scrap steel", BW, 4.7, "Waste"], ["TWU-3097", "Empty chemical totes", OK, 2.4, "Return"], ["TWU-3099", "Hydraulic power unit", "Northgate Power", 2.2, "Repair"], ["TWU-3100", "Drill bits, 3 off", OK, 1.6, "Return"]]),
      ...lines(bs[3], [
        ["TWU-3102", "Drill cuttings skip", BW, 7.5, "Waste"], ["TWU-3107", "Drill cuttings skip", BW, 7.1, "Waste"], ["TWU-3094", "Scrap steel", BW, 6.8, "Waste"],
        ["TWU-3126", "Surplus casing, 14 joints", OK, 5.6, "Return", { quantity: 14, toStockId: casing.id }],
        ["TWU-3081", "Worn mud pump liners, 5 off", "Harrow Well Services", 4.2, "Repair", { quantity: 5, fromStockId: liners.id }],
        ["TWU-3131", "Generator parts, 3 off", "Northgate Power", 3.1, "Repair", { quantity: 3, fromStockId: genParts.id }],
        ["TWU-3115", "Welding sets, 6 off", "Ironleaf Fabrication", 3.0, "Off-hire", { quantity: 6, rentalId: welding.id }],
        ["TWU-3120", "Empty gas racks, 6 off", OK, 2.4, "Return", { quantity: 6, toStockId: racks.id }],
        ["KLU-0220", "Slings and shackles", "Kestrel Lifting", 1.9, "Off-hire"],
      ]),
      ...lines(bs[4], [["TWU-3140", "Drill cuttings skip", BW, 4.6, "Waste"], ["TWU-3142", "Empty chemical totes", OK, 1.9, "Return"], ["HWS-4431", "Tubing tongs", "Harrow Well Services", 1.2, "Off-hire"]]),
    ]);

    const nine32 = moment("2026-12-28", "09:32");
    await tx.insert(t.movements).values([
      { ...c, stockId: barite.id, title: "Barite", movement: "Sent to Okun Alpha", note: "160 sent to Okun Alpha", quantity: -160, by: "Tari Briggs", at: moment("2026-12-27", "11:05") },
      { ...c, stockId: hose.id, title: "Hydraulic hose", movement: "Received at Okun Alpha", note: "38 received at Okun Alpha", reference: "WB-52228", quantity: 38, by: "Ebi Okoro", at: moment("2026-12-27", "14:26") },
      { ...c, stockId: liners.id, title: "Worn mud pump liners", movement: "Sent for repair", note: "5 sent for repair", reference: "BL-0418", quantity: -5, by: "Automatic", at: nine32 },
      { ...c, stockId: null, title: "Empty gas racks", movement: "Left Okun Alpha", reference: "BL-0418", quantity: -6, by: "Automatic", at: nine32 },
      { ...c, stockId: null, title: "Casing, 14 joints", movement: "Left Okun Alpha", reference: "BL-0418", quantity: -14, by: "Automatic", at: nine32 },
    ]);

    // AGO
    const [tankA, tankB, tankY] = await tx.insert(t.tanks).values([
      { ...c, siteId: rig.id, name: "Okun tank A", capacity: 40000, litres: 29300 },
      { ...c, siteId: rig.id, name: "Okun tank B", capacity: 40000, litres: 28800 },
      { ...c, siteId: yard.id, name: "Onne yard", capacity: 45000, litres: 18500 },
    ]).returning();
    const used = [8100, 8200, 7900, 8300, 8000, 7800, 8100, 8400, 8200, 8000, 8300, 7900, 8100, 8200, 8000, 7700, 8100, 8300, 8200, 8000, 8300, 8000, 7900, 8300, 7800, 8200, 8400, 3900];
    const inDays = [2, 6, 11, 16, 20, 27];
    let level = 40700;
    const ledger = used.map((u, i) => {
      const row = { ...c, siteId: rig.id, on: addDays("2026-12-01", i), opening: level, received: inDays.includes(i + 1) ? 40000 : 0, used: u };
      level += row.received - u;
      return row;
    });
    if (level !== 58100) throw new Error(`Sample AGO records do not add up: ${level}`);
    await tx.insert(t.agoDays).values(ledger);
    const services = await tx.insert(t.agoServices).values(AGO_SERVICES.map((name, sort) => ({ ...c, name, sort }))).returning();
    await tx.insert(t.agoUses).values(ledger.flatMap((d) => sampleUse(d, services)));
    const waybills = ["WB-52031", "WB-52062", "WB-52098", "WB-52131", "WB-52169", "WB-52227"];
    await tx.insert(t.agoDeliveries).values(inDays.map((n, i) => ({
      ...c, tankId: i % 2 ? tankA.id : tankB.id, on: `2026-12-${String(n).padStart(2, "0")}`, litres: 40000, waybill: waybills[i], supplier: "Tidewell Marine",
      ...(n === 27 ? { short: 650, status: "short" as const } : {}),
    })));
    const dip = (tankId: number, on: string, litres: number, records: number, time = "18:02") => ({ ...c, tankId, on, at: moment(on, time), litres, records, by: "Ebi Okoro" });
    await tx.insert(t.agoDips).values([
      dip(tankA.id, "2026-12-24", 23180, 23200), dip(tankB.id, "2026-12-24", 23200, 23200),
      dip(tankA.id, "2026-12-25", 19340, 19300), dip(tankB.id, "2026-12-25", 19300, 19300),
      dip(tankA.id, "2026-12-26", 15170, 15200), dip(tankB.id, "2026-12-26", 15180, 15200),
      dip(tankA.id, "2026-12-27", 33200, 33200, "17:55"), dip(tankB.id, "2026-12-27", 28150, 28800),
      dip(tankY.id, "2026-12-27", 18500, 18500, "17:30"),
    ]);

    // Files
    const MB = 1024 * 1024, KB = 1024;
    const doc = (name: string, type: t.FileType, bytes: number, belongsLabel: string, belongsSub: string, entity: t.Entity, entityId: number, contractorId: number | null, addedBy: string, addedOn: string, more = {}) =>
      ({ ...c, name, type, bytes: Math.round(bytes), belongsLabel, belongsSub, entity, entityId, contractorId, addedBy, addedOn, ...more });
    await tx.insert(t.files).values([
      { ...c, name: "Waste permit", type: "Certificate", missing: true, belongsLabel: "Contract OK-C-019", belongsSub: BW, entity: "contractor", entityId: brightwater.id, contractorId: brightwater.id },
      doc("KL-318 invoice.pdf", "Invoice", 320 * KB, "November charges", "Kestrel Lifting", "invoice", kl318.id, kestrel.id, "Nkem Adu", "2026-11-30", { visibility: "money" }),
      doc("KLU-0114 inspection.pdf", "Certificate", 710 * KB, "Forklift, 10 t", "Kestrel Lifting", "rental", rs[4].id, kestrel.id, "Sola Hart", "2026-12-07", { expiresOn: "2027-03-03", details: { supplier: "Kestrel Lifting" } }),
      doc("KLU-0080 lifting certificate.pdf", "Certificate", 880 * KB, "Crawler crane, 80 t", "Kestrel Lifting", "rental", rs[0].id, kestrel.id, "Sola Hart", "2026-01-14", { expiresOn: "2027-01-14", details: { supplier: "Kestrel Lifting" } }),
      doc("BL-0418 manifest.pdf", "Waybill", 640 * KB, "Backload BL-0418", "MV Tidewell Grace", "backload", bs[3].id, null, "Sola Hart", "2026-12-28", { details: { waybill: "WB-70418" } }),
      doc("Dipstick, tank B.jpg", "Photo", 1.9 * MB, "AGO dip, 27 December", "Okun tank B", "ago", tankB.id, null, "Ebi Okoro", "2026-12-27"),
      doc("Hose drum on arrival.jpg", "Photo", 2.8 * MB, "Hydraulic hose", "Harrow Well Services", "stock", hose.id, harrow.id, "Ebi Okoro", "2026-12-27"),
      doc("WB-52228 signed.pdf", "Waybill", 1.2 * MB, "Hydraulic hose", "Harrow Well Services", "stock", hose.id, harrow.id, "Ebi Okoro", "2026-12-27", {
        details: {
          waybill: "WB-52228", supplier: "Harrow Well Services", sentLabel: "Hose sent, in metres", sent: 40, unit: "m", from: "Onne base", to: "Okun Alpha", base: "Onne base, Rivers State", date: "2026-12-27",
          items: [{ item: "Shaker screens", unit: "off", sent: 12 }, { item: "Mud pump liners", unit: "off", sent: 6 }, { item: "Hydraulic hose, 1 in", unit: "m", sent: 40, flag: true }],
          receivedNote: "Received by Ebi Okoro, 38 m of hose counted",
        },
      }),
    ]);

    // Activity
    const log = (date: string, time: string, who: string, whoSub: string, title: string, sub: string, before: string | null, after: string | null, kind: t.ActivityKind, area: t.Area, more = {}) =>
      ({ ...c, at: moment(date, time), who, whoSub, title, sub, before, after, kind, area, ...more });
    await tx.insert(t.activity).values([
      log("2026-11-30", "10:02", "Tari Briggs", "Super admin", "Bode Marsh lost access", "Team", "Active", "Access removed", "removed", "Team"),
      log("2026-12-26", "15:10", "Unknown", "bode@marlinridge.example", "Three failed sign-ins", "This account has no access", "None", "Blocked", "signin", "Team", { tone: "red" }),
      log("2026-12-26", "16:40", "Dayo Finch", "Manager", "Mud tanks off-hire date changed", "Rental RN-1058", "31 December", "24 December", "changed", "Rentals", {
        entity: "rental", entityId: mud.id,
        detail: {
          recordSub: "Rental RN-1058, Harrow Well Services", reason: "Pumping finished early. Tanks are empty and ready to go.",
          rows: [{ what: "Planned off-hire", before: "31 December 2026", after: "24 December 2026" }, { what: "Planned days", before: "61", after: "54" }, { what: "Planned cost", before: "$23,180", after: "$20,520" }],
          undo: { action: "rental.extend", payload: { id: mud.id, endOn: "2026-12-31" }, label: "Put old date back" },
        },
      }),
      log("2026-12-27", "14:26", "Ebi Okoro", "Field", "Hydraulic hose received", "Inventory, waybill WB-52228", "14 m", "52 m", "added", "Inventory", { entity: "stock", entityId: hose.id }),
      log("2026-12-27", "18:02", "Ebi Okoro", "Field", "Dip reading recorded, Okun tank B", "AGO tracker", "28,800 L by records", "28,150 L by dip", "added", "AGO tracker", { entity: "ago", entityId: tankB.id }),
      log("2026-12-28", "08:05", "Sola Hart", "Materials", "Backload checked", "BL-0418, waybill WB-70418", "Packed", "Checked", "changed", "Backload", { entity: "backload", entityId: bs[3].id, short: "BL-0418 checked" }),
      log("2026-12-28", "08:20", "Nkem Adu", "Finance", "Exchange rate changed", "Settings", "₦1,490 to $1", "₦1,500 to $1", "changed", "Settings", { entity: "settings", short: "Rate set to ₦1,500", detail: { undo: { action: "settings.rate", payload: { fxRate: 1490 }, label: "Put old rate back" } } }),
      log("2026-12-28", "09:14", "Nkem Adu", "Finance", "Palmcourt Camps due date changed", "Service charges, invoice PC-112", "28 December", "30 December", "changed", "Payments", { entity: "contractor", entityId: palmcourt.id, short: "Palmcourt now due 30 Dec" }),
      log("2026-12-28", "09:32", "Loadline", "After Ebi Okoro signed BL-0418", "Casing left Okun Alpha", "BL-0418, unit TWU-3126", "14 joints", "0 joints", "automatic", "Inventory", { entity: "backload", entityId: bs[3].id, short: "BL-0418 signed, stock updated" }),
    ]);

    // A stock sheet that is ready to import
    await tx.insert(t.imports).values({
      ...c, kind: "inventory", filename: SAMPLE_FILE, sheet: SAMPLE_SHEET, columns: SAMPLE_COLUMNS, rows: SAMPLE_ROWS, mapping: matchColumns("inventory", SAMPLE_COLUMNS), matched: 6, createdBy: "Tari Briggs", createdAt: moment("2026-12-28", "14:10"),
    });
    await tx.insert(t.reportRuns).values([
      { ...c, report: "monthly", at: moment("2026-11-30", "17:00"), by: "Dayo Finch" },
      { ...c, report: "statement", at: moment("2026-12-18", "12:10"), by: "Nkem Adu" },
      { ...c, report: "rentals", at: moment("2026-12-21", "07:00"), by: "Tari Briggs" },
      { ...c, report: "stock", at: moment("2026-12-21", "09:30"), by: "Sola Hart" },
      { ...c, report: "backload", at: moment("2026-12-22", "18:00"), by: "Sola Hart" },
      { ...c, report: "ago", at: moment("2026-12-27", "18:30"), by: "Ebi Okoro" },
    ]);
    await tx.insert(t.reportSchedules).values([
      { ...c, report: "rentals", every: "monday", time: "07:00", recipients: ["tari@marlinridge.example", "dayo@marlinridge.example"], formats: ["PDF"], nextAt: moment("2027-01-04", "07:00") },
      { ...c, report: "ago", every: "day", time: "18:30", recipients: ["sola@marlinridge.example", "ebi@marlinridge.example"], formats: ["Excel"], nextAt: moment("2026-12-28", "18:30") },
      { ...c, report: "monthly", every: "month", time: "07:00", goesTo: "Management list, 6 people", recipients: ["tari", "nkem", "dayo", "sola", "ebi", "amara"].map((n) => `${n}@marlinridge.example`), formats: ["PDF"], nextAt: moment("2027-01-01", "07:00") },
    ]);
  });
}
