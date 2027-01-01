const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
process.chdir(path.resolve(__dirname,'..'));
const memory=new Map(),elements=new Map(),styles=[];
const timerRoot={nodes:new Map(),querySelector(s){if(!this.nodes.has(s))this.nodes.set(s,{textContent:'',dataset:{},onclick:null});return this.nodes.get(s)},querySelectorAll(){return []}};
let shareURL='',pdf='',tick=null;
function node(tag){return {tag,children:[],value:'',textContent:'',className:'',attributes:{},listeners:{},appendChild(child){this.children.push(child);return child},replaceChildren(){this.children=[]},querySelectorAll(){return []},setAttribute(k,v){this.attributes[k]=v},addEventListener(k,v){this.listeners[k]=v},remove(){if(this.id)elements.delete(this.id)},focus(){},click(){if(tag==='a')shareURL=this.href}}}
elements.set('app',{innerHTML:''});
const doc={getElementById:id=>elements.get(id)||null,querySelector:s=>s==='.r106-timer'?timerRoot:null,querySelectorAll:()=>[],addEventListener(){},createElement:node,head:{appendChild(el){styles.push(el.textContent||'')}},body:{appendChild(el){if(el.id)elements.set(el.id,el)}}};
const sandbox={console,document:doc,localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},window:null,navigator:{},location:{},history:{},alert:msg=>sandbox.lastAlert=msg,confirm:()=>true,requestAnimationFrame:()=>{},setTimeout:()=>{},clearTimeout(){},setInterval(fn){tick=fn;return 1},clearInterval(){tick=null},queueMicrotask,scrollY:0,addEventListener(){},open:()=>({document:{write(html){pdf=html},close(){}},focus(){},print(){}})};
sandbox.window=sandbox;vm.createContext(sandbox);const run=code=>vm.runInContext(code,sandbox);
const load=f=>run(fs.readFileSync(f,'utf8'));
run(fs.readFileSync('app.js','utf8').replace('initialiseApp();\n/* R157','/* R157'));
run("setup=()=>{};home=()=>{};captureLocation=()=>{};page=(html,view)=>{window.rendered=html;currentView=view};S.gps=false;S.archers=['Ahmad','Ali','Azman','Siti','Aina'];S.active=['Ali','Ahmad'];");
load('r87-update.js');load('r99-update.js');load('report-print-layout.js');
sandbox.MutationObserver=class {observe(){}};
run("window.r77HighestLabels=matrix=>resultStatLabels({matrix});window.r77HighestCounts=(a,m)=>resultStatLabels({matrix:m}).map(v=>scoreCountFor(a,v));window.r78Format=s=>s.arrows+'A × '+s.ends+'E × '+s.rounds+'R';window.r76OutputDialog=(kind,index)=>{window.pdfDialog=[kind,index]};");
load('r109-update.js');load('fixed-archer-team.js');load('kmtk-presets.js');load('kmtk-multi-category.js');
const json=expr=>JSON.parse(run('JSON.stringify('+expr+')'));
async function choose(kind,cats){
 run("S.session=null;clearUnfinished();S.setup=JSON.parse(JSON.stringify(DEFAULT_SETUP));startPracticeSetup();S.setup.mode='team';S.active=['Ali','Ahmad'];chooseKmtkPreset("+JSON.stringify(kind)+")");
 assert(elements.get('kmtkCategoryDialog').innerHTML.includes('checkbox'));
 if(kind.startsWith('adult')){const html=elements.get('kmtkCategoryDialog').innerHTML;assert.equal((html.match(/type="checkbox"/g)||[]).length,3);assert(html.includes('<b>Mixed</b>')&&html.includes('Campuran'));}
 if(kind.startsWith('youth')){const html=elements.get('kmtkCategoryDialog').innerHTML;assert.equal((html.match(/type="checkbox"/g)||[]).length,9);assert(html.includes('U17 Mixed')&&html.includes('U15 Mixed')&&html.includes('U12 Mixed'));assert(html.includes('U17 Boys')&&html.includes('U17 Girls')&&html.includes('U15 Boys')&&html.includes('U15 Girls')&&html.includes('U12 Boys')&&html.includes('U12 Girls'));for(const key of ['B17 Lelaki','B17 Perempuan','B15 Lelaki','B15 Perempuan','B12 Lelaki','B12 Perempuan'])assert(html.includes(key));}
 for(const c of cats)run('kmtkToggleCategory('+JSON.stringify(c)+',true)');
 await run('kmtkConfirmCategories()');assert(sandbox.rendered.includes('CHANGE CATEGORIES'));
 assert.equal((sandbox.rendered.match(/class="section kmtk-section-highlight"/g)||[]).length,cats.length);
 for(const c of cats)assert(sandbox.rendered.includes('class="section kmtk-section-highlight">'+run('kmtkCategoryLabel('+JSON.stringify(c)+')')+'</div>'));
 assert(sandbox.rendered.includes('<span aria-hidden="true">▼</span>'));
 assert(styles.some(css=>css.includes('.setup-page .kmtk-section-highlight{display:block;background:#075a9c;color:#fff!important')));
 assert(styles.some(css=>css.includes('.kmtk-name-entry button span{font-size:11px;font-weight:900;line-height:1')));
 if(kind.endsWith('Team'))assert.equal((sandbox.rendered.match(/class="kmtk-section-highlight"/g)||[]).length,cats.length);
}
async function setRoster(i,names,teams=[]){
 const count=teams.length||names.length;
 for(let j=1;j<count;j++)await run('kmtkChangeCount('+i+',1)');
 names.forEach((n,j)=>run('kmtkSetName('+i+','+j+','+JSON.stringify(n)+')'));
 teams.forEach((n,j)=>run('kmtkSetTeamName('+i+','+j+','+JSON.stringify(n)+')'));
}
async function switchCat(i){await run('kmtkSwitchCategory('+i+')');}
function submit(v){run("getEnd(activeArcher(),currentRoundNo(),currentEndNo()).fill("+JSON.stringify(String(v))+");submitCurrentEnd()");}
function finishCategory(v){
 for(let j=0;j<2000&&!run('allSessionComplete()');j++){
  if(run('S.session.roundReady')){run('startNextRound()');continue;}
  if(run('allArchersRoundComplete(currentRoundNo())')&&!run('fixedRoundView()')){run('finishRound()');continue;}
  submit(v);
 }
 assert(run('allSessionComplete()'));
}
(async()=>{
 // Personal buttons apply a preset directly, with no gender or roster dialog.
 elements.set('archerName',{value:'Personal Test'});
 run("S.setup.mode='personal';chooseKmtkPreset('adultIndividual')");
 assert.equal(run('S.setup.kmtkPreset.kind'),'adultIndividual');assert.equal(run('S.setup.mode'),'personal');assert.equal(run('S.setup.kmtkPreset.category'),null);
 assert(!elements.has('kmtkCategoryDialog'));assert.equal(elements.get('archerName').value,'Personal Test');
 for(const [age,d] of [['B17',30],['B15',25],['B12',20]]){
   run('chooseKmtkPreset("youthIndividual",'+JSON.stringify(age)+')');
   assert.equal(run('S.setup.kmtkPreset.category'),age);assert.equal(run('S.setup.distance'),d);assert(!elements.has('kmtkCategoryDialog'));assert.equal(run('S.setup.mode'),'personal');
 }
 run("chooseKmtkPreset('adultTeam')");assert.equal(run('S.setup.mode'),'personal');assert(!elements.has('kmtkCategoryDialog'));
 await run('startSession()');assert.equal(run('S.session.archers.length'),1);assert.equal(run('S.session.archers[0].name'),'Personal Test');assert.equal(run('currentPracticeDistance()'),20);
 run('S.session=null;clearUnfinished()');elements.delete('archerName');
 console.log('PASS personal direct individual presets, name retained, no gender/roster dialog or team preset');

 await choose('adultIndividual',['Lelaki','Wanita']);
 await setRoster(0,['Ahmad','Ali']);await setRoster(1,['Siti','Aina']);
 assert(sandbox.rendered.includes('kmtkName1_1')&&sandbox.rendered.includes('50m/40m/30m')&&sandbox.rendered.includes('6A × 5E × 3R'));
 // The simplified picker uses active names first, has no search input, and updates one category slot.
 run('kmtkOpenNamePicker(0,1)');const picker=elements.get('kmtkNamePicker'),card=picker.children[0],list=card.children.find(x=>x.className==='fixed-picker-list');
 assert.equal(list.children[0].textContent,'Ali');
 assert(!card.children.find(x=>x.className==='fixed-picker-search'));assert(list.children.length>=4);list.children[0].onclick();
 run("kmtkSetName(0,1,'AHMAD');kmtkStartBatch()");assert.equal(run('S.session'),null);
 run("kmtkSetName(0,1,'Ali');kmtkStartBatch()");
 assert.equal(run('S.session.archers.length'),2);assert.equal(run('currentPracticeDistance()'),50);
 assert(sandbox.rendered.includes('kmtk-category-strip')&&sandbox.rendered.includes('Men')&&sandbox.rendered.includes('Women'));
 run("enterScore('5')");await switchCat(1);assert.equal(run('activeArcher().name'),'Siti');assert.equal(run('getEnd(activeArcher(),1,1)[0]'),'');
 submit(4);await switchCat(0);assert.equal(run('getEnd(activeArcher(),1,1)[0]'),'5');
 submit(5);finishCategory(5);
 assert(run('allSessionComplete()'));assert(sandbox.rendered.includes('NEXT CATEGORY'));
 assert.equal(run('S.history.length'),0);
 run('showExitDialog()');assert(elements.get('exitDialog').innerHTML.includes('SAVE &amp; EXIT')||elements.get('exitDialog').innerHTML.includes('SAVE & EXIT'));
 run('saveAndExit()');assert.equal(run('S.session'),null);assert.equal(run('getUnfinished().kmtkBatch.sessions.length'),2);
 run('resumePausedSession()');assert.equal(run('S.session.kmtkGroup.category'),'Lelaki');assert(run('allSessionComplete()'));
 await switchCat(1);assert(run('S.session.archers[0].locked[0][0]'));finishCategory(4);
 await run('finishSession()');assert.equal(run('getUnfinished()'),null);assert.equal(run('S.history.length'),2);
 assert.equal(run('S.history[0].kmtkGroup.id'),run('S.history[1].kmtkGroup.id'));
 assert.equal(run('historyRanking(S.history[0])[0].metrics.total'),450);assert.equal(run('historyRanking(S.history[1])[0].metrics.total'),360);
 assert(sandbox.rendered.includes('SHARE SELECTED CATEGORIES')&&sandbox.rendered.includes('PRINT SELECTED CATEGORIES'));
 run("historyFilters={archer:'ALL',period:'ALL',distance:'ALL'}");assert.equal((run('historyListHTML()').match(/class="card history-item/g)||[]).length,1);
 const groupCard=run('historyListHTML()');
 assert(groupCard.includes('history-wide-title kmtk-history-item')&&groupCard.includes('2 categories • 4 archers'));
 assert.match(groupCard,/<div class="history-date"><b>[^<]+<\/b><span>[^<]+ • \d{2}:\d{2}<\/span><\/div>/);
 // A one-category history must keep singular grammar without affecting stored groups.
 const singleCategoryCard=run("(()=>{const all=S.history;try{S.history=[all[0]];return kmtkHistoryCard(all[0],0)}finally{S.history=all}})()");
 assert(singleCategoryCard.includes('1 category • 2 archers')&&!singleCategoryCard.includes('1 categories'));
 const oneArcherCard=run("(()=>{const all=S.history;try{S.history=[{...all[0],archers:all[0].archers.slice(0,1)}];return kmtkHistoryCard(S.history[0],0)}finally{S.history=all}})()");
 assert(oneArcherCard.includes('1 category • 1 archer'));
 run("localStorage.setItem('scoreboard_language_v11','bm')");
 const bmCard=run("(()=>{const all=S.history;try{S.history=[all[0]];return kmtkHistoryCard(all[0],0)}finally{S.history=all}})()");
 assert(bmCard.includes('1 kategori • 2 pemanah'));
 run("localStorage.removeItem('scoreboard_language_v11')");
 const historyCSS=fs.readFileSync('style.css','utf8');
 assert.match(historyCSS,/\.history-item \.history-date\s*\{\s*flex-wrap:\s*nowrap !important/);
 assert.match(historyCSS,/"date date"\s*"result result"\s*"format actions"/);
 assert.match(historyCSS,/\.history-item\.history-wide-title \.history-result\s*\{[^}]*text-align:\s*left !important/);
 console.log('PASS history single/plural categories and archers, bilingual labels, full-width title/date rows');
 // Existing grouped history always has the same note controls as ordinary practice.
 assert(groupCard.includes('ADD NOTE')&&groupCard.includes('editHistoryNote(0)'));
 assert(run('kmtkHistoryCard(S.history[1],1)').includes('editHistoryNote(0)'));
 run('editHistoryNote(0)');
 assert(elements.get('historyNoteDialog').innerHTML.includes('PRACTICE NOTE'));
 elements.set('historyNoteText',{value:'  Group practice <great>  '});run('saveHistoryNote(0)');
 assert.equal(run('S.history[0].note'),'Group practice <great>');
 assert.equal(JSON.parse(memory.get('as_history'))[0].note,'Group practice <great>');
 assert(run('kmtkHistoryCard(S.history[1],1)').includes('Group practice &lt;great&gt;'));
 const savedGroupNote=run('kmtkHistoryCard(S.history[1],1)');
 assert(savedGroupNote.includes('ADD NOTE')&&savedGroupNote.includes('editHistoryNote(0)'));
 assert(!savedGroupNote.includes('history-note-icon')&&!savedGroupNote.includes('deleteHistoryNote(0)'));
 assert(!run('S.history[1].note'));
 run('editHistoryNote(0)');assert(elements.get('historyNoteDialog').innerHTML.includes('Group practice &lt;great&gt;'));
 elements.set('historyNoteText',{value:'Updated note'});run('saveHistoryNote(0)');
 assert.equal(run('S.history[0].note'),'Updated note');
 run('editHistoryNote(0)');elements.set('historyNoteText',{value:'   '});run('saveHistoryNote(0)');assert.equal(run('S.history[0].note'),'');
 assert(run('kmtkHistoryCard(S.history[1],1)').includes('ADD NOTE'));
 run("localStorage.setItem('scoreboard_language_v11','bm')");
 assert(run('kmtkHistoryCard(S.history[1],1)').includes('TAMBAH NOTA'));
 run("localStorage.removeItem('scoreboard_language_v11')");
 console.log('PASS grouped history add/edit/delete note, stable owner across category filters, persistence and BM');


 run("kmtkSelectHistory(0,true)");assert.equal(run('historySelected.size'),2);assert.equal(run('kmtkHistorySelectionCount()'),1);
 run("kmtkSelectHistory(0,false)");assert.equal(run('historySelected.size'),0);
 run('kmtkPrintCategories(S.history.slice(0,2))');assert(pdf.includes('Men · 50m/40m/30m')&&pdf.includes('Women · 50m/40m/30m')&&pdf.includes('Accuracy & Point Breakdown'));
 assert.equal((pdf.match(/PWA: SCOREBOARD/g)||[]).length,1);
 run('kmtkPrintCategories([S.history[1]],false)');assert(pdf.includes('Women ·')&&!pdf.includes('Men ·')&&!pdf.includes('Accuracy & Point Breakdown'));
 run("S.history.slice(0,2).forEach(h=>h.location='Putatan, Sabah')");await run('kmtkShareCategories(S.history.slice(0,2))');
 const share=decodeURIComponent(shareURL);assert(share.includes('Men ·')&&share.includes('Women ·')&&share.includes('450/450')&&share.includes('360/450')&&share.endsWith('Loc: Putatan, Sabah'));
 // Edit a non-first archived category, ensuring only its own history record changes.
 run("S.session.idx=0;S.session.currentRound=1;S.session.currentEnd=1;editMode=true;editEnd=1;getEnd(activeArcher(),1,1)[0]='3';updateEditedEnd()");
 assert.equal(run('historyRanking(S.history[0])[0].metrics.total'),450);
 assert.equal(run('historyRanking(S.history[1]).find(x=>x.archer.name==="Siti").metrics.total'),359);
 console.log('PASS adult individual 2+2, picker, duplicate check, draft arrow, independent progress, resume Home, grouped history, selected PDF/WhatsApp, archived edit');

 await choose('youthIndividual',['B17 Lelaki','B15 Perempuan','B12 Perempuan']);
 await setRoster(0,['U17 A','U17 B']);await setRoster(1,['U15 A','U15 B']);await setRoster(2,['U12 A']);run('kmtkStartBatch()');
 for(const [i,d,n] of [[0,30,2],[1,25,2],[2,20,1]]){
   await switchCat(i);assert.equal(run('currentPracticeDistance()'),d);assert.equal(run('S.session.archers.length'),n);assert.equal(run('S.setup.arrows'),6);assert.equal(run('S.setup.rounds'),2);
   submit(5-i);
 }
 await switchCat(0);assert.equal(run('S.session.archers[0].scores[0][0][0]'),'5');
 run('summary()');assert(sandbox.rendered.includes('kmtk-category-summary-button'));assert(styles.some(c=>c.includes('.kmtk-category-summary-button{margin-top:12px!important}')));assert(sandbox.rendered.includes('U17 Boys · 30m')&&sandbox.rendered.includes('U15 Girls · 25m')&&sandbox.rendered.includes('U12 Girls · 20m'));
 // Reload through the persisted package with the selected category and every score.
 await switchCat(1);run('S.session=null;resumeUnfinished()');assert.equal(run('currentPracticeDistance()'),25);assert.equal(run('getUnfinished().kmtkBatch.sessions[2].archers[0].scores[0][0][0]'),'3');
 for(let i=0;i<3;i++){await switchCat(i);finishCategory(5-i);}
 await run('finishSession()');assert.deepEqual(json('S.history.slice(0,3).map(h=>h.setup.distance)'),[30,25,20]);
 assert.deepEqual(json('S.history.slice(0,3).map(h=>historyRanking(h)[0].metrics.total)'),[360,288,216]);
 run("historyFilters={archer:'U12 A',period:'ALL',distance:'30'}");assert.equal(run('filteredHistory().length'),0);
 run("historyFilters={archer:'U12 A',period:'ALL',distance:'20'}");assert.equal((run('historyListHTML()').match(/class="card history-item/g)||[]).length,1);
 console.log('PASS youth individual 2+2+1, exact distances, independent progress, all-category live summary and distance filtering');

 // Each age has two distinct new categories; selecting all six yields six
 // independent score engines, separate rankings/reports and the same age distances.
 const six=['B17 Lelaki','B17 Perempuan','B15 Lelaki','B15 Perempuan','B12 Lelaki','B12 Perempuan'];
 const youthScores=[5,4,3,2,1,'M'],youthDistances=[30,30,25,25,20,20];
 run("S.session=null;clearUnfinished();startPracticeSetup();S.setup.mode='team';localStorage.setItem('scoreboard_language_v11','bm');chooseKmtkPreset('youthIndividual')");
 const bmDialog=elements.get('kmtkCategoryDialog').innerHTML;for(const c of six)assert(bmDialog.includes('<b>'+c+'</b>'));assert(!bmDialog.includes('<b>U17'));
 run("closeModal('kmtkCategoryDialog');localStorage.removeItem('scoreboard_language_v11')");
 await choose('youthIndividual',six);
 for(let i=0;i<6;i++)await setRoster(i,['Youth '+i+' A','Youth '+i+' B']);
 run('kmtkStartBatch()');
 assert(sandbox.rendered.includes('kmtk-many-categories'));
 assert.equal((sandbox.rendered.match(/onclick="kmtkSwitchCategory\(/g)||[]).length,6);
 for(let i=0;i<6;i++){
   await switchCat(i);assert.equal(run('currentPracticeDistance()'),youthDistances[i]);
   assert.equal(run('S.session.kmtkGroup.category'),six[i]);
   assert.equal(run('S.setup.kmtkPreset.category'),six[i]);
   submit(youthScores[i]);
 }
 await switchCat(1);assert.equal(run('S.session.archers[0].scores[0][0][0]'),'4');
 await switchCat(0);assert.equal(run('S.session.archers[0].scores[0][0][0]'),'5');
 run("S.session=null;resumePausedSession()");assert.equal(run('getUnfinished().kmtkBatch.sessions.length'),6);
 for(let i=0;i<6;i++){await switchCat(i);finishCategory(youthScores[i]);}
 await run('finishSession()');
 assert.deepEqual(json('S.history.slice(0,6).map(h=>h.kmtkGroup.category)'),six);
 assert.deepEqual(json('S.history.slice(0,6).map(h=>historyRanking(h)[0].metrics.total)'),[360,288,216,144,72,0]);
 assert.deepEqual(json('S.history.slice(0,6).map(h=>h.setup.distance)'),youthDistances);
 run('kmtkPrintCategories(S.history.slice(0,6))');
 for(const d of ['U17 Boys · 30m','U17 Girls · 30m','U15 Boys · 25m','U15 Girls · 25m','U12 Boys · 20m','U12 Girls · 20m'])assert(pdf.includes(d));
 await run('kmtkShareCategories(S.history.slice(0,6))');
 assert(decodeURIComponent(shareURL).includes('U17 Boys · 30m')&&decodeURIComponent(shareURL).includes('U17 Girls · 30m'));
 run("localStorage.setItem('scoreboard_language_v11','bm');summary()");
 for(const d of six)assert(sandbox.rendered.includes(d));
 run("localStorage.removeItem('scoreboard_language_v11')");
 console.log('PASS youth all six age+gender categories, bilingual labels, same-age separate scores, resume, rank and export');

 // Preserve R236 age-only data without guessing gender or changing the scores.
 await choose('youthIndividual',['B15 Perempuan']);await setRoster(0,['Existing Archer']);run('kmtkStartBatch()');submit(5);
 run("let legacyPackage=getUnfinished();legacyPackage.session.kmtkGroup.category='B15';legacyPackage.session.setup.kmtkPreset.category='B15';legacyPackage.kmtkBatch.sessions[0]=legacyPackage.session;put('as_unfinished_session',legacyPackage);S.session=null;resumeUnfinished()");
 assert.equal(run('S.session.kmtkGroup.category'),'B15');assert.equal(run('S.session.archers[0].scores[0][0][0]'),'5');assert.equal(run('currentPracticeDistance()'),25);
 run('summary()');assert(sandbox.rendered.includes('U15 · 25m')&&!sandbox.rendered.includes('undefinedm'));
 console.log('PASS old age-only unfinished records remain readable');

 await choose('youthIndividual',['B12 Perempuan']);await setRoster(0,['Standard Archer']);run('kmtkStandardSetup()');
 assert.equal(run('S.setup.distance'),20);assert.equal(run('S.setup.kmtkPreset.category'),'B12 Perempuan');
 console.log('PASS single-category standard-setup conversion');

 for(const kind of ['adultTeam','youthTeam']){
   const cats=kind==='adultTeam'?['Lelaki','Wanita']:six;await choose(kind,cats);
   for(let i=0;i<cats.length;i++)await setRoster(i,Array.from({length:i===0?6:3},(_,j)=>kind+' '+i+' Archer '+j),i===0?['Alpha','Bravo']:['Alpha']);
   assert(sandbox.rendered.includes('Number of Teams')&&sandbox.rendered.includes('Archer 3'));
   assert.equal((sandbox.rendered.match(/<h3 class="kmtk-section-highlight">Team 1<\/h3>/g)||[]).length,cats.length);
   assert(sandbox.rendered.includes('<h3 class="kmtk-section-highlight">Team 2</h3>'));
   run('kmtkStartBatch()');
   for(let i=0;i<cats.length;i++){
     await switchCat(i);
     assert.equal(run('S.session.archers.length'),i===0?6:3);
     assert.equal(run('S.setup.fixedArcher.teamCount'),i===0?2:1);
     assert.deepEqual(json('S.setup.fixedArcher.distances'),kind==='adultTeam'?[30,40,50]:Array(3).fill(youthDistances[i]));
     assert.equal(run('S.timer.shoot'),kind==='adultTeam'?120:180);
     if(kind==='youthTeam'&&i===0){
       const key=run('kmtkSharedTimerKey(S.session)');assert(key);run('timerPage()');timerRoot.querySelector('[data-r106-start]').onclick({preventDefault(){},stopPropagation(){}});assert(tick);
       timerRoot.querySelector('[data-r106-back]').onclick({preventDefault(){},stopPropagation(){}});await switchCat(1);assert(!tick);assert.notEqual(run('kmtkSharedTimerKey(S.session)'),key);await switchCat(0);
     }
     finishCategory(kind==='adultTeam'?5-i:youthScores[i]);
   }
   await run('finishSession()');
   const records=run('S.history.slice(0,'+cats.length+')');
   const expected=kind==='adultTeam'?[450,360]:[225,180,135,90,45,0];
   assert.deepEqual(json('S.history.slice(0,'+cats.length+').map(h=>fixedTeamResults(h)[0].total)'),expected);
   run('kmtkPrintCategories(S.history.slice(0,'+cats.length+'))');
   assert(pdf.includes('Accuracy &amp; Point Breakdown')&&pdf.includes('Alpha')&&pdf.includes('Bravo')&&!pdf.includes('undefined'));
   await run('kmtkShareCategories(S.history.slice(0,'+cats.length+'))');
   assert(decodeURIComponent(shareURL).includes('Team score: '+expected[0]+'/'+expected[0]+' pts'));
   console.log('PASS '+kind+' separate team rosters, category distances, timer, rankings, reports and totals');
 }

 // Mixed means one combined ranking, not an alias for separately selected Men/Women.
 await choose('adultIndividual',['Lelaki','Wanita','Campuran']);
 await setRoster(0,['Ahmad']);await setRoster(1,['Siti']);await setRoster(2,['Ali','Aina']);
 run('kmtkStartBatch()');
 assert(sandbox.rendered.includes('kmtk-batch-nav four')&&sandbox.rendered.includes('kmtkManageArchers()'));
 run("enterScore('5');kmtkScoringArcherPicker()");
 const popup=()=>elements.get('kmtkScoringArcherDialog').innerHTML;
 assert(popup().includes('Men · 50m/40m/30m')&&popup().includes('Women · 50m/40m/30m')&&popup().includes('Mixed · 50m/40m/30m'));
 run('kmtkScoringArcherCategory(2)');
 assert(popup().includes('<h3>ADD ARCHER</h3>')&&!popup().includes('value="Ali"')&&!popup().includes('value="Aina"')&&!popup().includes('SELECT ARCHER</h3>'));
 assert(popup().includes('kmtkExistingArcher')&&popup().includes('kmtkNewArchers'));
 run("closeModal('kmtkScoringArcherDialog')");await switchCat(2);run('selectArcher(1)');assert.equal(run('activeArcher().name'),'Aina');
 submit(4);await switchCat(0);assert.equal(run('getEnd(activeArcher(),1,1)[0]'),'5');
 run('kmtkScoringArcherPicker();kmtkScoringArcherCategory(1)');
 assert(popup().includes('Women')&&popup().includes('New archers start from Round 1, End 1.'));
 elements.set('kmtkExistingArcher',{value:''});elements.set('kmtkNewArchers',{value:'Siti, Late Archer, late archer'});
 run('editMode=true;editDirty=true');await run('kmtkAddScoringArchers(1)');assert.equal(run('S.session.kmtkGroup.category'),'Lelaki');assert(elements.has('kmtkScoringArcherDialog'));run('editMode=false;editDirty=false');
 await run('kmtkAddScoringArchers(1)');
 assert.equal(run('S.session.kmtkGroup.category'),'Wanita');assert.equal(run('activeArcher().name'),'Late Archer');assert.equal(run('S.session.archers.length'),2);
 assert.equal(run('S.setup.mode'),'team');assert.equal(run('currentRoundNo()'),1);assert.equal(run('currentEndNo()'),1);
 assert.equal(run('getUnfinished().kmtkBatch.sessions[0].archers[0].scores[0][0][0]'),'5');
 assert.equal(run('getUnfinished().kmtkBatch.sessions[2].archers[1].scores[0][0][0]'),'4');
 assert.equal(run('getUnfinished().kmtkBatch.sessions[1].archers.length'),2);
 run("localStorage.setItem('scoreboard_language_v11','bm');kmtkScoringArcherPicker()");
 assert(popup().includes('PILIH KATEGORI')&&popup().includes('Campuran')&&popup().includes('Wanita')&&popup().includes('TUTUP'));
 run("localStorage.removeItem('scoreboard_language_v11');closeModal('kmtkScoringArcherDialog');S.session=null;resumeUnfinished()");
 assert.equal(run('activeArcher().name'),'Late Archer');
 for(let i=0;i<3;i++){await switchCat(i);finishCategory(5-i);}
 await run('finishSession()');
 assert.deepEqual(json('S.history.slice(0,3).map(h=>h.kmtkGroup.category)'),['Lelaki','Wanita','Campuran']);
 assert.equal(run('historyRanking(S.history[2]).length'),2);
 run('kmtkPrintCategories(S.history.slice(0,3))');assert(pdf.includes('Mixed · 50m/40m/30m'));
 await run('kmtkShareCategories(S.history.slice(0,3))');assert(decodeURIComponent(shareURL).includes('Mixed · 50m/40m/30m'));
 console.log('PASS Mixed adult individual combined ranking, footer category/archer navigation, late entry, draft preservation, resume, bilingual labels and exports');

 // Same-age mixed youth offerings retain the existing distance and score formats.
 for(const kind of ['youthIndividual','adultTeam','youthTeam']){
   const cats=kind==='adultTeam'?['Campuran']:['B17 Campuran','B15 Campuran','B12 Campuran'];
   await choose(kind,cats);
   for(let i=0;i<cats.length;i++)await setRoster(i,kind.endsWith('Team')?['Mixed A','Mixed B','Mixed C']:['Mixed A','Mixed B'],kind.endsWith('Team')?['Mixed Team']:[]);
   run('kmtkStartBatch()');
   for(let i=0;i<cats.length;i++){
     await switchCat(i);assert.equal(run('S.session.kmtkGroup.category'),cats[i]);
     assert.equal(run('currentPracticeDistance()'),kind==='adultTeam'?30:[30,25,20][i]);
     run('kmtkScoringArcherPicker()');
     if(kind.endsWith('Team')){
       assert(!elements.has('kmtkScoringArcherDialog'));assert(sandbox.rendered.includes('kmtk-batch-nav three'));
       run('fixedSelectArcher(1)');assert.equal(run('activeArcher().name'),'Mixed B');run('fixedSelectArcher(0)');
     }else{
       assert(!popup().includes('Men ·')&&!popup().includes('Boys ·')&&!popup().includes('Girls ·'));
       run('kmtkScoringArcherCategory('+i+')');
       assert(popup().includes('<h3>ADD ARCHER</h3>')&&!popup().includes('value="Mixed A"')&&!popup().includes('value="Mixed B"'));
       run("closeModal('kmtkScoringArcherDialog');selectArcher(1)");assert.equal(run('activeArcher().name'),'Mixed B');
     }
     finishCategory(5);
   }
   await run('finishSession()');
   assert.deepEqual(json('S.history.slice(0,'+cats.length+').map(h=>h.kmtkGroup.category)'),cats);
 }
 console.log('PASS mixed youth individual and adult/youth trio, correct distances, category-only picker and preserved trio roster');

 // One selected individual category bypasses the category screen.
 await choose('adultIndividual',['Campuran']);await setRoster(0,['Solo Archer']);run('kmtkStartBatch();kmtkScoringArcherPicker()');
 assert(popup().includes('<h3>ADD ARCHER</h3>')&&!popup().includes('SELECT CATEGORY')&&!popup().includes('value="Solo Archer"'));
 run("closeModal('kmtkScoringArcherDialog')");
 console.log('PASS single selected category opens Add Archer directly');

 // Actual R106 timer, with simulated elapsed seconds and audio callbacks.
 run("S.timer.prep=2;S.timer.shoot=6;S.timer.warn=3;window.signals=[];whistle=(n)=>signals.push('whistle:'+n);playTimerWarning=()=>signals.push('warning');prepareTimerWhistleAudio=()=>{};timerPage()");
 const clickTimer=id=>timerRoot.querySelector('[data-r106-'+id+']').onclick({preventDefault(){},stopPropagation(){}});
 clickTimer('start');assert.deepEqual(json('signals'),['whistle:2']);
 tick();tick();assert.deepEqual(json('signals'),['whistle:2','whistle:1']);
 tick();tick();assert.equal(timerRoot.querySelector('[data-clock]').textContent,'00:04');
 tick();assert.equal(timerRoot.querySelector('[data-stage]').textContent,'WARNING');assert.deepEqual(json('signals'),['whistle:2','whistle:1','warning']);
 clickTimer('pause');tick();assert.equal(timerRoot.querySelector('[data-clock]').textContent,'00:03');clickTimer('pause');
 tick();tick();tick();assert.deepEqual(json('signals'),['whistle:2','whistle:1','warning','whistle:2']);assert.equal(tick,null);
 clickTimer('reset');clickTimer('start');for(let i=0;i<8;i++)tick?.();assert.equal(run("signals.filter(x=>x==='warning').length"),2);
 // Warning at or above the shooting duration is capped to leave a distinct start signal.
 clickTimer('reset');run('S.timer.warn=60;signals=[]');clickTimer('start');tick();tick();tick();assert.equal(run("signals.filter(x=>x==='warning').length"),1);clickTimer('reset');
 assert(fs.readFileSync('service-worker.js','utf8').includes('assets/timer-warning-double-beep.mp3?v=1'));
 assert(fs.statSync('assets/timer-warning-double-beep.mp3').size>1000);
 console.log('PASS warning once at threshold, pause/resume, reset, start/stop whistles, short warning and cached audio asset');

 // New roster controls: normal session, no fabricated locks or scores, and
 // saved ranking excludes withdrawn participants even when their score is high.
 run("S.session=null;clearUnfinished();startPracticeSetup();S.setup={...JSON.parse(JSON.stringify(DEFAULT_SETUP)),mode:'team',rounds:2,ends:2,arrows:3,matrix:'5-1'};S.active=['Retired A','Continuing B','Mistake C'];S.active.forEach(registerArcher);startSession()");
 assert.equal(run('S.session.archers.length'),3);
 run('manageSessionArchers()');const manager=()=>elements.get('sessionRosterDialog').innerHTML;
 assert(manager().includes('RETIRE ARCHER')&&manager().includes('DELETE ARCHER')&&manager().includes('ADD ARCHER'));
 submit(5);assert.equal(run('activeArcher().name'),'Continuing B');
 run("sessionRosterActionList('delete')");assert(!manager().includes('>Retired A</button>')&&manager().includes('>Mistake C</button>'));
 await run("applySessionRosterAction('delete',0)");assert.equal(run('S.session.archers.length'),3);
 await run("applySessionRosterAction('delete',2)");assert.equal(run('S.session.archers.length'),2);
 assert(run("S.archers.includes('Mistake C')")); // removal is session-only
 await run("applySessionRosterAction('retire',0)");
 assert(run('S.session.archers[0].retired'));assert.equal(run('S.session.archers[0].locked.flat().filter(Boolean).length'),1);
 assert.equal(run('S.session.archers[0].scores[0][0][0]'),'5');assert.equal(run('activeArcher().name'),'Continuing B');
 assert.deepEqual(json('currentRanking().map(x=>x.archer.name)'),['Continuing B','Retired A']);
 run('summary()');assert(sandbox.rendered.includes('RET')&&sandbox.rendered.includes('Retired A'));
 // Restore after a reload; resume scoring from the real first unsubmitted end.
 run('S.session=null;resumeUnfinished()');assert(run('S.session.archers[0].retired'));
 await run("applySessionRosterAction('reinstate',0)");assert(!run('S.session.archers[0].retired'));
 assert.equal(run('S.session.archers[0].scores[0][0][0]'),'5');
 await run("applySessionRosterAction('retire',0)");
 finishCategory(4);assert(run('allSessionComplete()'));assert(run('getUnfinished()'));
 await run('finishSession()');
 assert.equal(run('S.history[0].archers[0].retired'),true);assert.equal(run('historyRanking(S.history[0])[1].archer.name'),'Retired A');
 run("r76Print(S.history[0],new Set(['summary','arrowdetails','breakdown']))");assert(pdf.includes('<td>RET</td>')&&pdf.includes('Retired A · RET'));
 assert(sandbox.rendered.includes('RET'));
 console.log('PASS standard retire/delete/reinstate with existing marks, skip rotation, resume, final ranking and PDF');

 // All participants can retire without losing an unsaved session. Reinstate
 // from the unfinished record, even when allSessionComplete was true.
 await choose('adultIndividual',['Campuran']);await setRoster(0,['Solo Retire']);run('kmtkStartBatch()');
 await run("applySessionRosterAction('retire',0)");assert(run('allSessionComplete()'));assert(run('getUnfinished()'));
 run('S.session=null;resumePausedSession()');assert(run('S.session.archers[0].retired'));
 await run("applySessionRosterAction('reinstate',0)");assert(!run('allSessionComplete()'));
 assert.equal(run('activeArcher().name'),'Solo Retire');
 console.log('PASS last participant retire, resume and reinstate');

 // Management follows the selected category and preserves other categories.
 await choose('adultIndividual',['Lelaki','Wanita']);await setRoster(0,['Retire Men','Men Remain']);await setRoster(1,['Women Remain']);run('kmtkStartBatch()');
 run('kmtkManageArchers()');assert(elements.get('kmtkScoringArcherDialog').innerHTML.includes('Women'));
 await run('kmtkManageCategory(0)');assert(manager().includes('RETIRE ARCHER'));
 submit(5);await run("applySessionRosterAction('retire',0)");
 finishCategory(4);await switchCat(1);finishCategory(3);
 await run('finishSession()');assert.equal(run('S.history[0].archers[0].retired'),true);
 assert.equal(run('S.history[1].archers[0].retired'),undefined);
 run("kmtkPrintCategories(S.history.slice(0,2))");assert(pdf.includes('<td>RET</td>'));
 await run("kmtkShareCategories(S.history.slice(0,2))");assert(decodeURIComponent(shareURL).includes('RET. *Retire Men*'));
 console.log('PASS KMTK multi-category withdraw and remaining category completion, PDF/WhatsApp');

 // A trio is atomic: retire/reinstate/delete the entire team. Delete an
 // unstarted team of three only, keep team assignments and score history.
 await choose('adultTeam',['Lelaki']);await setRoster(0,['A1','A2','A3','B1','B2','B3','C1','C2','C3'],['Alpha','Bravo','Charlie']);run('kmtkStartBatch()');
 submit(5);await run("applySessionRosterAction('delete',0)");assert.equal(run('S.session.archers.length'),9);
 await run("applySessionRosterAction('delete',2)");assert.equal(run('S.session.archers.length'),6);assert.equal(run('S.setup.fixedArcher.teamCount'),2);
 await run("applySessionRosterAction('retire',0)");assert(run('S.session.archers.slice(0,3).every(a=>a.retired)'));assert.equal(run('activeArcher().name'),'B1');
 assert.deepEqual(json('fixedTeamResults(S.session).map(x=>x.rank)'),['RET',1]);
 await run("applySessionRosterAction('reinstate',0)");assert(run('S.session.archers.slice(0,3).every(a=>!a.retired)'));
 assert.equal(run('S.session.archers[0].locked[0][0]'),true);
 await run("applySessionRosterAction('retire',0)");finishCategory(4);await run('finishSession()');
 assert.deepEqual(json('fixedTeamResults(S.history[0]).map(x=>x.rank)'),['RET',1]);
 assert.equal(run('fixedTeamResults(S.history[0])[0].total'),30);
 run("kmtkPrintCategories([S.history[0]])");assert(pdf.includes('Alpha · RET'));
 await run("kmtkShareCategories([S.history[0]])");assert(decodeURIComponent(shareURL).includes('RET. *Alpha*'));
 console.log('PASS whole trio retire/reinstate/delete, skip sequence, correct rank, total and reports');
 // Load the actual 2D/3D rotation + ordinary WhatsApp renderers, which
 // are normally loaded earlier in index.html.
 load('r76-update.js');load('r78-update.js');load('r83-update.js');
 run("S.session=null;clearUnfinished();startPracticeSetup();S.setup={...JSON.parse(JSON.stringify(DEFAULT_SETUP)),mode:'team',practiceType:'3d',checkPoints:3,ends:3,rounds:1,arrows:3,matrix:'5-1',group:false,lane:false};S.active=['Game A','Game B','Game C'];S.active.forEach(registerArcher)");
 await run('startSession()');assert.equal(run('S.session.archers.length'),3);
 submit(5);assert.equal(run('activeArcher().name'),'Game B');
 await run("applySessionRosterAction('retire',1)");
 assert.equal(run('activeArcher().name'),'Game C');submit(3);assert.equal(run('activeArcher().name'),'Game A');assert.equal(run('currentEndNo()'),2);
 finishCategory(4);await run('finishSession()');
 assert.equal(run('S.history[0].archers[1].retired'),true);
 run("r76Share(S.history[0],new Set(['highest','score','average']))");assert(decodeURIComponent(shareURL).includes('RET. *Game B*'));
 console.log('PASS actual 3D CP rotation and ordinary WhatsApp RET label');
 console.log('PASS all four multi-category KMTK formats');
})().catch(err=>{console.error(err);process.exitCode=1});
