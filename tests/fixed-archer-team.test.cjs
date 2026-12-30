const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
process.chdir(path.resolve(__dirname,'..'));
const memory=new Map(),elements=new Map();
const doc={getElementById:id=>elements.get(id)||null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},createElement:()=>({}),head:{appendChild(){}},body:{appendChild(){}}};
const sandbox={console,document:doc,localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},window:null,navigator:{},location:{},history:{},alert:msg=>{sandbox.lastAlert=msg},confirm:()=>true,requestAnimationFrame:()=>{},setTimeout,clearTimeout,queueMicrotask,scrollY:0,addEventListener(){}};sandbox.window=sandbox;
vm.createContext(sandbox);
let app=fs.readFileSync('app.js','utf8').replace('initialiseApp();\n/* R157','/* R157');
vm.runInContext(app,sandbox);
const run=code=>vm.runInContext(code,sandbox);
run("setup=()=>{}; captureLocation=()=>{}; page=(html,view)=>{window.rendered=html;currentView=view}; S.gps=false;");
vm.runInContext(fs.readFileSync('report-print-layout.js','utf8'),sandbox);
vm.runInContext(fs.readFileSync('fixed-archer-team.js','utf8'),sandbox);
(async()=>{
 run("S.setup={...DEFAULT_SETUP,mode:'team'}; S.active=['A','B','C']; fixedTeamApply(true)");
 assert.equal(run("S.setup.rounds"),5);assert.equal(run("S.setup.matrix"),'5-1');
 assert.equal(run("S.setup.target"),80);assert.equal(run("S.setup.ends"),1);
 assert(run("formatFieldsHTML().includes('fixedDistance2')"));
 run("S.setup.fixedArcher.teamName='Assafra A';");
 await run("startSession()");
 assert.equal(run("S.session.archers.length"),3);assert.equal(run("S.timer.shoot"),120);
 assert.equal(run("currentPracticeDistance()"),30);
 assert(sandbox.rendered.includes('<div class="score-end-head">R</div>'));
 assert.equal((sandbox.rendered.match(/data-round="\d+"/g)||[]).length,5);
 assert(sandbox.rendered.includes('SUBMIT ROUND 1 (A)')&&!sandbox.rendered.includes('END 1/1'));
 assert(sandbox.rendered.includes('0 / 150'));
 assert(sandbox.rendered.includes('Live Summary'));
 run("summary()");assert(sandbox.rendered.includes('LIVE SUMMARY')&&sandbox.rendered.includes('0/5 rounds submitted')&&sandbox.rendered.includes('detail-table fixed-team-rounds'));
 assert(sandbox.rendered.includes('<th>Rounds</th>')&&sandbox.rendered.includes('<tfoot>')&&!sandbox.rendered.includes('ACCURACY & POINT BREAKDOWN'));
 run("scoring()");
 // An attempt to submit 40m before 30m is rejected.
 run("selectArcher(1);getEnd(activeArcher(),1,1).fill('5');submitCurrentEnd()");
 assert(!run("endLocked(activeArcher(),1,1)"));
 run("selectArcher(0)");
 for(let r=1;r<=5;r++){
   for(let i=0;i<3;i++){
     assert.equal(run("S.session.idx"),i);
     assert.equal(run("currentRoundNo()"),r);
     assert.equal(run("currentPracticeDistance()"),30+10*i);
     run("getEnd(activeArcher(),currentRoundNo(),currentEndNo()).fill('5');submitCurrentEnd()");
     assert(run("endLocked(S.session.archers["+i+"],"+r+",1)"));
     if(i<2){run("summary()");assert(sandbox.rendered.includes((r-1)+"/5 rounds submitted"));run("scoring()");}
   }
   run("summary()");assert(sandbox.rendered.includes(r+"/5 rounds submitted"));run("scoring()");
   if(r<5)assert.equal(run("currentRoundNo()"),r+1);
 }
 assert.equal(run("fixedTeamTotal(S.session)"),450);assert(run("allSessionComplete()"));
 assert(run("getUnfinished().session.setup.fixedArcher.teamName==='Assafra A'"));
 run("summary()");assert(sandbox.rendered.includes("450 / 450"));assert(sandbox.rendered.includes("50m"));
 run("finishSession()");assert(run("S.history.length===1&&getUnfinished()===null"));
 assert(sandbox.rendered.includes("450 / 450"));
 assert.equal(run("currentView"),"detail");
 assert(sandbox.rendered.includes("DETAILED RESULT")&&sandbox.rendered.includes("Archery Team Practice Results")&&sandbox.rendered.includes("RANKING SUMMARY")&&sandbox.rendered.includes("Maximum Score (Team)")&&sandbox.rendered.includes("5/5 rounds submitted"));
 assert(sandbox.rendered.includes("result-ranking-table fixed-team-ranking")&&sandbox.rendered.includes("detail-table fixed-team-arrows")&&!sandbox.rendered.includes("<th>R / E</th>"));
 run("historyFilters={archer:'ALL',distance:'50',period:'ALL',matrix:'ALL'}");
 assert(run("historyDistances().includes(50)"));
 // Enter a Round directly, independently of the previous Round of other archers.
 run("S.session=null;clearUnfinished();S.setup={...DEFAULT_SETUP,mode:'team'};S.active=['A','B','C'];fixedTeamApply(true);S.setup.fixedArcher.teamName='Direct Entry'");
 await run("startSession()");
 run("fixedChooseRound(3,2);enterScore('4')");
 assert.equal(run("currentRoundNo()"),3);
 assert.equal(run("S.session.archers[0].scores[2][0][2]"),'4');
 assert.equal((sandbox.rendered.match(/class="score-cell [^"]* selected"/g)||[]).length,1);
 assert(sandbox.rendered.includes('SUBMIT ROUND 3 (A)'));
 run("fixedChooseRound(3,0);enterScore('5');enterScore('5');fixedChooseRound(3,3);enterScore('5');enterScore('5');enterScore('5')");
 assert.equal(run("endTotal(activeArcher(),3,1)"),29);
 run("submitCurrentEnd()");assert(run("S.session.archers[0].locked[2][0]&&!S.session.archers[0].locked[0][0]"));
 assert.equal(run("S.session.idx"),1);assert.equal(run("currentRoundNo()"),3);
 run("fixedSelectArcher(0);fixedChooseRound(1);for(let i=0;i<6;i++)enterScore('4');submitCurrentEnd();fixedSelectArcher(0)");
 assert(sandbox.rendered.includes('<div class="running-total">24</div>'));
 assert(sandbox.rendered.includes('<div class="running-total">53</div>'));
 assert(sandbox.rendered.includes('53 / 150'));
 // Editing a submitted Round must not change stored scores before Update.
 run("beginEditEnd();fixedChooseRound(3,0);enterScore('1')");
 assert.equal(run("S.session.archers[0].scores[2][0][0]"),'5');
 assert.equal(run("getEnd(activeArcher(),3,1)[0]"),'1');
 assert.equal(run("getUnfinished().session.archers[0].scores[2][0][0]"),'5');
 assert(sandbox.rendered.includes('UPDATE ROUND 3'));
 run("fixedChooseRound(1,0);enterScore('3');updateEditedEnd()");
 assert.equal(run("S.session.archers[0].scores[2][0][0]"),'5');
 assert.equal(run("S.session.archers[0].scores[0][0][0]"),'3');
 assert(sandbox.rendered.includes('52 / 150'));
 run("S.session=null;resumeUnfinished()");
 assert.equal(run("S.session.archers[0].scores[0][0][0]"),'3');
 assert(sandbox.rendered.includes('52 / 150'));
 // An old Round-Ready session is usable without a separate Next Round button.
 run("S.session.roundReady=true;scoring()");
 assert(!run("S.session.roundReady"));
 assert(!sandbox.rendered.includes('onclick="startNextRound()"'));
 console.log("PASS direct Round selection, 5 rows, cumulative totals, safe editing, recovery, automatic rotation");
 // Non-team practice still delegates to original functions.
 run("S.session=null;S.setup={...DEFAULT_SETUP,mode:'team'};S.active=['A','B','C'];fixedTeamApply(true);setDistanceMode('single')");
 assert(!run("S.setup.fixedArcher"));
 console.log("PASS: preset, 5-1, 120s, fixed distances, sequence validation, 15 End submissions, 450 total, history, unfinished recovery, mode exit");
})().catch(e=>{console.error(e);process.exitCode=1});
