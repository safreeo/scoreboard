/* Fixed-distance team practice. Isolated from normal single/multiple-distance sessions. */
(function(){
  'use strict';
  const bm=()=> (window.getScoreboardLanguage?.()||localStorage.getItem('scoreboard_language_v11'))==='bm';
  const t=(en,ms)=>bm()?ms:en;
  const fixed=s=>s?.fixedArcher?.version===1;
  const live=()=>fixed(S.session?.setup)&&fixed(S.setup);
  const int=(v,min,max)=>Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
  const distances=s=>s.fixedArcher.distances;
  const dist=(s,a,i)=>Number(a?.fixedDistance||distances(s)[i]);
  const max=s=>Number(s.rounds)*Number(s.ends)*Number(s.arrows)*maxPointForMatrix(s.matrix)*3;
  const newConfig=()=>({version:1,teamName:'',distances:[30,40,50],time:120});
  const slotNames=(f)=>Array.from({length:3},(_,i)=>String((Array.isArray(f.names)?f.names:S.active)[i]||'').trim());
  const archerLabel=(i,d)=>t('Archer ','Pemanah ')+(i+1)+' ('+d+'m)';
  const canonicalName=n=>S.archers.find(a=>a.toLowerCase()===n.toLowerCase())||n;
  function setSlots(names){
    S.setup.fixedArcher.names=names;
    S.active=names.filter(Boolean);
  }
  function updateNameIndicators(){
    const f=S.setup.fixedArcher,names=slotNames(f);
    document.querySelectorAll('.fixed-team-slot-label').forEach((el,i)=>{el.textContent=archerLabel(i,f.distances[i]);});
    document.querySelectorAll('.fixed-team-distance-label').forEach((el,i)=>{el.textContent=names[i]||t('Archer ','Pemanah ')+(i+1);});
    document.querySelectorAll('#archerArea .chip').forEach(el=>{el.classList.toggle('active',S.active.includes(el.textContent.trim()));});
    const count=document.querySelector('#archerArea .teamrow b span');
    if(count)count.textContent=S.active.length+' '+t('ACTIVE','AKTIF');
  }
  const alertUser=m=>typeof scoreboardAlert==='function'?scoreboardAlert(m,'Scoreboard'):alert(m);
  const lockedCount=(a,s)=>Array.from({length:s.rounds},(_,r)=>Array.from({length:s.ends},(_,e)=>!!a.locked?.[r]?.[e]).filter(Boolean).length).reduce((x,y)=>x+y,0);
  function roundScore(a,s,r,submittedOnly){
    return Array.from({length:s.ends},(_,e)=>submittedOnly&&!a.locked?.[r]?.[e]?0:(a.scores?.[r]?.[e]||[]).reduce((sum,v)=>sum+scoreValue(v),0)).reduce((x,y)=>x+y,0);
  }
  function teamTotal(h,submittedOnly=true){const s=h.setup;return h.archers.reduce((sum,a)=>sum+Array.from({length:s.rounds},(_,r)=>roundScore(a,s,r,submittedOnly)).reduce((x,y)=>x+y,0),0);}
  window.fixedTeamTotal=teamTotal;
  window.fixedTeamDistanceText=s=>[...new Set(distances(s))].map(d=>d+'m').join('/');
  window.fixedTeamPresetText=s=>window.fixedTeamDistanceText(s)+' • '+s.target+'CM • '+s.arrows+'A × '+s.ends+'E × '+s.rounds+'R • '+s.matrix;
  window.fixedTeamApply=function(preset=false){
    if(S.setup.mode!=='team'||S.setup.practiceType!=='target'||(!preset&&fixed(S.setup)))return;
    syncSetup();
    S.setup.distanceMode='single';
    S.setup.fixedArcher=newConfig();
    if(preset){Object.assign(S.setup,{target:80,rounds:5,ends:1,arrows:6,matrix:'5-1',timer:true,distance:30});}
    editingPreset=null;preserveNextScrollY=window.scrollY;setup();
  };
  const baseFormat=formatFieldsHTML;
  formatFieldsHTML=function(){
    if(S.setup.mode!=='team'||S.setup.practiceType!=='target')return baseFormat();
    const option='<button type="button" class="distance-mode-btn '+(fixed(S.setup)?'active':'')+'" onclick="fixedTeamApply(false)">'+t('INDIVIDUAL DISTANCE PER ARCHER','JARAK INDIVIDU SETIAP PEMANAH')+'</button>';
    if(!fixed(S.setup))return baseFormat()+'<div class="distance-mode-row fixed-team-mode">'+option+'</div>';
    const f=S.setup.fixedArcher,names=slotNames(f);
    return '<div class="distance-mode-row"><button class="distance-mode-btn" onclick="setDistanceMode(\'single\')">'+t('SINGLE DISTANCE','SATU JARAK')+'</button><button class="distance-mode-btn" onclick="setDistanceMode(\'multiple\')">'+t('MULTIPLE DISTANCES','PELBAGAI JARAK')+'</button></div><div class="distance-mode-row fixed-team-mode">'+option+'</div>'+
      '<div class="setup-field fixed-team-name"><label for="fixedTeamName">'+t('Team Name','Nama Pasukan')+'</label><input type="text" id="fixedTeamName" maxlength="80" value="'+esc(f.teamName)+'" placeholder="'+t('Enter team name','Masukkan nama pasukan')+'"></div>'+
      '<div class="fixed-team-names">'+names.map((n,i)=>'<div class="setup-field"><label class="fixed-team-slot-label" for="fixedArcherName'+i+'">'+esc(archerLabel(i,f.distances[i]))+'</label><input type="text" id="fixedArcherName'+i+'" list="fixedTeamArcherList" maxlength="80" value="'+esc(n)+'" placeholder="'+t('Enter archer name','Masukkan nama pemanah')+'"></div>').join('')+'</div>'+
      '<datalist id="fixedTeamArcherList">'+S.archers.map(n=>'<option value="'+esc(n)+'">').join('')+'</datalist>'+
      '<div class="fixed-team-hint">'+t('Enter three different names, or select existing archers above. Each keeps their own distance for every round.','Masukkan tiga nama berlainan atau pilih pemanah sedia ada di atas. Setiap pemanah kekal pada jarak sendiri untuk semua pusingan.')+'</div>'+
      '<div class="fixed-team-distances">'+f.distances.map((d,i)=>'<div class="setup-field"><label class="fixed-team-distance-label" for="fixedDistance'+i+'">'+esc(names[i]||t('Archer ','Pemanah ')+(i+1))+'</label><div class="input-unit"><input id="fixedDistance'+i+'" type="number" min="1" max="200" value="'+esc(d)+'"></div></div>').join('')+'</div>'+
      '<div class="setup-format-grid">'+numField(t('Target Face (cm)','Muka Sasaran (cm)'),'target',S.setup.target)+numField(t('Rounds','Pusingan'),'rounds',S.setup.rounds)+numField(t('Ends / Round','End / Pusingan'),'ends',S.setup.ends)+numField(t('Arrows / End','Anak Panah / End'),'arrows',S.setup.arrows)+numField((f.sharedTimer?t('Shared Team Time / End (sec)','Masa Bersama Pasukan / End (s)'):t('Time / End (sec)','Masa / End (s)')),'fixedTeamTime',f.time)+'</div>'+
      '<div class="multi-preview fixed-team-preview" id="fixedTeamPreview"></div>';
  };
  const baseSetup=setup;
  setup=function(){
    if(fixed(S.setup)&&S.setup.mode==='team')setSlots(slotNames(S.setup.fixedArcher));
    baseSetup();
    if(S.setup.mode==='team'&&S.setup.practiceType==='target')updatePreview();
  };
  function updatePreview(){
    const el=document.getElementById('fixedTeamPreview');
    if(!el||!fixed(S.setup))return;
    const s=S.setup,f=s.fixedArcher,seq=f.distances.map(d=>esc(d)+'m').join(' → ');
    el.innerHTML='<b>'+t('FORMAT PREVIEW','PRATONTON FORMAT')+'</b><div>'+seq+' × '+esc(s.rounds)+'R</div><small>'+esc(s.arrows)+'A × '+esc(s.ends)+'E × '+esc(s.rounds)+'R • '+(3*s.arrows*s.ends*s.rounds)+' '+t('team arrows','anak panah pasukan')+' • '+t('Max team score','Mata maksimum pasukan')+': '+max(s)+'</small>';
  }
  const baseSync=syncSetup;
  syncSetup=function(){
    const out=baseSync.apply(this,arguments);
    if(fixed(S.setup)&&document.getElementById('fixedTeamName')){
      const f=S.setup.fixedArcher;
      f.teamName=document.getElementById('fixedTeamName').value.trim();
      const names=slotNames(f).map((n,i)=>document.getElementById('fixedArcherName'+i)?.value.trim()??n);
      setSlots(names);
      f.distances=f.distances.map((d,i)=>Number(document.getElementById('fixedDistance'+i)?.value??d));
      f.time=Number(document.getElementById('fixedTeamTime')?.value??f.time);
      S.setup.distance=f.distances[0];
      updateNameIndicators();
      updatePreview();
    }
    return out;
  };
  document.addEventListener('input',e=>{
    if(fixed(S.setup)&&e.target.id?.startsWith('fixedArcherName'))syncSetup();
  });
  document.addEventListener('change',e=>{
    if(fixed(S.setup)&&document.getElementById('fixedTeamPreview')&&e.target.closest('.setup-page')){
      syncSetup();
      if(e.target.id?.startsWith('fixedArcherName')&&(S.setup.lane||S.setup.group))toggleSetupLocationOption();
    }
  });
  document.addEventListener('click',e=>{if(e.target.closest('.matrix-btn')&&fixed(S.setup))queueMicrotask(updatePreview);});
  function selectSlot(name,toggle){
    const names=slotNames(S.setup.fixedArcher),i=names.findIndex(n=>n.toLowerCase()===name.toLowerCase());
    if(i>=0){if(toggle)names[i]='';else{preserveNextScrollY=window.scrollY;setup();return;}}
    else{
      const empty=names.indexOf('');
      if(empty<0)return alertUser(t('All three archer slots are filled. Edit a name or deselect an archer first.','Ketiga-tiga kotak pemanah telah diisi. Ubah nama atau nyahpilih seorang pemanah dahulu.'));
      names[empty]=name;
    }
    setSlots(names);preserveNextScrollY=window.scrollY;setup();
  }
  const baseToggle=toggleArcher;toggleArcher=function(name){
    if(!fixed(S.setup))return baseToggle.apply(this,arguments);
    syncSetup();selectSlot(name,true);
  };
  const baseAdd=addArcher;addArcher=function(){
    if(!fixed(S.setup))return baseAdd.apply(this,arguments);
    syncSetup();const name=canonicalName(document.getElementById('newArcher')?.value.trim()||'');if(!name)return;
    if(slotNames(S.setup.fixedArcher).every(Boolean)&&!S.active.some(n=>n.toLowerCase()===name.toLowerCase()))return selectSlot(name,false);
    registerArcher(name);selectSlot(name,false);
  };
  const baseDeleteArchers=deleteArchers;deleteArchers=function(){
    if(!fixed(S.setup))return baseDeleteArchers.apply(this,arguments);
    const before=[...S.archers],result=baseDeleteArchers.apply(this,arguments);
    const removed=before.filter(n=>!S.archers.includes(n));
    if(removed.length)setSlots(slotNames(S.setup.fixedArcher).map(n=>removed.includes(n)?'':n));
    return result;
  };
  const baseDistance=setDistanceMode;setDistanceMode=function(mode){if(fixed(S.setup)){syncSetup();delete S.setup.fixedArcher;}return baseDistance(mode);};
  const baseMode=setMode;setMode=function(mode){if(mode!=='team'&&fixed(S.setup)){syncSetup();delete S.setup.fixedArcher;}return baseMode(mode);};
  const baseType=setPracticeType;setPracticeType=function(type){if(type!=='target'&&fixed(S.setup)){syncSetup();delete S.setup.fixedArcher;}return baseType(type);};
  const basePreset=applyPreset;applyPreset=function(i){if(fixed(S.setup)){syncSetup();delete S.setup.fixedArcher;}if(fixed(S.presets[i]))S.setup.mode='team';return basePreset(i);};
  const baseEditPreset=editPreset;editPreset=function(i){if(fixed(S.setup)){syncSetup();delete S.setup.fixedArcher;}return baseEditPreset(i);};
  const baseMatch=presetMatch;presetMatch=function(p){if(fixed(p)!==fixed(S.setup))return false;if(fixed(p)&&String(distances(p))!==String(distances(S.setup)))return false;return baseMatch(p);};
  const baseStart=startSession;
  startSession=async function(){
    if(!fixed(S.setup))return baseStart.apply(this,arguments);
    syncSetup();const s=S.setup,f=s.fixedArcher;
    if(getUnfinished()?.session)return alertUser(t('Resume or discard the unfinished session first.','Sambung atau batalkan sesi belum selesai dahulu.'));
    const names=slotNames(f).map(canonicalName);
    if(s.mode!=='team'||s.practiceType!=='target'||names.some(n=>!n)||new Set(names.map(n=>n.toLowerCase())).size!==3)return alertUser(t('Enter exactly 3 different archer names.','Masukkan tepat 3 nama pemanah berlainan.'));
    if(!f.teamName)return alertUser(t('Enter Team Name.','Masukkan Nama Pasukan.'));
    if(!f.distances.every(d=>int(d,1,200))||!int(f.time,1,3600)||!int(s.rounds,1,30)||!int(s.ends,1,30)||!int(s.arrows,1,30)||!int(s.target,1,300))return alertUser(t('Check distances, format and time values.','Semak nilai jarak, format dan masa.'));
    if(!matrices()[s.matrix]?.length)return alertUser(t('Select a valid scoring matrix.','Pilih matriks pemarkahan yang sah.'));
    setSlots(names);
    names.forEach(registerArcher);
    // Keep the entered slot order even when the standard starter synchronizes the form again.
    names.forEach((name,i)=>{const el=document.getElementById('fixedArcherName'+i);if(el)el.value=name;});
    s.distance=f.distances[0];
    if(s.timer){S.timer.shoot=f.time;put('as_timer',S.timer);}
    await baseStart.apply(this,arguments);
    if(live()&&S.session.archers.length===3){S.session.title=f.teamName+' – '+t('Team Results','Keputusan Pasukan');S.session.archers.forEach((a,i)=>a.fixedDistance=f.distances[i]);saveUnfinished();scoring();}
  };
  const baseCurrent=currentPracticeDistance;
  currentPracticeDistance=function(){return live()?dist(S.setup,activeArcher(),S.session.idx):baseCurrent.apply(this,arguments);};
  const baseDistText=resultDistanceText;resultDistanceText=function(s){return fixed(s)?window.fixedTeamDistanceText(s):baseDistText(s);};
  // Keep a completed scorecard recoverable until the user actually saves it to history.
  const baseSave=saveUnfinished;saveUnfinished=function(){if(live()&&!S.session.savedToHistory){S.session.lastSaved=new Date().toISOString();put('as_unfinished_session',{setup:S.setup,session:S.session});return;}return baseSave();};
  const baseSubmit=submitCurrentEnd;submitCurrentEnd=function(){
    if(live()&&!editMode){
      const r=currentRoundNo(),e=currentEndNo(),i=S.session.idx;
      for(let prev=1;prev<r;prev++)if(!allArchersRoundComplete(prev))return alertUser(t('Complete previous rounds first.','Lengkapkan pusingan sebelumnya.'));
      for(let prev=1;prev<e;prev++)if(S.session.archers.some(a=>!endLocked(a,r,prev)))return alertUser(t('Complete previous ends first.','Lengkapkan End sebelumnya.'));
      if(S.session.archers.slice(0,i).some(a=>!endLocked(a,r,e)))return alertUser(t('Follow the shooting sequence shown in the setup.','Ikuti urutan panahan dalam tetapan.'));
    }
    return baseSubmit.apply(this,arguments);
  };
  const baseTabs=archerTabs;archerTabs=function(){if(!live())return baseTabs();return '<div class="archer-tabs compact-archer-tabs">'+S.session.archers.map((a,i)=>'<button class="archer-tab '+(i===S.session.idx?'active':'')+'" onclick="selectArcher('+i+')"><span>'+esc(a.name)+' · '+dist(S.setup,a,i)+'m</span></button>').join('')+'</div>';};
  const baseNav=bottomNavHTML;bottomNavHTML=function(){if(!live())return baseNav();return '<nav class="score-bottom-nav compact-bottom-nav fixed-team-nav"><button onclick="showExitDialog()"><span class="nav-icon nav-back">‹</span><small>'+t('Back','Kembali')+'</small></button><button onclick="summary()"><span class="nav-icon nav-emoji">📊</span><small>'+t('Team Summary','Ringkasan Pasukan')+'</small></button></nav>';};
  function table(h,liveMode){
    const s=h.setup,as=h.archers,total=teamTotal(h,true),maximum=max(s),shared=s.fixedArcher.sharedTimer&&s.rounds===1;
    return '<div class="responsive-scroll"><table class="summary-table fixed-team-table"><thead><tr><th>'+(shared?'End':t('Round','Pusingan'))+'</th>'+as.map((a,i)=>'<th>'+esc(a.name)+'<br>'+dist(s,a,i)+'m</th>').join('')+'<th>'+t('Total','Jumlah')+'</th></tr></thead><tbody>'+
      Array.from({length:shared?s.ends:s.rounds},(_,r)=>{const vals=as.map(a=>shared?(a.locked?.[0]?.[r]?(a.scores?.[0]?.[r]||[]).reduce((x,y)=>x+scoreValue(y),0):0):roundScore(a,s,r,true));return '<tr><td>'+(r+1)+'</td>'+as.map((a,i)=>'<td>'+(liveMode&&!(shared?a.locked?.[0]?.[r]:a.locked?.[r]?.some(Boolean))?'—':vals[i])+'</td>').join('')+'<td>'+vals.reduce((x,y)=>x+y,0)+'</td></tr>';}).join('')+
      '<tr><th>'+t('Total','Jumlah')+'</th>'+as.map(a=>'<th>'+Array.from({length:s.rounds},(_,r)=>roundScore(a,s,r,true)).reduce((x,y)=>x+y,0)+'</th>').join('')+'<th>'+total+'</th></tr></tbody></table></div><div class="fixed-team-total"><strong>'+t('TEAM SCORE','MATA PASUKAN')+' '+total+' / '+maximum+'</strong><span>'+((total/maximum)*100).toFixed(1)+'% • '+as.reduce((sum,a)=>sum+lockedCount(a,s),0)+'/'+(3*s.rounds*s.ends)+' '+t('ends submitted','end dihantar')+'</span></div>';
  }
  const baseSummary=summary;summary=function(){if(!live())return baseSummary();const h=S.session;page(head(t('TEAM SUMMARY','RINGKASAN PASUKAN'))+'<section class="card"><h2>'+esc(h.setup.fixedArcher.teamName)+'</h2><p>'+window.fixedTeamPresetText(h.setup)+'</p>'+table(h,true)+'</section><button class="btn primary full" onclick="scoring()">'+t('BACK TO SCORING','KEMBALI KE PEMARKAHAN')+'</button>','summary');};
  const baseDetail=detailedResult;detailedResult=function(index,origin=null){
    const h=S.history[index];if(!fixed(h?.setup))return baseDetail(index,origin);
    if(origin)detailedResultOrigin=origin;viewHistoryIndex=index;
    const dt=shortDateTime(h.completedAt||h.date),s=h.setup;
    page('<div class="result-page"><div class="top result-top"><h1>'+t('TEAM RESULTS','KEPUTUSAN PASUKAN')+'</h1><button class="btn soft" onclick="backFromDetailedResults()">‹ '+t('Back','Kembali')+'</button></div><section class="card fixed-team-print"><h2>'+esc(s.fixedArcher.teamName)+'</h2><p>'+esc(dt.date+' • '+dt.day+' • '+dt.time)+'</p><p>'+esc(window.fixedTeamPresetText(s))+'</p>'+table(h,false)+h.archers.map((a,i)=>'<h3>'+esc(a.name)+' · '+dist(s,a,i)+'m</h3>'+arrowDetails(a,s)).join('')+'<p>App: Scoreboard</p></section><div class="fixed-team-actions"><button class="btn primary full" onclick="fixedTeamShare('+index+')">WhatsApp</button><button class="btn soft full" onclick="fixedTeamPrint('+index+')">'+t('Save as PDF','Simpan sebagai PDF')+'</button></div></div>','detail');
  };
  function arrowDetails(a,s){return '<div class="responsive-scroll"><table class="summary-table fixed-team-table"><thead><tr><th>R / E</th>'+Array.from({length:s.arrows},(_,i)=>'<th>A'+(i+1)+'</th>').join('')+'<th>'+t('Total','Jumlah')+'</th></tr></thead><tbody>'+Array.from({length:s.rounds},(_,r)=>Array.from({length:s.ends},(_,e)=>{const v=a.scores?.[r]?.[e]||[];return '<tr><td>'+(r+1)+' / '+(e+1)+'</td>'+Array.from({length:s.arrows},(_,i)=>'<td>'+esc(v[i]||'—')+'</td>').join('')+'<td>'+v.reduce((x,y)=>x+scoreValue(y),0)+'</td></tr>';}).join('')).join('')+'</tbody></table></div>';}
  window.fixedTeamShare=i=>{const h=S.history[i];if(!fixed(h?.setup))return;const s=h.setup,dt=shortDateTime(h.completedAt||h.date);const body=['🎯 *'+t('Archery Team Results','Keputusan Memanah Berpasukan')+'*','*'+s.fixedArcher.teamName+'*',dt.date+' | '+window.fixedTeamPresetText(s),...h.archers.map((a,i)=>a.name+' ('+dist(s,a,i)+'m): '+Array.from({length:s.rounds},(_,r)=>roundScore(a,s,r,true)).reduce((x,y)=>x+y,0)+' pts'),'Team score: '+teamTotal(h)+'/'+max(s),'App: Scoreboard'].join('\n');window.open('https://wa.me/?text='+encodeURIComponent(body),'_blank');};
  window.fixedTeamPrint=i=>{const h=S.history[i];if(!fixed(h?.setup))return;const w=window.open('','_blank');if(!w)return alertUser(t('Allow pop-ups to print.','Benarkan pop-up untuk mencetak.'));const s=h.setup;w.document.write('<!doctype html><html><head><title>'+esc(s.fixedArcher.teamName)+'</title><style>@page{size:A4 landscape;margin:12mm}body{font:14px Arial;color:#111}h1,h2{text-align:center}table{width:100%;border-collapse:collapse;margin:8px 0 18px}td,th{border:1px solid #777;padding:5px;text-align:center}h3{break-after:avoid}tr{break-inside:avoid}.fixed-team-total{font-size:18px;display:flex;justify-content:space-between}</style></head><body><h1>'+esc(s.fixedArcher.teamName)+'</h1><p>'+esc(window.fixedTeamPresetText(s))+'</p>'+table(h,false)+h.archers.map((a,j)=>'<h3>'+esc(a.name)+' · '+dist(s,a,j)+'m</h3>'+arrowDetails(a,s)).join('')+'<p>App: Scoreboard</p></body></html>');w.document.close();w.focus();setTimeout(()=>w.print(),150);};
  const style=document.createElement('style');style.textContent='.setup-page .fixed-team-mode{grid-template-columns:1fr;margin:8px 0 14px}.setup-page .fixed-team-mode .distance-mode-btn{width:100%;white-space:normal!important}.fixed-team-name{display:block;margin:8px 0 12px}.fixed-team-names{display:grid;gap:10px}.setup-page .fixed-team-name input,.setup-page .fixed-team-names input{width:100%;border:1px solid #cbd5e1!important;border-radius:12px!important;box-shadow:none!important;padding:8px 12px;font-size:1rem;font-weight:500}.setup-page .fixed-team-name input:focus,.setup-page .fixed-team-names input:focus{outline:2px solid #0d6efd;outline-offset:1px}.fixed-team-hint{font-size:.86rem;margin:10px 0}.fixed-team-distances{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0}.fixed-team-distances label{overflow-wrap:anywhere}.fixed-team-preview{margin-top:12px}.fixed-team-nav{grid-template-columns:1fr 1fr!important}.fixed-team-table th,.fixed-team-table td{padding:7px 5px;text-align:center;white-space:normal}.fixed-team-total{display:flex;flex-direction:column;align-items:center;gap:5px;margin:16px 0}.fixed-team-total strong{font-size:1.25rem}.fixed-team-actions{display:grid;gap:8px;margin-top:12px}#fixedTaamPreset{margin:8px 0}';document.head.appendChild(style);
})();
