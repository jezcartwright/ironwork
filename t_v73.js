/* v7.3 — once through, and golf courses that are actually found.
   Golf: OpenGolfAPI answers search with {count, courses:[{id, course_name,
   city, state, par, …}]}. v7.2 read `name`, which is not there, so every
   reply crashed and showed "could not reach". The course record has no tees;
   they come from /v1/courses/{id}/tees ({tees:[{tee_name, gender,
   total_yardage, par?}]}), or failing that the fuller /api/v1/courses/{id}
   ({tees:[{tee_name, gender, par, yardage}]}). The fake below answers in
   exactly those shapes, from the API's own source (github.com/opengolfapi/api).
   Rotation: each variation for one pass of Drive, Root, Reach; the grid is a
   12-session cycle in four rows, Var 1 to Var 4. */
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
function st(extra){
  return Object.assign({v:1, units:"kg", bar:20, figure:"m", courses:[], nudge:{}, custom:[], history:[],
    current:null, sessionIndex:0, roadIndex:0, sick:[], updatedAt:Date.now()}, extra || {});
}

/* OpenGolfAPI, as its source answers */
const COURSES = [
  {id:"7abf", course_name:"Meadow Club", city:"Fairfax", state:"CA", par:71, holes:18},
  {id:"f216", course_name:"Peacock Gap Golf Club", city:"San Rafael", state:"CA", par:71, holes:18},
  {id:"6e05", course_name:"Marin Country Club", city:"Novato", state:"CA", par:72, holes:18},
  {id:"4097", course_name:"Pebble Beach Golf Linkstm", city:"Pebble Beach", state:"CA", par:72, holes:18},
  {id:"aaaa", course_name:"San Geronimo Golf Course", city:"San Geronimo", state:"CA", par:null, holes:18}
];
const TEES = {   /* /v1/courses/{id}/tees */
  "f216": [{tee_name:"Blue", gender:"M", total_yardage:6354, par:71, course_rating:70.8, slope:126},
           {tee_name:"White", gender:"M", total_yardage:6000, par:71},
           {tee_name:"White", gender:"F", total_yardage:6000, par:73},
           {tee_name:"Red", gender:"F", total_yardage:5400}],            // no par of its own
  "6e05": [{tee_name:"Gold", gender:"M", total_yardage:6500}]
};
const FULL = {   /* /api/v1/courses/{id} — only some courses have tees here */
  "7abf": {id:"7abf", course_name:"Meadow Club", par:71, tees:[{tee_name:"Black", gender:"male", par:71, yardage:6500},
                                                                {tee_name:"Green", gender:"male", par:71, yardage:6100}]}
};

async function up(opts){
  opts = opts || {};
  const cloud = makeCloud();
  cloud.docs.u1 = {state: st(opts.state), updatedAt: Date.now(), device:"seed"};
  const b = boot({cloud: cloud});
  b.win.confirm = ()=> true; b.win.scrollTo = ()=>{};
  b.calls = [];
  b.win.fetch = (url)=>{
    const u = String(url); b.calls.push(u.replace("https://api.opengolfapi.org", ""));
    const json = (body, status)=> Promise.resolve({ok:(status || 200) < 400, status:status || 200, json: async ()=> body});
    let m;
    if((m = u.match(/\/v1\/courses\/search\?q=([^&]*)/))){
      const q = decodeURIComponent(m[1]).toLowerCase();
      const hits = COURSES.filter(c => c.course_name.toLowerCase().indexOf(q) > -1);   /* ilike %q% */
      return json({count:hits.length, courses:hits});
    }
    if((m = u.match(/\/api\/v1\/courses\/([^/?]+)$/))) return FULL[m[1]] ? json(FULL[m[1]]) : json({error:"not found"}, 404);
    if((m = u.match(/\/v1\/courses\/([^/?]+)\/tees$/))) return json({tees: TEES[m[1]] || []});
    if((m = u.match(/\/v1\/courses\/([^/?]+)$/))){
      const c = COURSES.find(x => x.id === m[1]);
      return c ? json(Object.assign({}, c, {scorecard:[]})) : json({error:"nope"}, 404);   /* no tees, as the source */
    }
    return json({error:"?"}, 404);
  };
  await b.win.ironworkSignedIn("u1", {});
  const D = b.win.document;
  b.click = (el)=> el.dispatchEvent(new b.win.MouseEvent("click", {bubbles:true}));
  b.q = (s)=> D.querySelector(s); b.qa = (s)=> Array.from(D.querySelectorAll(s));
  b.v = ()=> D.getElementById("view").innerHTML;
  b.golf = async ()=>{
    b.click(b.q('#view [data-act="openPicker"]'));
    b.click(b.q('#view [data-pick="x-golf"]'));
    b.click(b.q('#view [data-act="startPicked"]'));
  };
  b.search = async (text)=>{
    const box = b.q('#view [data-coursesearch]'); box.focus();
    box.value = text; box.dispatchEvent(new b.win.Event("input", {bubbles:true}));
    await wait(450);
  };
  b.names = ()=> b.qa('#view .hit b').map(x => x.textContent);
  b.pick = async (name)=>{
    const h = b.qa('#view .hit').find(x => x.querySelector("b").textContent === name);
    b.click(h); await wait(60);
  };
  b.meta = ()=> b.g("S.current.entries[0].meta");
  b.teeLabels = ()=> b.qa('#view .tee-b').map(x => x.textContent);
  return b;
}

async function run(){

console.log("\n1. golf: courses are found from OpenGolfAPI's real reply");
{
  const b = await up(); await b.golf();
  await b.search("Peacock");
  ok("the course is found", b.names().join("|") === "Peacock Gap Golf Club", b.names().join("|") || b.q("#courseResults").textContent);
  ok("with its town", /San Rafael, CA/.test(b.q("#courseResults").textContent));
  ok("no false 'could not reach'", !/Could not reach/.test(b.q("#courseResults").textContent));
  ok("it asked the search endpoint", b.calls.some(c => /^\/v1\/courses\/search\?q=Peacock/.test(c)), b.calls.join(" "));
  await b.pick("Peacock Gap Golf Club");
  ok("the tees came from the /tees endpoint", b.calls.some(c => c === "/v1/courses/f216/tees"), b.calls.join(" "));
  ok("every tee set is offered", b.teeLabels().length === 4, b.teeLabels().join(" | "));
  ok("with par and yardage", /Blue/.test(b.teeLabels()[0]) && /par 71/.test(b.teeLabels()[0]) && /6354y/.test(b.teeLabels()[0]), b.teeLabels()[0]);
  ok("the women's White tees are told apart", b.teeLabels().some(t => /^White \(W\)par 73/.test(t)), b.teeLabels().join(" | "));
  ok("a tee with no par of its own takes the course's", b.teeLabels().some(t => /^Redpar 71/.test(t)), b.teeLabels().join(" | "));
  ok("no tee chosen yet with four to choose from", b.meta().tee === null);
  b.click(b.qa('#view .tee-b')[0]);
  ok("picking Blue gives par 71 for the round", b.g("golfPar(S.current.entries[0].meta)") === 71);
  ok("the course is remembered with its tees and id", (()=>{ const c = b.g("S.courses").find(x => x.name === "Peacock Gap Golf Club");
     return c && c.tees.length === 4 && c.apiId === "f216" && c.par === 71; })());
  b.win.close();
}

console.log("\n2. golf: tees from the fuller record when /tees has none");
{
  const b = await up(); await b.golf();
  await b.search("Meadow");
  await b.pick("Meadow Club");
  ok("it fell back to /api/v1/courses/{id}", b.calls.some(c => c === "/api/v1/courses/7abf"), b.calls.join(" "));
  ok("and found both tee sets", b.teeLabels().length === 2 && /Black/.test(b.teeLabels()[0]) && /par 71/.test(b.teeLabels()[0]) && /6500y/.test(b.teeLabels()[0]),
     b.teeLabels().join(" | "));
  b.win.close();
}

console.log("\n3. golf: one tee set is chosen for you");
{
  const b = await up(); await b.golf();
  await b.search("Marin");
  await b.pick("Marin Country Club");
  ok("the only tees are selected", b.meta().tee === 0 && b.q('#view .tee-b.on') !== null);
  ok("and the par comes with them, from the course", b.g("golfPar(S.current.entries[0].meta)") === 72);
  b.win.close();
}

console.log("\n4. golf: no tee sets on file, but the course's par is");
{
  const b = await up({state:{}}); await b.golf();
  /* Pebble has no tees in either place; its par is 72 */
  await b.search("Pebble");
  ok("the stray 'tm' in the data is trimmed", b.names().join("|") === "Pebble Beach Golf Links", b.names().join("|"));
  await b.pick("Pebble Beach Golf Links");
  ok("the par box is filled with the course's 72", b.q('#view [data-parin]') && b.q('#view [data-parin]').value === "72",
     b.q('#view [data-parin]') && b.q('#view [data-parin]').value);
  ok("and the round's par is 72", b.g("golfPar(S.current.entries[0].meta)") === 72);
  b.win.close();
}

console.log("\n5. golf: nothing on file at all says so plainly");
{
  const b = await up(); await b.golf();
  await b.search("Geronimo");
  await b.pick("San Geronimo Golf Course");
  ok("it says tees and par are not on file", /tees and par are not on file/.test(b.v()));
  ok("and the par box is there to fill once", !!b.q('#view [data-parin]'));
  b.click(b.q('#view [data-courseclear]'));
  ok("Change clears the message", !/not on file/.test(b.v()));
  b.win.close();
}

console.log("\n6. golf: the town in the search, as people type it");
{
  const b = await up(); await b.golf();
  await b.search("Peacock Gap San Rafael");
  ok("the whole phrase misses, so it looks up the longest word and checks the rest",
     b.names().join("|") === "Peacock Gap Golf Club", b.names().join("|") || b.q("#courseResults").textContent);
  await b.search("Meadow Novato");
  ok("but a town that does not match is not offered", b.names().length === 0, b.names().join("|"));
  b.win.close();
}

console.log("\n7. golf: a course remembered before its tees could load gets them now");
{
  const b = await up({state:{courses:[{name:"Peacock Gap Golf Club", city:"San Rafael", state:"CA", tees:[], apiId:"f216"}]}});
  await b.golf();
  await b.search("Pea");
  ok("offered as played before", /played before/.test(b.q("#courseResults").textContent));
  await b.pick("Peacock Gap Golf Club");
  ok("its tees are fetched and kept", b.teeLabels().length === 4 && b.g("S.courses")[0].tees.length === 4, b.teeLabels().join(" | "));
  b.win.close();
}

console.log("\n8. the rotation: once through");
{
  const b = await up();
  const v = (slot, i)=> b.g("variantFor('" + slot + "', " + i + ").id");
  ok("Drive's squat changes every Drive", v("squat", 0) !== v("squat", 3) && v("squat", 3) !== v("squat", 6) && v("squat", 6) !== v("squat", 9));
  ok("and is back after 12 sessions", v("squat", 0) === v("squat", 12));
  ok("Root and Reach the same", v("deadlift", 1) !== v("deadlift", 4) && v("deadlift", 1) === v("deadlift", 13) &&
     v("vpullHeavy", 2) !== v("vpullHeavy", 5) && v("vpullHeavy", 2) === v("vpullHeavy", 14));
  ok("a cycle is 12 sessions", b.g("CYCLE") === 12 && JSON.stringify(b.g("blockBounds(88)")) === JSON.stringify({start:84, end:95}));
  ok("a nudged slot still moves along one", (()=>{ b.win.eval("S.nudge = {squat:1}"); const r = v("squat", 0) === b.g("SLOTS.squat.pool[1].id"); b.win.eval("S.nudge = {}"); return r; })());
  b.win.close();
}

console.log("\n9. the rhythm grid: four rows, Var 1 to Var 4");
{
  /* sessions 84–88 done every other day, 89 next */
  const hist = [];
  for(let i = 0; i <= 88; i++){
    const n = (88 - i) * 2;
    const key = ["A","B","C"][i % 3];
    hist.push({key:key, index:i, open:false, day:ago(n), date:ago(n) + "T16:00:00.000Z", minutes:40, effort:7,
      entries:[{slot:"squat", exId:"back-squat", track:"load", sets:[{w:60, r:6, done:true}]}]});
  }
  const b = await up({state:{history:hist, sessionIndex:89}});
  const labels = b.qa('#view .rgrid .rgl').map(x => x.textContent);
  ok("rows are labeled Var 1 to Var 4, then Also", ["Var 1","Var 2","Var 3","Var 4","ALSO"].every(l => labels.includes(l)), labels.join(","));
  ok("twelve session boxes", b.qa('#view .rgrid .rbx').length === 12);
  ok("five done, the sixth next", b.qa('#view .rgrid .rbx.on').length === 5 && b.qa('#view .rgrid .rbx.next').length === 1);
  ok("the header", /5 of 12 sessions/.test(b.q('#view h2.head') ? b.qa('#view h2.head').map(h => h.textContent).join(" ") : ""));
  ok("the eyebrow says one full cycle", /Rhythm · one full cycle/.test(b.v()));
  ok("7 to go until the cycle starts again", /7 to go until the cycle starts again/.test(b.v()));
  ok("the explanation says once", /Twelve sessions, every exercise once, then the cycle starts again/.test(b.v()));
  ok("no trace of the nine-session block", !/of 9 sessions|Nine sessions|three times/.test(b.v()));
  b.win.close();
}

console.log("\n10. 'New' means never done before");
{
  const hist = [];
  for(let i = 0; i < 12; i++){
    const key = ["A","B","C"][i % 3];
    hist.push({key:key, index:i, open:false, day:ago(30 - i * 2), date:ago(30 - i * 2) + "T16:00:00.000Z", minutes:40, effort:7,
      entries:[]});
  }
  const b = await up({state:{history:hist, sessionIndex:12}});
  /* the logged sessions carry the exercises the programme gave them */
  b.win.eval("S.history.forEach(h => { h.entries = SESSIONS[h.index % 3].blocks.flatMap(x => x.items).map(it => ({slot:it.slot, exId:variantFor(it.slot, h.index).id, track:'load', sets:[{w:20,r:8,done:true}]})); })");
  ok("in the second cycle nothing is new", !b.g("SESSIONS[0].blocks.flatMap(x => x.items).some(it => isNewVariant(it.slot, 12))"));
  ok("a slot moved to an exercise never done is new", (()=>{ b.win.eval("S.nudge = {squat:0}; S.history.forEach(h => h.entries = h.entries.filter(e => e.exId !== variantFor('squat', 12).id))");
     return b.g("isNewVariant('squat', 12)") === true; })());
  ok("with no history at all nothing is badged", (()=>{ b.win.eval("S.history = []"); return b.g("isNewVariant('squat', 0)") === false; })());
  b.win.close();
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
}
run().catch(e=>{ console.error("harness blew up:", e); process.exit(2); });
