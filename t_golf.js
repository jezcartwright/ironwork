/* v7.1 — typing a golf course name.
   Before: every lookup redrew the whole screen, replacing the box being typed
   in, so the keyboard and the caret went with it and the name had to be
   started again. Now the box is never replaced while typing; only the list
   under it changes, and a slow answer for an older query cannot overwrite a
   newer one. */
const {makeCloud, boot, wait} = require("./cloudharness");

let pass = 0, fail = 0;
function ok(name, cond, note){
  if(cond){ pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (note ? "  — " + note : "")); }
}
function st(courses){
  return {v:1, units:"kg", bar:20, figure:"m", courses:courses || [], nudge:{}, custom:[], history:[],
    current:null, sessionIndex:0, roadIndex:0, sick:[], updatedAt:Date.now()};
}
const DB = [
  {id:"pb", name:"Pebble Beach Golf Links", city:"Pebble Beach", state:"CA", par:72},
  {id:"pv", name:"Pasatiempo Golf Club",    city:"Santa Cruz",   state:"CA", par:70},
  {id:"pp", name:"Poppy Hills Golf Course", city:"Pebble Beach", state:"CA", par:71},
  {id:"tp", name:"Torrey Pines South",      city:"La Jolla",     state:"CA", par:72}
];

async function up(opts){
  opts = opts || {};
  const cloud = makeCloud();
  cloud.docs.u1 = {state: st(opts.courses), updatedAt: Date.now(), device:"seed"};
  const b = boot({cloud: cloud});
  b.win.confirm = ()=> true; b.win.scrollTo = ()=>{};
  /* the course lookup: each query answers after a delay, slower for short ones
     when asked, so answers can arrive out of order */
  b.lookups = [];
  b.win.fetch = (url)=>{
    const u = String(url);
    b.lookups.push(u);
    const q = decodeURIComponent((u.match(/q=([^&]*)/) || [])[1] || "").toLowerCase();
    const delay = opts.slowShort ? (q.length <= 3 ? 120 : 10) : 10;
    if(opts.down) return new Promise((_, no)=> setTimeout(()=> no(new Error("offline")), delay));
    const id = (u.match(/\/courses\/([^/?]+)$/) || [])[1];
    const body = id ? {tees:[{tee_name:"Blue", par_total:72, total_yards:6800}]}
                    : {courses: DB.filter(c => c.name.toLowerCase().indexOf(q) > -1)};
    return new Promise(res => setTimeout(()=> res({ok:true, json: async ()=> body}), delay));
  };
  await b.win.ironworkSignedIn("u1", {});
  const D = b.win.document;
  b.click = (el)=> el.dispatchEvent(new b.win.MouseEvent("click", {bubbles:true}));
  b.q = (s)=> D.querySelector(s);
  b.qa = (s)=> Array.from(D.querySelectorAll(s));
  b.box = ()=> b.q('#view [data-coursesearch]');
  /* type one character the way a phone does: into the focused box */
  b.type = (ch)=>{
    const el = D.activeElement;
    el.value = el.value + ch;
    el.dispatchEvent(new b.win.Event("input", {bubbles:true}));
    return el;
  };
  b.typeAll = async (text, gap)=>{ for(const ch of text){ b.type(ch); await wait(gap); } };
  b.names = ()=> b.qa('#view .hit b').map(x => x.textContent);
  b.click(b.q('#view [data-act="openPicker"]'));
  b.click(b.q('#view [data-pick="x-golf"]'));
  b.click(b.q('#view [data-act="startPicked"]'));
  b.box().focus();
  return b;
}

async function run(){

console.log("\n1. typing straight through, pausing long enough for lookups");
{
  const b = await up();
  const first = b.box();
  ok("the course box is there and focused", !!first && b.win.document.activeElement === first);
  await b.typeAll("Peb", 400);           /* each pause is longer than the 350 ms wait */
  ok("lookups have run while typing", b.lookups.length >= 1, String(b.lookups.length));
  ok("it is still the same box", b.box() === first);
  ok("and it still has the keyboard", b.win.document.activeElement === first);
  await b.typeAll("ble", 400);
  ok("every letter is there", first.value === "Pebble", first.value);
  ok("still the same box, still focused", b.box() === first && b.win.document.activeElement === first);
  ok("the list fills in underneath", b.names().join("|") === "Pebble Beach Golf Links", b.names().join("|"));
  ok("the list sits under the box", first.nextElementSibling && first.nextElementSibling.id === "courseResults");
  ok("offer to use it as typed", /Use “Pebble” as typed/.test(b.q('#courseResults').textContent));
  ok("no autocorrect fighting the name", first.getAttribute("autocorrect") === "off" && first.getAttribute("spellcheck") === "false");
  b.click(b.q('#view .hit[data-coursepick]'));
  await wait(60);
  ok("picking it chooses the course", b.g("S.current.entries[0].meta.course") === "Pebble Beach Golf Links");
  ok("and its tees arrive", b.qa('#view [data-tee]').length >= 1);
  ok("the search box gives way to the chosen course", !b.box() && /Pebble Beach Golf Links/.test(b.q('#view .chosen').textContent));
  b.win.close();
}

console.log("\n2. an old answer arriving late does not overwrite a newer one");
{
  const b = await up({slowShort:true});
  const first = b.box();
  await b.typeAll("Pa", 50);
  b.type("s"); await wait(380);           /* "Pas" goes out: slow */
  b.type("a"); await wait(380);           /* "Pasa" goes out: fast, lands first */
  await wait(200);                        /* the "Pas" answer lands last */
  ok("both lookups ran", b.lookups.filter(u => /search/.test(u)).length === 2, b.lookups.join(" "));
  ok("the list is for what is in the box", b.names().join("|") === "Pasatiempo Golf Club", b.names().join("|"));
  ok("“as typed” matches the box", /Use “Pasa” as typed/.test(b.q('#courseResults').textContent));
  ok("same box, still focused", b.box() === first && b.win.document.activeElement === first && first.value === "Pasa");
  b.win.close();
}

console.log("\n3. courses played before show from the first letter, with no lookup");
{
  const b = await up({courses:[{name:"Half Moon Bay — Old Course", city:"Half Moon Bay", state:"CA", tees:[{name:"White", par:72}]}]});
  const first = b.box();
  b.type("H"); await wait(400);
  ok("shown after one letter", b.names().join("|") === "Half Moon Bay — Old Course", b.names().join("|"));
  ok("marked as played before", /played before/.test(b.q('#courseResults').textContent));
  ok("no lookup for under three letters", b.lookups.length === 0);
  ok("same box, still focused", b.box() === first && b.win.document.activeElement === first);
  b.win.close();
}

console.log("\n4. no signal: the box keeps working and the typed name can be used");
{
  const b = await up({down:true});
  const first = b.box();
  await b.typeAll("Torrey", 400);
  ok("every letter is there", first.value === "Torrey", first.value);
  ok("same box, still focused", b.box() === first && b.win.document.activeElement === first);
  ok("it says the lookup could not be reached", /Could not reach the course lookup/.test(b.q('#courseResults').textContent));
  b.click(b.q('#view [data-courseown]'));
  ok("using it as typed works", b.g("S.current.entries[0].meta.course") === "Torrey");
  b.win.close();
}

console.log("\n5. Change brings back an empty, working box");
{
  const b = await up();
  await b.typeAll("Popp", 400);
  b.click(b.q('#view .hit[data-coursepick]')); await wait(60);
  b.click(b.q('#view [data-courseclear]'));
  const again = b.box();
  ok("an empty box", again && again.value === "");
  again.focus();
  await b.typeAll("Torr", 400);
  ok("typing works again", again.value === "Torr" && b.box() === again && b.win.document.activeElement === again);
  ok("with the list under it", b.names().join("|") === "Torrey Pines South", b.names().join("|"));
  ok("no fault", !b.q("#faultBox"));
  b.win.close();
}

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
}
run().catch(e=>{ console.error("harness blew up:", e); process.exit(2); });
