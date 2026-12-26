/* v6.9 — Drive and Reach never share a movement in the same block. Checked for
   every block of a full lap, so a later edit to either rotation cannot quietly
   put two pulldowns, or two bar pull-ups, two days apart again. */
const {boot} = require("./cloudharness");
let pass = 0, fail = 0;
function ok(name, cond, note){
  if(cond){ pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (note ? "  — " + note : "")); }
}
/* how each vertical pull is done */
const HOW = {"pullup":"bar", "neutral-chin":"bar", "archer-pullup":"bar", "eccentric-pullup":"bar",
             "lat-pulldown":"cable", "sa-pulldown":"cable", "heavy-pulldown":"cable", "db-pullover":"dumbbell"};
async function run(){
const b = boot({}); b.win.eval("S = blankState()");
const v = (slot, i)=> b.g("variantFor('" + slot + "', " + i + ").id");
console.log("\nevery block of a full lap");
for(let blk = 0; blk < 4; blk++){
  const d = blk * 3, r = d + 2;                       // v7.3: one row of the cycle per variation
  const dp = v("vpull", d), rp = v("vpullHeavy", r);
  ok("block " + (blk + 1) + ": Drive's pull (" + dp + ") and Reach's (" + rp + ") are done differently",
     HOW[dp] && HOW[rp] && HOW[dp] !== HOW[rp], HOW[dp] + " vs " + HOW[rp]);
  const fly = v("fly", d), press = v("vpush2", r);
  ok("block " + (blk + 1) + ": no incline fly against an incline press (" + fly + " / " + press + ")",
     !(fly === "incline-fly" && /incline/.test(press)));
  const drive = b.g("SESSIONS[0]").blocks.flatMap(x => x.items).map(it => v(it.slot, d));
  const reach = b.g("SESSIONS[2]").blocks.flatMap(x => x.items).map(it => v(it.slot, r));
  ok("block " + (blk + 1) + ": no exercise in both", !drive.some(id => reach.includes(id)));
}
/* v7.3: variation 2 now falls on sessions 51–53 (and every 12 on), not 46–54 */
console.log("\nvariation 2, sessions 51–53");
ok("Drive pulls on the bar", v("vpull", 51) === "pullup");
ok("Reach pulls on the cable", v("vpullHeavy", 53) === "heavy-pulldown");
ok("Drive's fly is the floor fly", v("fly", 51) === "floor-fly");
ok("Drive's other exercises are untouched", v("squat", 51) === "front-squat" && v("bench", 51) === "db-bench" &&
   v("rdl", 51) === "db-rdl" && v("antirot", 51) === "renegade-row");

/* v7.3 — once through: in any 12 sessions in a row, wherever they start,
   no exercise is done twice. Twelve sessions is about 24 days every other day. */
console.log("\nonce through: twelve sessions, no exercise twice");
const allSessions = b.g("SESSIONS");
const used = (i)=> allSessions[i % 3].blocks.flatMap(x => x.items).map(it => v(it.slot, i));
for(const start of [0, 1, 2, 12, 47, 86, 88]){
  const seen = {}, twice = [];
  for(let i = start; i < start + 12; i++) used(i).forEach(id => { if(seen[id] !== undefined) twice.push(id + " (" + seen[id] + " and " + i + ")"); else seen[id] = i; });
  ok("sessions " + start + "–" + (start + 11) + ": nothing twice", !twice.length, twice.join(", "));
}
const slots = allSessions.flatMap(x => x.blocks.flatMap(bl => bl.items)).map(it => it.slot);
ok("every slot shows all four of its exercises in one cycle",
   slots.every((sl, k) => { const si = allSessions.findIndex(x => x.blocks.some(bl => bl.items.some(it => it.slot === sl)));
     return new Set([0,1,2,3].map(r => v(sl, r * 3 + si))).size === 4; }));
ok("and the 13th session brings the first one back", slots.every(sl => {
     const si = allSessions.findIndex(x => x.blocks.some(bl => bl.items.some(it => it.slot === sl)));
     return v(sl, si) === v(sl, si + 12) && v(sl, si) !== v(sl, si + 3); }));
b.win.close();
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
}
run().catch(e=>{ console.error("harness blew up:", e); process.exit(2); });
