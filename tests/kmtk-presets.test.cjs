const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
process.chdir(path.resolve(__dirname,'..'));
const memory=new Map(),elements=new Map(),styles=[],timerRoot={nodes:new Map(),querySelector(s){if(!this.nodes.has(s))this.nodes.set(s,{textContent:'',dataset:{},onclick:null});return this.nodes.get(s)},querySelectorAll(){return []}};
elements.set('app',{innerHTML:''});elements.set('archerName',{value:'Archer A'});
function node(tag){
 return {tag,children:[],value:'',textContent:'',className:'',attributes:{},listeners:{},appendChild(child){this.children.push(child);return child;},replaceChildren(){this.children=[];},querySelectorAll(){return [];},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,v){this.listeners[k]=v;},remove(){if(this.id)elements.delete(this.id);},focus(){},click(){if(tag==='a')shareURL=this.href;}};
}
const doc={getElementById:id=>elements.get(id)||null,querySelector:s=>s==='.r106-timer'?timerRoot:null,querySelectorAll:()=>[],addEventListener(){},createElement:node,head:{appendChild(el){styles.push(el.textContent||'')}},body:{appendChild(el){if(el.id)elements.set(el.id,el);}}};
let tick=null,shareURL='';
const sandbox={console,document:doc,localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},window:null,navigator:{},location:{},history:{},alert:msg=>{sandbox.lastAlert=msg},confirm:()=>true,requestAnimationFrame:()=>{},setTimeout:()=>{},clearTimeout(){},setInterval(fn){tick=fn;return 1},clearInterval(){tick=null},queueMicrotask,scrollY:0,addEventListener(){}};sandbox.window=sandbox;vm.createContext(sandbox);
const run=code=>vm.runInContext(code,sandbox);
run(fs.readFileSync('app.js','utf8').replace('initialiseApp();\n/* R157','/* R157'));
run("setup=()=>{}; scoring=()=>{}; captureLocation=()=>{}; page=(html,view)=>{window.rendered=html;currentView=view};S.gps=false;");
run(fs.readFileSync('r99-update.js','utf8'));
run(fs.readFileSync('report-print-layout.js','utf8'));
sandbox.MutationObserver=class {observe(){}};
run("window.r77HighestLabels=matrix=>resultStatLabels({matrix});window.r77HighestCounts=(a,m)=>resultStatLabels({matrix:m}).map(v=>scoreCountFor(a,v));window.r78Format=s=>s.arrows+'A × '+s.ends+'E × '+s.rounds+'R';window.r76OutputDialog=(kind,index)=>{window.pdfDialog=[kind,index]};");
run(fs.readFileSync('r109-update.js','utf8'));
run(fs.readFileSync('fixed-archer-team.js','utf8'));run(fs.readFileSync('kmtk-presets.js','utf8'));
const call=fn=>fn({preventDefault(){},stopPropagation(){}});
(async()=>{
 // The selected visual state is shared by custom and official presets in both modes.
 const originalQuery=doc.querySelector;
 let presetHTML='';
 const presetList={insertAdjacentElement(where,block){presetHTML=block.innerHTML;}};
 doc.querySelector=selector=>selector==='.setup-page .preset-list'?presetList:originalQuery(selector);
 run("window.originalPresets=S.presets;S.presets=[{...DEFAULT_SETUP,name:'Quick 1'},{...DEFAULT_SETUP,name:'Quick 2'},{...kmtkSettings('youthIndividual','B15'),name:'Saved KMTK'}]");
 const assertSelected=kind=>{
   assert.equal((presetHTML.match(/ kmtk-selected/g)||[]).length,kind?1:0);
   assert.equal((presetHTML.match(/aria-pressed="true"/g)||[]).length,kind?1:0);
   if(kind)assert(presetHTML.includes('kmtk-selected" aria-pressed="true" data-kmtk="'+kind+'"'));
 };
 for(const mode of ['personal','team']){
   run("S.setup={...DEFAULT_SETUP,mode:"+JSON.stringify(mode)+"};applyPreset(1)");
   assert.equal(run("S.setup.mode"),mode);
   assert(!run("presetMatch(S.presets[0])"));assert(run("presetMatch(S.presets[1])"));assertSelected(null);
   run("applyKmtkPreset('adultIndividual')");assert.equal(run("S.setup.mode"),mode);assertSelected('adultIndividual');
   assert(!run("S.presets.some(p=>presetMatch(p))"));
   run("applyKmtkPreset('youthIndividual','B15')");assert.equal(run("S.setup.mode"),mode);assertSelected('youthIndividual');
   if(mode==='personal'){assert(presetHTML.includes('kmtk-selected" aria-pressed="true" data-kmtk="youthIndividual" data-age="B15"'));assert(!presetHTML.includes('Berpasukan'));assert(presetHTML.includes('KMTK Individu Remaja U17')&&presetHTML.includes('KMTK Individu Remaja U15')&&presetHTML.includes('KMTK Individu Cilik U12'));}
   else {assert(presetHTML.includes(' • U15'));assert(presetHTML.includes('KMTK Berpasukan Dewasa')&&presetHTML.includes('KMTK Berpasukan Remaja/Cilik'));}
   run("applyPreset(2)");assert(run("presetMatch(S.presets[2])"));assertSelected(null);
   assert(run("S.setup.kmtkPreset.kind==='youthIndividual'")); // scoring marker preserved
 }
 run("applyKmtkPreset('adultTeam')");assertSelected('adultTeam');
 run("applyKmtkPreset('youthTeam','B12')");assertSelected('youthTeam');assert(presetHTML.includes(' • U12'));
 run("applyPreset(0)");assertSelected(null);assert(run("presetMatch(S.presets[0])"));
 run("setMode('personal');localStorage.setItem('scoreboard_language_v11','bm');setup()");
 assert(presetHTML.includes('KMTK Individu Remaja B17')&&presetHTML.includes('KMTK Individu Remaja B15')&&presetHTML.includes('KMTK Individu Cilik B12'));
 assert(!presetHTML.includes('data-kmtk="adultTeam"')&&!presetHTML.includes('data-kmtk="youthTeam"'));
 run("chooseKmtkPreset('youthIndividual','B12')");assertSelected('youthIndividual');assert.equal(run('S.setup.distance'),20);
 assert(presetHTML.includes('data-kmtk="youthIndividual" data-age="B12"'));
 run("setMode('team');setup()");assert(presetHTML.includes('B17 / B15 / B12')&&presetHTML.includes('KMTK Berpasukan Dewasa'));
 run("localStorage.removeItem('scoreboard_language_v11')");

 assert(styles.some(css=>css.includes('.kmtk-preset.kmtk-selected{border-color:#075a9c!important;background:#075a9c!important;color:#fff!important')));
 doc.querySelector=originalQuery;
 run("S.presets=originalPresets");
 console.log('PASS consistent dark-blue selected preset state, both practice modes, saved KMTK scoring metadata and category display');
 for(const [kind,age,rounds,ends,arrows,expected,distances] of [
 ['adultIndividual',null,3,5,6,450,[50,40,30]],['youthIndividual','B17',2,6,6,360,[30,30]],['youthIndividual','B15',2,6,6,360,[25,25]],['youthIndividual','B12',2,6,6,360,[20,20]],['adultTeam',null,5,1,6,450,[30,40,50]],['youthTeam','B17',1,5,3,225,[30,30,30]],['youthTeam','B15',1,5,3,225,[25,25,25]],['youthTeam','B12',1,5,3,225,[20,20,20]]]){
  run("S.session=null;S.setup=JSON.parse(JSON.stringify(DEFAULT_SETUP));clearUnfinished();S.active=[];applyKmtkPreset("+JSON.stringify(kind)+","+JSON.stringify(age)+")");
  const isTeam=kind.endsWith('Team');
  if(isTeam)run("S.setup.fixedArcher.names=['A','B','C'];S.active=['A','B','C'];S.setup.fixedArcher.teamName='Team A'");
  assert.equal(run("S.setup.target"),80);assert.equal(run("S.setup.matrix"),'5-1');assert.equal(run("S.setup.rounds"),rounds);assert.equal(run("S.setup.ends"),ends);assert.equal(run("S.setup.arrows"),arrows);
  await run("startSession()");
  assert.equal(run("fixedRoundView()"),kind==='adultTeam');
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
   if(r<rounds){if(kind==='adultTeam')assert.equal(run("currentRoundNo()"),r+1);else run("finishRound();startNextRound()");}
  }
  assert(run("allSessionComplete()"));
  assert.equal(run(isTeam?"fixedTeamTotal(S.session)":"scoreMetrics(S.session.archers[0]).total"),expected);
  if(isTeam){run("summary()");assert(sandbox.rendered.includes(expected+' / '+expected));}
  run("finishSession()");assert(run("S.history[0].setup.kmtkPreset.kind")===kind);
  if(isTeam){await run("fixedTeamShare(0)");assert(decodeURIComponent(shareURL).includes("Team score: "+expected+"/"+expected+" pts*")); assert(sandbox.rendered.includes(expected+"/"+expected)&&sandbox.rendered.includes("ACCURACY &amp; POINT BREAKDOWN")&&sandbox.rendered.includes("<b>5:</b> <span>"+(expected/5)+"</span>"));}
  if(kind==='adultIndividual'){
    let individualHTML='';
    sandbox.open=()=>({document:{write(html){individualHTML=html},close(){}}});
    run("r76Print(S.history[0],new Set(['summary','arrowdetails','highest','score','average','breakdown']))");
    assert(individualHTML.includes('<h2>Scoring Summary</h2>')&&individualHTML.includes('ROUND 3 - 30m'));
    assert.equal((individualHTML.match(/class="report-total-row"/g)||[]).length,3);
    assert(!individualHTML.includes('<tfoot')&&individualHTML.includes('report-keep report-table-block')&&individualHTML.includes('report-keep report-breakdown'));
    assert(individualHTML.includes('@page{margin:9mm}')&&!individualHTML.includes('size:A4 landscape'));
    assert(individualHTML.includes('450')&&individualHTML.includes('Accuracy & Point Breakdown'));
    console.log('PASS individual PDF compact layout, intact Round tables, single totals and breakdown');
  }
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
 // Multiple teams: active candidate pool, visible picker, manual names and preserved roster.
 run("S.session=null;clearUnfinished();S.setup={...DEFAULT_SETUP,mode:'team'};S.archers=['A1','A2','A3','B1','B2','B3','C1','C2','C3','Reserve','Inactive'];S.active=S.archers.slice(0,10);applyKmtkPreset('adultTeam')");
 assert(run("formatFieldsHTML().includes('Number of Teams')"));
 run("fixedSetTeamCount(1);fixedSetTeamCount(1)");
 assert.equal(run("S.setup.fixedArcher.teamCount"),3);
 assert.equal(run("S.active.length"),10);
 const rosterHTML=run("formatFieldsHTML()");
 assert.equal((rosterHTML.match(/class="fixed-picker"/g)||[]).length,9);
 assert.equal((rosterHTML.match(/<span aria-hidden="true">▼<\/span>/g)||[]).length,9);
 assert(rosterHTML.includes('<h3 class="kmtk-section-highlight">Team 1</h3>')&&rosterHTML.includes('<h3 class="kmtk-section-highlight">Team 3</h3>'));
 assert(styles.some(css=>css.includes('.fixed-picker span{font-size:11px;font-weight:900;line-height:1')));
 assert(rosterHTML.includes('onclick="fixedOpenArcherPicker(8)"'));
 assert(!rosterHTML.includes('<select aria-label="Choose active archer"'));
 assert(rosterHTML.includes('id="fixedTeamName2"')&&rosterHTML.includes('id="fixedArcherName8"'));
 for(let i=0;i<3;i++)elements.set(i?'fixedTeamName'+i:'fixedTeamName',{value:['Alpha','Bravo','Charlie'][i]});
 const names=['A1','A2','A3','B1','B2','B3','C1','C2','C3'];
 for(let i=0;i<9;i++)elements.set('fixedArcherName'+i,{value:names[i]});
 // Exercise a real button's bound click callback, without the KMTK search box, and
 // a saved (but not yet active) name. The popup is independent of native selects.
 run("fixedOpenArcherPicker(8)");
 let dialog=elements.get('fixedArcherPickerDialog'),card=dialog.children[0];
 let list=card.children.find(n=>n.className==='fixed-picker-list');
 assert.equal(list.children.length,11);
 assert.equal(list.children[0].textContent,'A1');
 assert.equal(list.children[10].textContent,'Inactive');
 assert(!card.children.find(n=>n.className==='fixed-picker-search'));
 list.children.find(n=>n.textContent==='Reserve').onclick();
 assert.equal(elements.get('fixedArcherName8').value,'Reserve');assert(!elements.has('fixedArcherPickerDialog'));
 run("fixedOpenArcherPicker(8)");
 dialog=elements.get('fixedArcherPickerDialog');list=dialog.children[0].children.find(n=>n.className==='fixed-picker-list');
 list.children.find(el=>el.textContent==='Inactive').onclick();
 assert.equal(elements.get('fixedArcherName8').value,'Inactive');assert(run("S.active.includes('Inactive')"));
 // Registered names remain accessible even when zero chips are active.
 run("S.active=[];fixedOpenArcherPicker(8)");
 dialog=elements.get('fixedArcherPickerDialog');list=dialog.children[0].children.find(n=>n.className==='fixed-picker-list');
 assert.equal(list.children.length,11);list.children.find(el=>el.textContent==='C3').onclick();
 assert.equal(elements.get('fixedArcherName8').value,'C3');
 // Even with an entirely empty Archer List, the dropdown opens and explains manual entry.
 run("S.active=[];S.archers=[];fixedOpenArcherPicker(8)");
 dialog=elements.get('fixedArcherPickerDialog');list=dialog.children[0].children.find(n=>n.className==='fixed-picker-list');
 assert(list.children[0].textContent.includes('No saved archers'));
 dialog.children[0].children.find(n=>n.className.includes('fixed-picker-close')).onclick();assert(!elements.has('fixedArcherPickerDialog'));
 run("S.archers=['A1','A2','A3','B1','B2','B3','C1','C2','C3','Reserve','Inactive'];S.active=S.archers.slice(0,10)");
 elements.get('fixedArcherName8').value='Manual C3';
 elements.get('fixedTeamName2').value='alpha';
 await run("startSession()");assert.equal(run("S.session"),null);
 elements.get('fixedTeamName2').value='Charlie';
 elements.get('fixedArcherName8').value='a1';await run("startSession()");assert.equal(run("S.session"),null);
 elements.get('fixedArcherName8').value='Manual C3';
 await run("startSession()");assert.equal(run("S.session.archers.length"),9);
 assert.equal(run("S.session.archers.map(a=>a.fixedDistance).join(',')"),'30,40,50,30,40,50,30,40,50');
 assert.equal(run("S.session.archers[8].name"),'Manual C3');assert(run("S.archers.includes('Manual C3')"));
 for(let i=0;i<3;i++)elements.delete(i?'fixedTeamName'+i:'fixedTeamName');
 for(let i=0;i<9;i++)elements.delete('fixedArcherName'+i);
 // Team 3 may record first; within each team maintain Archer 1 -> 2 -> 3; round waits for all teams.
 run("fixedSelectTeam(2)");assert.equal(run("S.session.idx"),6);
 assert(run("archerTabs().includes('Charlie')&&archerTabs().includes('Manual C3')&&!archerTabs().includes('A1 ·')"));
 run("fixedSelectArcher(7);getEnd(activeArcher(),1,1).fill('3');submitCurrentEnd()");
 assert(!run("endLocked(activeArcher(),1,1)"));
 run("fixedSelectTeam(2)");
 for(let i=0;i<9;i++){
  const ix=run("S.session.idx");
  assert.equal(ix,(i+6)%9);
  run("getEnd(activeArcher(),1,1).fill(String(5-Math.floor(S.session.idx/3)));submitCurrentEnd()");
 }
 assert(run("allArchersRoundComplete(1)"));
 // Recover an actual unfinished multi-team session and finish its remaining rounds.
 run("S.session=null;resumeUnfinished()");
 assert.equal(run("S.session.archers.length"),9);
 for(let r=2;r<=5;r++){
  assert.equal(run("currentRoundNo()"),r);
  for(let i=0;i<9;i++){
   assert.equal(run("S.session.idx"),i);
   assert.equal(run("currentPracticeDistance()"),30+10*(i%3));
   run("getEnd(activeArcher(),currentRoundNo(),currentEndNo()).fill(String(5-Math.floor(S.session.idx/3)));submitCurrentEnd()");
  }
 }
 assert(run("allSessionComplete()"));
 assert.equal(run("fixedTeamResults(S.session).map(t=>t.name+':'+t.total+':'+t.rank).join(',')"),'Alpha:450:1,Bravo:360:2,Charlie:270:3');
 run("summary()");assert(sandbox.rendered.includes('Alpha')&&sandbox.rendered.includes('Bravo')&&sandbox.rendered.includes('Charlie')&&sandbox.rendered.includes('270 / 450'));
 assert.equal((sandbox.rendered.match(/5\/5 rounds submitted/g)||[]).length,3);
 run("finishSession()");assert.equal(run("S.history[0].setup.fixedArcher.teamCount"),3);
 assert(sandbox.rendered.includes('Manual C3')&&sandbox.rendered.includes('450 / 450'));
 let printHTML='',popup=null,openCalls=[];
 sandbox.open=(url)=>{openCalls.push(url);return popup={location:{href:''},document:{write(s){printHTML=s},close(){}},focus(){},print(){}}};
 run("S.history[0].location='Putatan, Sabah';S.history[0].completedAt='2026-12-30T12:36:00.000Z'");
 run("historyFilters={archer:'ALL',period:'ALL',distance:'ALL'}");
 const multiTeamHistory=run('historyListHTML()');
 assert(multiTeamHistory.includes('history-wide-title')&&multiTeamHistory.includes('3 teams • Top score: 450 pts'));
 assert.match(multiTeamHistory,/<div class="history-date">\s*<b>\s*30\/12\/2026\s*<\/b>\s*<span>\s*Wed •\s*20:36\s*<\/span>/);
 assert.match(multiTeamHistory,/<div class="history-result">\s*<b>\s*3 teams • Top score: 450 pts\s*<\/b>\s*<\/div>\s*<div class="history-note-actions">/);
 run("S.history[0].note='Test note'");
 const teamWithNote=run('historyListHTML()');
 assert(teamWithNote.includes('Test note')&&teamWithNote.includes('history-note-row'));
 assert(teamWithNote.split('</section>')[0].includes('ADD NOTE'));
 assert(!teamWithNote.split('</section>')[0].includes('history-note-icon'));
 run("delete S.history[0].note");
 console.log('PASS multi-team history datetime, left title, add/edit note controls');

 await run("fixedTeamShare(0)");
 const shared=decodeURIComponent(shareURL.slice('https://wa.me/?text='.length));
 assert(shared.startsWith('🎯 *Archery Team Results*\n*30-12-2026*'));
 assert(shared.includes(' | Wed | '));
 assert(shared.includes('30m/40m/50m | 80cm | 5-1 | 6A × 1E × 5R'));
 assert(shared.includes('1. *Alpha*')&&shared.includes('2. *Bravo*')&&shared.includes('3. *Charlie*'));
 assert(shared.includes('*Team score: 450/450 pts*\n\n2. *Bravo*'));
 assert(shared.includes('*Team score: 360/450 pts*\n\n3. *Charlie*'));
 assert(shared.endsWith('*Team score: 270/450 pts*\n\n--------------------------------------------------\nApp: Scoreboard\nLoc: Putatan, Sabah'));
 assert.equal(openCalls.length,0); // Bypass the legacy individual-score rewriter.
 // A saved GPS coordinate can be resolved when the place name was not yet available.
 run("S.gps=true;S.history[0].location='';S.history[0].coords={lat:5.9,lon:116.1};resolveLocationName=async()=> 'Putatan, Sabah'");
 await run("fixedTeamShare(0)");
 assert.equal(openCalls[0],'');
 assert(decodeURIComponent(popup.location.href).endsWith('App: Scoreboard\nLoc: Putatan, Sabah'));
 assert.equal(run("S.history[0].location"),'Putatan, Sabah');
 // The existing standard GPS fallback preserves recorded coordinates if lookup fails.
 run("S.history[0].location='';resolveLocationName=async()=> ''");
 await run("fixedTeamShare(0)");
 assert(decodeURIComponent(popup.location.href).endsWith('Loc: 5.90000, 116.10000'));
 // No invented location when GPS is disabled or not captured.
 run("S.gps=false;S.history[0].location='';resolveLocationName=async()=>{throw Error('unexpected lookup')}");
 await run("fixedTeamShare(0)");
 assert(decodeURIComponent(shareURL).endsWith('App: Scoreboard'));
 run("S.gps=true;S.history[0].coords=null");
 await run("fixedTeamShare(0)");
 assert(decodeURIComponent(shareURL).endsWith('App: Scoreboard'));
 run("S.gps=false;S.history[0].location='Putatan, Sabah'");
 console.log('PASS WhatsApp format, team maximum, paragraph spacing, saved and recovered GPS location, no-location case');
 run("fixedTeamPrint(0)");assert(printHTML.includes('Alpha')&&printHTML.includes('Charlie')&&printHTML.includes('270 / 450'));
 assert(printHTML.includes('Scoring Summary')&&printHTML.includes('<table class="meta">')&&printHTML.includes('Maximum Score (Team)')&&printHTML.includes('detail-table fixed-team-arrows')&&printHTML.includes('5/5 rounds submitted'));
 assert(printHTML.includes('Date / Day / Time')&&printHTML.includes('Location')&&printHTML.includes('Putatan, Sabah')&&printHTML.includes('PWA: SCOREBOARD'));
 assert(printHTML.includes('<th>30m</th><th>40m</th><th>50m</th>')&&printHTML.includes('<th>5</th><th>4</th><th>Score %</th><th>Average</th>'));
 assert(printHTML.includes('<th>A1</th>')&&printHTML.includes('Alpha — Accuracy &amp; Point Breakdown')&&printHTML.includes('fill="#4b5563"'));
 assert((printHTML.match(/Accuracy &amp; Point Breakdown/g)||[]).length===12); // 3 teams + 9 archers.
 assert.equal((printHTML.match(/class="report-total-row"/g)||[]).length,12);
 assert(!printHTML.includes('<tfoot')&&!printHTML.includes('size:A4 landscape'));
 assert.equal((printHTML.match(/report-keep report-table-block/g)||[]).length,13); // Ranking, three team tables, nine individual tables.
 assert.equal((printHTML.match(/report-keep report-breakdown/g)||[]).length,12);
 assert(printHTML.includes('class="report-tail"')&&printHTML.includes('@page{margin:9mm}'));
 // Same settings dialog and checkbox behaviour as the normal renderer.
 run("fixedTeamPrintDialog(0)");assert.equal(sandbox.pdfDialog.join(','),'pdf,0');
 run("r76Print(S.history[0],new Set(['summary','arrowdetails','highest','score','average']))");
 assert(!printHTML.includes('Accuracy &amp; Point Breakdown')&&!printHTML.includes('<svg'));
 run("r76Print(S.history[0],new Set(['breakdown']))");
 assert(printHTML.includes('Accuracy &amp; Point Breakdown')&&!printHTML.includes('<h2>Scoring Summary</h2>')&&!printHTML.includes('detail-table fixed-team-arrows'));
 run("r76Print(S.history.find(h=>!h.setup.fixedArcher),new Set(['summary']))");assert(printHTML.includes('class="report-ranking"')&&!printHTML.includes('class="result-ranking-table fixed-team-ranking'));
 // Verify a mixed-score team: 30 arrows with each of 5, 4 and 3.
 run("window.oldFixture=JSON.parse(JSON.stringify(S.history[0]));S.history[0].archers.slice(0,3).forEach((a,i)=>a.scores.forEach(r=>r.forEach(e=>e.fill(String(5-i)))));");
 run("detailedResult(0)");
 assert(sandbox.rendered.includes('360/450')&&sandbox.rendered.includes('4.00')&&sandbox.rendered.includes('80.0%'));
 assert(sandbox.rendered.includes('<b>5:</b> <span>30</span>')&&sandbox.rendered.includes('<b>4:</b> <span>30</span>')&&sandbox.rendered.includes('<b>3:</b> <span>30</span>'));
 assert(sandbox.rendered.includes('33.3%')&&sandbox.rendered.includes('ACCURACY &amp; POINT BREAKDOWN'));
 assert(sandbox.rendered.includes('class="btn soft" onclick="fixedTeamEditTitle(0)">EDIT TITLE')&&sandbox.rendered.includes('class="btn green" onclick="fixedTeamShare(0)">SHARE TO WHATSAPP')&&sandbox.rendered.includes('class="btn primary" onclick="fixedTeamPrintDialog(0)">PRINT / SAVE PDF'));
 assert(sandbox.rendered.includes('<div class="footer result-footer">PWA: SCOREBOARD</div>'));
 // Actual title dialog uses the shared save function and all outputs pick up the new title.
 run("fixedTeamEditTitle(0)");assert(elements.get('resultTitleDialog').innerHTML.includes('Archery Team Practice Results'));
 elements.set('newResultTitle',{value:'Simulasi KMTK 2027'});
 run("closeModal=id=>document.getElementById(id)?.remove();saveResultTitle(0)");
 assert(sandbox.rendered.includes('Simulasi KMTK 2027'));
 await run("fixedTeamShare(0)");assert(decodeURIComponent(shareURL).includes('🎯 *Simulasi KMTK 2027*'));
 run("fixedTeamPrint(0)");assert(printHTML.includes('<title>Simulasi KMTK 2027</title>'));
 assert(printHTML.includes('33.3%')&&printHTML.includes('<b>5:</b> <span>30</span>'));
 run("S.history[0]=oldFixture;S.session.title=oldFixture.title;S.session.note=oldFixture.note||''");
 console.log('PASS team PDF standard metadata/ranking, aggregate and individual breakdown, selectable PDF content, shared edit title and action buttons');
 doc.querySelectorAll=q=>q==='.csv-session-check:checked'?[{value:'0'}]:[];
 run("buildCenteredXLSX=rows=>{window.excelRows=rows;return {};};downloadBlobFile=()=>{};closeModal=()=>{};exportSelectedExcel()");
 assert(sandbox.excelRows.some(r=>r[0]==='Team'&&r[1]==='Bravo'&&r[3]===360));
 assert(sandbox.excelRows.some(r=>r[1]==='50m'&&r[0]===5));
 doc.querySelectorAll=()=>[];
 // Changing count down protects entered names; switching fixed presets preserves teams.
 run("S.session=null;clearUnfinished();S.setup={...DEFAULT_SETUP,mode:'team'};S.active=[];applyKmtkPreset('adultTeam');fixedSetTeamCount(1);fixedSetTeamCount(1);S.setup.fixedArcher.teamName='Alpha';S.setup.fixedArcher.teamNames=['Alpha','Bravo','Charlie'];S.setup.fixedArcher.names=['A1','A2','A3','B1','B2','B3','C1','C2','C3']");
 sandbox.confirm=()=>false;run("fixedSetTeamCount(-1)");assert.equal(run("S.setup.fixedArcher.teamCount"),3);
 sandbox.confirm=()=>true;run("fixedSetTeamCount(-1)");assert.equal(run("S.setup.fixedArcher.teamCount"),2);
 run("applyKmtkPreset('youthTeam','B15')");
 assert.equal(run("S.setup.fixedArcher.teamCount"),2);assert(run("formatFieldsHTML().includes('Archer 3 (25m)')"));
 await run("startSession()");assert.equal(run("S.session.archers.length"),6);
 run("summary()");assert.equal((sandbox.rendered.match(/0\/5 ends submitted/g)||[]).length,2);assert(sandbox.rendered.includes("<th>Ends</th>"));run("scoring()");
 const commonKey=run("kmtkSharedTimerKey(S.session)");assert(commonKey);
 run("timerPage()");call(timerRoot.querySelector('[data-r106-start]').onclick);
 for(let k=0;k<11;k++)tick();assert.equal(timerRoot.querySelector('[data-clock]').textContent,'02:59');
 call(timerRoot.querySelector('[data-r106-back]').onclick);run("fixedSelectTeam(1)");
 run("timerPage()");assert.equal(timerRoot.querySelector('[data-clock]').textContent,'02:59');call(timerRoot.querySelector('[data-r106-back]').onclick);
 for(let i=0;i<6;i++){assert.equal(run("kmtkSharedTimerKey(S.session)"),commonKey);run("getEnd(activeArcher(),currentRoundNo(),currentEndNo()).fill('5');submitCurrentEnd()");}
 assert.notEqual(run("kmtkSharedTimerKey(S.session)"),commonKey);
 assert.equal(run("currentEndNo()"),2);
 run("summary()");assert.equal((sandbox.rendered.match(/1\/5 ends submitted/g)||[]).length,2);
 console.log('PASS 3-team setup, tap picker, search, inactive/empty list fallback, manual names, validation, team navigation, per-team ranking, recovery, PDF/WhatsApp/Excel, count reduction and shared multi-team timer');
 assert.equal(run("kmtkCompare({metrics:{total:10},archer:{scores:[[['5','5']]]}},{metrics:{total:10},archer:{scores:[[['4','3','3']]]}})"),-2);
 console.log('PASS KMTK tie-break and shared timer across archer changes');
})().catch(e=>{console.error(e);process.exitCode=1});
