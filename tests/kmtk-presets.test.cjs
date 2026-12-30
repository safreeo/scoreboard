const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
process.chdir(path.resolve(__dirname,'..'));
const memory=new Map(),elements=new Map(),timerRoot={nodes:new Map(),querySelector(s){if(!this.nodes.has(s))this.nodes.set(s,{textContent:'',dataset:{},onclick:null});return this.nodes.get(s)},querySelectorAll(){return []}};
elements.set('app',{innerHTML:''});elements.set('archerName',{value:'Archer A'});
const doc={getElementById:id=>elements.get(id)||null,querySelector:s=>s==='.r106-timer'?timerRoot:null,querySelectorAll:()=>[],addEventListener(){},createElement:()=>({}),head:{appendChild(){}},body:{appendChild(){}}};
let tick=null;
const sandbox={console,document:doc,localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},window:null,navigator:{},location:{},history:{},alert:msg=>{sandbox.lastAlert=msg},confirm:()=>true,requestAnimationFrame:()=>{},setTimeout:()=>{},clearTimeout(){},setInterval(fn){tick=fn;return 1},clearInterval(){tick=null},queueMicrotask,scrollY:0,addEventListener(){}};sandbox.window=sandbox;vm.createContext(sandbox);
const run=code=>vm.runInContext(code,sandbox);
run(fs.readFileSync('app.js','utf8').replace('initialiseApp();\n/* R157','/* R157'));
run("setup=()=>{}; scoring=()=>{}; captureLocation=()=>{}; page=(html,view)=>{window.rendered=html;currentView=view};S.gps=false;");
run(fs.readFileSync('r99-update.js','utf8'));run(fs.readFileSync('fixed-archer-team.js','utf8'));run(fs.readFileSync('kmtk-presets.js','utf8'));
const call=fn=>fn({preventDefault(){},stopPropagation(){}});
(async()=>{
 for(const [kind,age,rounds,ends,arrows,expected,distances] of [
 ['adultIndividual',null,3,5,6,450,[50,40,30]],['youthIndividual','B17',2,6,6,360,[30,30]],['youthIndividual','B15',2,6,6,360,[25,25]],['youthIndividual','B12',2,6,6,360,[20,20]],['adultTeam',null,5,1,6,450,[30,40,50]],['youthTeam','B17',1,5,3,225,[30,30,30]],['youthTeam','B15',1,5,3,225,[25,25,25]],['youthTeam','B12',1,5,3,225,[20,20,20]]]){
  run("S.session=null;S.setup=JSON.parse(JSON.stringify(DEFAULT_SETUP));clearUnfinished();S.active=[];applyKmtkPreset("+JSON.stringify(kind)+","+JSON.stringify(age)+")");
  const isTeam=kind.endsWith('Team');
  if(isTeam)run("S.setup.fixedArcher.names=['A','B','C'];S.active=['A','B','C'];S.setup.fixedArcher.teamName='Team A'");
  assert.equal(run("S.setup.target"),80);assert.equal(run("S.setup.matrix"),'5-1');assert.equal(run("S.setup.rounds"),rounds);assert.equal(run("S.setup.ends"),ends);assert.equal(run("S.setup.arrows"),arrows);
  await run("startSession()");
  assert.equal(run("S.session.archers.length"),isTeam?3:1);assert.equal(run("S.timer.shoot"),kind==='youthTeam'?180:120);
  for(let r=1;r<=rounds;r++){
   for(let e=1;e<=ends;e++){
    for(let i=0;i<(isTeam?3:1);i++){
     assert.equal(run("currentPracticeDistance()"),isTeam?distances[i]:distances[r-1]);
     assert.equal(run("currentEndNo()"),e);
     if(kind==='youthTeam'&&e===1&&i===0){
      const key=run("kmtkSharedTimerKey(S.session)");run("timerPage()");call(timerRoot.querySelector('[data-r106-start]').onclick);for(let k=0;k<11;k++)tick();assert.equal(timerRoot.querySelector('[data-clock]').textContent,'02:59');call(timerRoot.querySelector('[data-r106-back]').onclick);assert(tick);
      run("getEnd(activeArcher(),currentRoundNo(),currentEndNo()).fill('5');submitCurrentEnd()");assert.equal(run("kmtkSharedTimerKey(S.session)"),key);
      assert(tick);tick();run("timerPage()");assert.equal(timerRoot.querySelector('[data-clock]').textContent,'02:58');call(timerRoot.querySelector('[data-r106-back]').onclick);continue;
     }
     run("getEnd(activeArcher(),currentRoundNo(),currentEndNo()).fill('5');submitCurrentEnd()");
    }
   }
   if(r<rounds)run("finishRound();startNextRound()");
  }
  assert(run("allSessionComplete()"));
  assert.equal(run(isTeam?"fixedTeamTotal(S.session)":"scoreMetrics(S.session.archers[0]).total"),expected);
  if(isTeam){run("summary()");assert(sandbox.rendered.includes(expected+' / '+expected));}
  run("finishSession()");assert(run("S.history[0].setup.kmtkPreset.kind")===kind);
  console.log('PASS',kind,age||'',expected);
 }
 // Individual formats preserve whichever practice mode was selected, and all active archers.
 for(const [kind,age] of [['adultIndividual',null],['youthIndividual','B17'],['youthIndividual','B15'],['youthIndividual','B12']]){
  run("S.session=null;clearUnfinished();S.setup={...DEFAULT_SETUP,mode:'team'};S.active=['Ali','Bakar','Chong','Daud'];applyKmtkPreset("+JSON.stringify(kind)+","+JSON.stringify(age)+")");
  assert.equal(run("S.setup.mode"),'team');assert.equal(run("S.active.join(',')"),'Ali,Bakar,Chong,Daud');
  await run("startSession()");assert.equal(run("S.session.archers.length"),4);
  assert(!run("S.setup.fixedArcher"));
  run("S.session=null;clearUnfinished();S.setup={...DEFAULT_SETUP,mode:'personal'};S.active=[];applyKmtkPreset("+JSON.stringify(kind)+","+JSON.stringify(age)+")");
  assert.equal(run("S.setup.mode"),'personal');
 }
 // Rendered form and directly entered names are authoritative, in shooting order.
 run("S.session=null;clearUnfinished();S.setup={...DEFAULT_SETUP,mode:'team'};S.active=[];applyKmtkPreset('adultTeam')");
 const html=run("formatFieldsHTML()");
 assert(html.includes('Archer 1 (30m)')&&html.includes('Archer 2 (40m)')&&html.includes('Archer 3 (50m)'));
 assert(html.indexOf('id="fixedTeamName"')<html.indexOf('id="fixedArcherName0"'));
 for(const [id,value] of [['fixedTeamName','Assafra'],['fixedArcherName0','Ali'],['fixedArcherName1','Bakar'],['fixedArcherName2','ALI']])elements.set(id,{value});
 await run("startSession()");assert.equal(run("S.session"),null);
 elements.get('fixedArcherName2').value='Chong';
 elements.set('fixedDistance1',{value:'45'});
 run("syncSetup()");assert(run("formatFieldsHTML().includes('Archer 2 (45m)')"));
 await run("startSession()");assert.equal(run("S.session.archers.map(a=>a.name+':'+a.fixedDistance).join(',')"),'Ali:30,Bakar:45,Chong:50');
 assert(run("S.archers.includes('Ali')&&S.archers.includes('Bakar')&&S.archers.includes('Chong')"));
 for(const id of ['fixedTeamName','fixedArcherName0','fixedArcherName1','fixedArcherName2','fixedDistance1'])elements.delete(id);
 run("S.session=null;clearUnfinished();S.setup={...DEFAULT_SETUP,mode:'team'};S.active=[];applyKmtkPreset('youthTeam','B15')");
 assert(run("formatFieldsHTML().includes('Archer 1 (25m)')&&formatFieldsHTML().includes('Archer 2 (25m)')&&formatFieldsHTML().includes('Archer 3 (25m)')"));
 run("toggleArcher('Ali');toggleArcher('Bakar');toggleArcher('Chong');toggleArcher('Bakar')");
 assert.equal(run("S.setup.fixedArcher.names.join(',')"),'Ali,,Chong');
 run("toggleArcher('Daud')");assert.equal(run("S.setup.fixedArcher.names.join(',')"),'Ali,Daud,Chong');
 console.log('PASS individual practice-mode retention, direct names, duplicate validation, distance labels and archer selection');
 assert.equal(run("kmtkCompare({metrics:{total:10},archer:{scores:[[['5','5']]]}},{metrics:{total:10},archer:{scores:[[['4','3','3']]]}})"),-2);
 console.log('PASS KMTK tie-break and shared timer across archer changes');
})().catch(e=>{console.error(e);process.exitCode=1});
