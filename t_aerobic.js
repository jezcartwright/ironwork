/* v7.0 — the rest chime, the rowing machine and the ski machine.
   - The chime: one audio context, woken by a tap, rings three notes at zero.
   - Row: metres and minutes, pace per 500 m, Concept2 or WaterRower on the card,
     remembered from last time. Row intervals add total metres per block.
   - Ski machine: the XC ski tile renamed; steady records time only.
   - Anything logged before keeps the fields it was logged with; nothing stored
     is rewritten. Old km rows read in metres. */
const fs = require("fs");
const {makeCloud, boot, wait} = require("./cloudharness");

let pass = 0, fail = 0;
function ok(name, cond, note){
  if(cond){ pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (note ? "  — " + note : "")); }
}
function ago(n){
  const d = new Date(); d.setHours(12,0,0,0); d.setDate(d.getDate() - n);
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}
function open(n, entry){
  return {key:"X", open:true, title:entry.name, day:ago(n), date:ago(n) + "T16:00:00.000Z", minutes:30, effort:6,
          entries:[entry]};
}
function st(history){
  return {v:1, units:"kg", bar:20, figure:"m", courses:[], nudge:{}, custom:[], history:history || [],
    current:null, sessionIndex:0, roadIndex:0, sick:[], updatedAt:Date.now()};
}
/* a row and a ski logged by v6.9, exactly as it stored them */
const OLD_ROW = {exId:"x-row-erg", track:"load", profile:"distance", extra:true, name:"Row", meta:{feel:"mid"},
                 sets:[{w:5, r:30, done:true}]};
const OLD_SKI = {exId:"x-xcski", track:"load", profile:"distance", extra:true, name:"Cross-country ski", meta:{},
                 sets:[{w:8, r:45, done:true}]};
const OLD_ROWINT = {exId:"x-row-int", track:"load", profile:"intervals", extra:true, name:"Row intervals", meta:{},
                 sets:[{w:6, r:18, done:true}]};

/* a stand-in for the browser's audio, counting what is made and played */
function fakeAudio(win){
  const log = {contexts:0, resumes:0, notes:0, peak:0, buffers:0};
  class Ctx {
    constructor(){ log.contexts++; this.state = "suspended"; this.currentTime = 0; this.destination = {}; }
    resume(){ log.resumes++; this.state = "running"; return Promise.resolve(); }
    createBuffer(){ log.buffers++; return {}; }
    createBufferSource(){ return {connect(){}, start(){}}; }
    createOscillator(){ return {type:"", frequency:{value:0}, connect(){}, start(){ log.notes++; }, stop(){}}; }
    createGain(){ return {connect(){}, gain:{value:0,
      setValueAtTime(){}, exponentialRampToValueAtTime(v){ log.peak = Math.max(log.peak, v); }}}; }
  }
  win.AudioContext = Ctx;
  return log;
}

async function up(state){
  const cloud = makeCloud();
  cloud.docs.u1 = {state: JSON.parse(JSON.stringify(state)), updatedAt: Date.now(), device:"seed"};
  const b = boot({cloud: cloud});
  b.win.confirm = ()=> true; b.alerts = []; b.win.alert = (m)=> b.alerts.push(String(m));
  b.win.scrollTo = ()=>{};
  b.audio = fakeAudio(b.win);
  await b.win.ironworkSignedIn("u1", {});
  const D = b.win.document;
  b.click = (el)=> el.dispatchEvent(new b.win.MouseEvent("click", {bubbles:true}));
  b.v = ()=> D.getElementById("view").innerHTML;
  b.q = (s)=> D.querySelector(s);
  b.qa = (s)=> Array.from(D.querySelectorAll(s));
  b.safe = (expr, dflt)=>{ try{ return b.g(expr); }catch(e){ return dflt; } };
  /* open the picker, choose a family and a mode, start */
  b.start = (family, mode)=>{
    b.click(b.q('#view [data-act="openPicker"]'));
    b.click(b.q('#view [data-family="' + family + '"]'));
    b.click(b.q('#view [data-pick="' + mode + '"]'));
    b.click(b.q('#view [data-act="startPicked"]'));
  };
  b.finish = ()=>{
    /* re-query each time: a tick redraws the card */
    for(let i = 0; i < 20; i++){
      const t = b.qa('#view .set:not(.done) .tick-btn[data-done]')[0];
      if(!t) break; b.click(t);
    }
    b.click(b.q('#view [data-act="finish"]'));
  };
  b.clean = ()=> b.v().indexOf("NaN") < 0 && b.v().indexOf("undefined") < 0 && !b.q("#faultBox");
  return b;
}
const ROW = 3, SKI = 2;   // places in the aerobic tiles

async function run(){

console.log("\n1. the rest chime");
{
  const b = await up(st([]));
  b.click(b.q('.nav button[data-tab="progress"]'));
  b.click(b.q('.nav button[data-tab="train"]'));
  ok("a tap makes one audio context and wakes it", b.audio.contexts === 1 && b.audio.resumes >= 1,
     JSON.stringify(b.audio));
  ok("and plays the silent blip that unlocks an iPhone", b.audio.buffers === 1);
  b.click(b.q('.nav button[data-tab="train"]'));
  ok("more taps reuse it", b.audio.contexts === 1, String(b.audio.contexts));
  b.g('startRest(60, "Rest")');
  b.g('restEndsAt = Date.now() - 10; restTick()');
  ok("at zero it rings", b.safe("chimes", 0) === 1, String(b.safe("chimes", "none")));
  ok("three notes", b.audio.notes === 3, String(b.audio.notes));
  ok("on the context the tap unlocked, not a new one", b.audio.contexts === 1, String(b.audio.contexts));
  ok("loud enough to hear (peak 0.5, was 0.06)", b.audio.peak >= 0.4, String(b.audio.peak));
  b.g('restTick()');
  ok("once only — the next tick is silent", b.safe("chimes", 0) === 1);
  b.g('startRest(60, "Rest"); stopRest()');
  ok("skipping rest does not ring", b.safe("chimes", 0) === 1);
  b.win.close();
}

console.log("\n2. a steady row: metres, minutes, pace, machine");
{
  const b = await up(st([]));
  b.click(b.q('#view [data-act="openPicker"]'));
  b.click(b.q('#view [data-family="' + ROW + '"]'));
  ok("the blurb says metres", b.v().indexOf("Records metres and time.") > -1);
  b.click(b.q('#view [data-pick="x-row-erg"]'));
  b.click(b.q('#view [data-act="startPicked"]'));
  const u = b.qa('#view .set .unit').map(x => x.textContent);
  ok("it records metres and minutes", u.join(",") === "m,min", u.join(","));
  ok("starting at 5000 m and 30 min", b.q('#view [data-in="w:x-row-erg:0"]').value === "5000" &&
     b.q('#view [data-in="r:x-row-erg:0"]').value === "30");
  ok("the + steps 100 m", (b.click(b.q('#view [data-nudge="w:1:x-row-erg:0"]')),
     b.q('#view [data-in="w:x-row-erg:0"]').value === "5100"));
  b.click(b.q('#view [data-nudge="w:-1:x-row-erg:0"]'));
  ok("pace is per 500 m", b.v().indexOf("3:00 /500m") > -1);
  ok("not per km", b.v().indexOf("/km") < 0);
  ok("the pattern line says Metres & time", b.v().indexOf("Metres &amp; time") > -1);
  const ms = b.qa('#view .machines button');
  ok("a two-way machine switch on the card", ms.length === 2 && /Concept2/.test(ms[0].textContent) && /WaterRower/.test(ms[1].textContent));
  ok("Concept2 until one has been used", ms[0].classList.contains("on") && ms[0].getAttribute("aria-pressed") === "true");
  ok("and it is stored on the entry", b.g("S.current.entries[0].meta.machine") === "c2");
  b.click(ms[1]);
  ok("tapping WaterRower picks it", b.q('#view .machines button.on').textContent.indexOf("WaterRower") === 0 &&
     b.g("S.current.entries[0].meta.machine") === "wr");
  ok("the add button says piece", b.v().indexOf("Add another piece") > -1);
  ok("clean", b.clean());
  b.finish();
  const rec = b.g("S.history[S.history.length - 1]");
  ok("finished, it is kept as a row", rec && rec.entries[0].profile === "row", rec && rec.entries[0].profile);
  ok("with the machine", rec && rec.entries[0].meta.machine === "wr");
  ok("and the metres as logged", rec && rec.entries[0].sets[0].w === 5000 && rec.entries[0].sets[0].r === 30);
  const line = b.g("entryLine(S.history[S.history.length - 1].entries[0])");
  ok("the history line reads in metres, pace and machine", line === "5000 m in 30 min · 3:00 /500m · WaterRower", line);
  b.g("summaryRec = null; render()");
  b.start(ROW, "x-row-erg");
  ok("the next row remembers WaterRower", b.g("S.current.entries[0].meta.machine") === "wr" &&
     b.q('#view .machines button.on').textContent.indexOf("WaterRower") === 0);
  b.g("S.current = null; save(); render()");
  b.click(b.q('.nav button[data-tab="progress"]'));
  ok("Progress shows it in metres", /5000 m/.test(b.v()) && b.v().indexOf(" km") < 0, (b.v().match(/\d+ k?m[^<]{0,30}/g) || []).join(" | "));
  ok("and clean", b.clean());
  b.win.close();
}

console.log("\n3. row intervals: rounds, time, total metres, machine");
{
  const b = await up(st([]));
  b.click(b.q('#view [data-act="openPicker"]'));
  b.click(b.q('#view [data-family="' + ROW + '"]'));
  ok("the blurb says metres", b.v().indexOf("Records rounds, time and metres.") > -1);
  b.click(b.q('#view [data-pick="x-row-int"]'));
  b.click(b.q('#view [data-act="startPicked"]'));
  const u = b.qa('#view .set .unit').map(x => x.textContent);
  ok("rounds and minutes, then total metres", u.join(",") === "rounds,min,m total", u.join(","));
  ok("the metres sit on a line of their own under the set", !!b.q('#view .set.set-more [data-in="m:x-row-int:0"]'));
  ok("starting at 4000", b.q('#view [data-in="m:x-row-int:0"]').value === "4000");
  b.click(b.q('#view [data-nudge="m:1:x-row-int:0"]'));
  ok("+ adds 100 m", b.q('#view [data-in="m:x-row-int:0"]').value === "4100" && b.g("S.current.entries[0].sets[0].m") === 4100);
  const inp = b.q('#view [data-in="m:x-row-int:0"]');
  inp.value = "4250"; inp.dispatchEvent(new b.win.Event("input", {bubbles:true}));
  ok("typing works too", b.g("S.current.entries[0].sets[0].m") === 4250);
  ok("the machine switch is here too", b.qa('#view .machines button').length === 2);
  b.click(b.q('#view [data-addset="x-row-int"]'));
  ok("another block copies the metres", b.g("S.current.entries[0].sets[1].m") === 4250);
  b.click(b.q('#view [data-nudge="m:-1:x-row-int:1"]'));
  ok("and each block has its own (the stepper snaps to 100 m)", b.g("S.current.entries[0].sets[1].m") === 4200 && b.g("S.current.entries[0].sets[0].m") === 4250);
  ok("clean", b.clean());
  b.finish();
  const rec = b.g("S.history[S.history.length - 1]");
  ok("the metres are kept when it is finished", rec && rec.entries[0].sets.map(s => s.m).join(",") === "4250,4200",
     rec && JSON.stringify(rec.entries[0].sets));
  ok("kept as rowing intervals", rec && rec.entries[0].profile === "rowint");
  const line = b.g("entryLine(S.history[S.history.length - 1].entries[0])");
  ok("the history line", line === "16 rounds in 40 min · 8450 m · Concept2", line);
  /* finished by mistake: reopen keeps the metres */
  b.g("summaryRec = null; render()");
  b.g("reopenSession(S.history.length - 1)");
  ok("reopening keeps every block's metres", b.safe("S.current.entries[0].sets.map(s => s.m).join(',')", "") === "4250,4200",
     b.safe("JSON.stringify(S.current.entries[0].sets)", "?"));
  b.g("S.current = null; save(); render()");
  b.win.close();
}

console.log("\n4. a row logged in km before v7.0");
{
  const b = await up(st([open(3, OLD_ROW), open(2, OLD_ROWINT)]));
  const before = JSON.stringify(b.g("S.history"));
  const line = b.g("entryLine(S.history[0].entries[0])");
  ok("reads in metres, with pace per 500 m", line === "5000 m in 30 min · 3:00 /500m", line);
  ok("the old intervals read as before", b.g("entryLine(S.history[1].entries[0])") === "6 rounds",
     b.g("entryLine(S.history[1].entries[0])"));
  ok("its stored record is untouched", JSON.stringify(b.g("S.history")) === before);
  b.click(b.q('.nav button[data-tab="progress"]'));
  ok("Progress shows the old row in metres", /5000 m/.test(b.v()), (b.v().match(/\d+ k?m\b[^<]{0,20}/g) || []).join(" | "));
  ok("and clean", b.clean());
  b.click(b.q('.nav button[data-tab="train"]'));
  b.start(ROW, "x-row-erg");
  ok("a new row starts from it in metres, not 5 m", b.q('#view [data-in="w:x-row-erg:0"]').value === "5000",
     b.q('#view [data-in="w:x-row-erg:0"]').value);
  b.finish();
  b.g("summaryRec = null; render()");
  const avg = b.g("activityAverages().find(x => x.exId === 'x-row-erg')");
  ok("old and new average together in metres", avg && avg.unit === "m" && avg.avg === 5000, JSON.stringify(avg));
  ok("the stored history still has the old 5 km", b.g("S.history[0].entries[0].sets[0].w") === 5);
  /* editing the old one in history keeps its own fields */
  b.g("histIdx = 0; render()");
  const hu = b.qa('#view .set .unit').map(x => x.textContent);
  ok("editing it shows the km it was logged in", hu.join(",") === "km,min", hu.join(","));
  ok("and no machine switch on a row that never had one", !b.q('#view .machines'));
  ok("clean", b.clean());
  b.win.close();
}

console.log("\n5. the ski machine");
{
  const b = await up(st([open(3, OLD_SKI)]));
  b.click(b.q('#view [data-act="openPicker"]'));
  const tile = b.q('#view [data-family="' + SKI + '"]');
  ok("the tile is called Ski machine", tile && /Ski machine/.test(tile.textContent), tile && tile.textContent);
  ok("XC ski is gone from the tiles", b.v().indexOf("XC ski") < 0);
  b.click(tile);
  ok("steady says time only", b.v().indexOf("One continuous piece. Records time.") > -1);
  ok("intervals unchanged", b.v().indexOf("Hard efforts with recovery between. Records rounds, work and rest.") > -1);
  b.click(b.q('#view [data-pick="x-xcski"]'));
  b.click(b.q('#view [data-act="startPicked"]'));
  const u = b.qa('#view .set .unit').map(x => x.textContent);
  ok("one field: minutes", u.join(",") === "min", u.join(","));
  ok("seeded from the old ski's 45 minutes, not its 8 km", b.q('#view [data-in="w:x-xcski:0"]').value === "45",
     b.q('#view [data-in="w:x-xcski:0"]').value);
  ok("no distance, no pace", b.v().indexOf("km") < 0 && b.v().indexOf("/500m") < 0);
  ok("no machine switch", !b.q('#view .machines'));
  ok("named Ski machine on the card", /Ski machine/.test(b.q('#view .ex-name').textContent));
  b.finish();
  const rec = b.g("S.history[S.history.length - 1]");
  ok("kept as time", rec && rec.entries[0].profile === "duration" && rec.entries[0].sets[0].w === 45);
  ok("the old one still reads with its distance", b.g("entryLine(S.history[0].entries[0])").indexOf("8 km in 45 min") === 0,
     b.g("entryLine(S.history[0].entries[0])"));
  const avg = b.g("activityAverages().find(x => x.exId === 'x-xcski')");
  ok("old and new average together as time", avg && avg.unit === "min" && avg.avg === 45, JSON.stringify(avg));
  b.g("summaryRec = null; render()");
  b.click(b.q('.nav button[data-tab="progress"]'));
  ok("Progress shows minutes", /45 min/.test(b.v()));
  ok("clean", b.clean());
  b.win.close();
}

console.log("\n6. the rest");
{
  const b = await up(st([]));
  const ch = b.g("Object.keys(PROFILES).filter(k => !PROFILES[k].builtIn)");
  ok("the rowing layouts are not offered for your own exercises", ch.indexOf("row") < 0 && ch.indexOf("rowint") < 0 && ch.length === 6, ch.join(","));
  b.click(b.q('.nav button[data-tab="library"]'));
  ok("the Library is clean", b.clean());
  const html = fs.readFileSync(__dirname + "/index.html", "utf8");
  ok("no opacity or rgba", !/opacity|rgba\(/.test(html));
  ok("the build is 70 or later", Number((html.match(/const BUILD = "(\d+)"/) || [])[1]) >= 70);
  b.win.close();
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
}
run().catch(e=>{ console.error("harness blew up:", e); process.exit(2); });
