/* Fixed-distance team practice. Isolated from normal single/multiple-distance sessions. */
(function(){
  'use strict';
  const bm=()=> (window.getScoreboardLanguage?.()||localStorage.getItem('scoreboard_language_v11'))==='bm';
  const t=(en,ms)=>bm()?ms:en;
  const fixed=s=>s?.fixedArcher?.version===1;
  const live=()=>fixed(S.session?.setup)&&fixed(S.setup);
  // Only fixed-distance, one-End formats can use a single row for each Round.
  const roundView=()=>live()&&Number(S.setup.ends)===1&&Number(S.setup.rounds)>1&&!S.setup.fixedArcher.sharedTimer;
  window.fixedRoundView=roundView;
  const int=(v,min,max)=>Number.isInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
  const distances=s=>s.fixedArcher.distances;
  const dist=(s,a,i)=>Number(a?.fixedDistance||distances(s)[i%3]);
  const max=s=>Number(s.rounds)*Number(s.ends)*Number(s.arrows)*maxPointForMatrix(s.matrix)*3;
  const newConfig=()=>({version:1,teamName:'',distances:[30,40,50],time:120});
  const MAX_TEAMS=20;
  const teamCount=f=>Math.max(1,Math.min(MAX_TEAMS,Math.floor(Number(f.teamCount)||1)));
  const teamNames=f=>Array.from({length:teamCount(f)},(_,i)=>String(i===0?f.teamName||'':f.teamNames?.[i]||'').trim());
  const slotNames=f=>Array.from({length:3*teamCount(f)},(_,i)=>String((Array.isArray(f.names)?f.names:S.active)[i]||'').trim());
  const teamLabel=(f,i)=>teamNames(f)[i]||t('Team ','Pasukan ')+(i+1);
  const teamInputId=i=>i===0?'fixedTeamName':'fixedTeamName'+i;
  function setTeamNames(names){
    const f=S.setup.fixedArcher;
    f.teamNames=names;f.teamName=names[0]||'';
  }
  const archerLabel=(i,d)=>t('Archer ','Pemanah ')+(i+1)+' ('+d+'m)';
  const canonicalName=n=>S.archers.find(a=>a.toLowerCase()===n.toLowerCase())||n;
  function setSlots(names){
    S.setup.fixedArcher.names=names;
  }
  function updateNameIndicators(){
    const f=S.setup.fixedArcher,names=slotNames(f);
    document.querySelectorAll('.fixed-team-slot-label').forEach((el,i)=>{el.textContent=archerLabel(i%3,f.distances[i%3]);});
    document.querySelectorAll('.fixed-team-distance-label').forEach((el,i)=>{el.textContent=(teamCount(f)===1&&names[i])||t('Archer ','Pemanah ')+(i+1);});
    document.querySelectorAll('#archerArea .chip').forEach(el=>{el.classList.toggle('active',S.active.includes(el.textContent.trim()));});
    const count=document.querySelector('#archerArea .teamrow b span');
    if(count)count.textContent=S.active.length+' '+t('ACTIVE','AKTIF');
  }
  const alertUser=m=>typeof scoreboardAlert==='function'?scoreboardAlert(m,'Scoreboard'):alert(m);
  window.fixedSetTeamCount=function(delta){
    if(!fixed(S.setup))return;
    syncSetup();const f=S.setup.fixedArcher,old=teamCount(f),n=Math.max(1,Math.min(MAX_TEAMS,old+Number(delta)));
    if(n===old)return;
    const labels=teamNames(f),names=slotNames(f);
    if(n<old&&(labels.slice(n).some(Boolean)||names.slice(n*3).some(Boolean))&&!confirm(t('Remove the last team and its entered names?','Buang pasukan terakhir dan nama yang telah dimasukkan?')))return;
    f.teamCount=n;setTeamNames(Array.from({length:n},(_,i)=>labels[i]||''));setSlots(Array.from({length:n*3},(_,i)=>names[i]||''));
    preserveNextScrollY=window.scrollY;setup();
  };
  // Use a real tap target and in-app picker: native selects hidden over inputs
  // can fail to open on mobile PWAs, particularly when the active pool is empty.
  function pickerNames(){
    const seen=new Set();
    return [...S.active,...S.archers].filter(n=>{
      const key=String(n||'').trim().toLowerCase();
      if(!key||seen.has(key))return false;
      seen.add(key);return true;
    });
  }
  window.fixedPickArcher=function(i,name){
    if(!fixed(S.setup)||!name||!pickerNames().includes(name))return;
    const el=document.getElementById('fixedArcherName'+i);
    if(!el)return;
    el.value=name;
    if(!S.active.includes(name))S.active.push(name);
    syncSetup();
    if(S.setup.lane||S.setup.group)toggleSetupLocationOption();
  };
  window.fixedOpenArcherPicker=function(i){
    if(!fixed(S.setup)||!document.getElementById('fixedArcherName'+i))return;
    syncSetup();
    document.getElementById('fixedArcherPickerDialog')?.remove();
    const names=pickerNames(),current=document.getElementById('fixedArcherName'+i).value.trim();
    const overlay=document.createElement('div');
    overlay.id='fixedArcherPickerDialog';overlay.className='modal-overlay';
    const card=document.createElement('section');
    card.className='modal-card fixed-roster-picker';
    card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-labelledby','fixedPickerTitle');
    const title=document.createElement('h3');title.id='fixedPickerTitle';
    title.textContent=t('Select Archer','Pilih Pemanah');
    const hint=document.createElement('p');hint.className='fixed-picker-hint';
    hint.textContent=archerLabel(i%3,S.setup.fixedArcher.distances[i%3])+' • '+teamLabel(S.setup.fixedArcher,Math.floor(i/3));
    const search=document.createElement('input');search.type='search';search.className='fixed-picker-search';search.placeholder=t('Search archer name','Cari nama pemanah');search.setAttribute('aria-label',search.placeholder);
    const list=document.createElement('div');list.className='fixed-picker-list';
    const close=document.createElement('button');close.type='button';close.className='btn soft full fixed-picker-close';close.textContent=t('Cancel','Batal');
    const dismiss=()=>{overlay.remove();document.getElementById('fixedPickerButton'+i)?.focus({preventScroll:true});};
    function paint(){
      list.replaceChildren();
      const q=search.value.trim().toLowerCase();
      const filtered=names.filter(n=>n.toLowerCase().includes(q));
      if(!filtered.length){const message=document.createElement('p');message.className='fixed-picker-empty';message.textContent=names.length?t('No matching archer. You can type the name in the archer field.','Tiada nama sepadan. Anda boleh taip nama dalam kotak pemanah.'):t('No saved archers. Type the name in the archer field.','Tiada pemanah dalam senarai. Taip nama dalam kotak pemanah.');list.appendChild(message);return;}
      for(const name of filtered){
        const button=document.createElement('button');button.type='button';button.className='fixed-picker-option'+(name===current?' selected':'');
        button.textContent=name;
        button.onclick=()=>{fixedPickArcher(i,name);dismiss();};
        list.appendChild(button);
      }
    }
    search.addEventListener('input',paint);close.onclick=dismiss;
    overlay.addEventListener('click',e=>{if(e.target===overlay)dismiss();});
    overlay.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss();});
    card.appendChild(title);card.appendChild(hint);if(names.length>5&&!S.setup.kmtkPreset)card.appendChild(search);card.appendChild(list);card.appendChild(close);overlay.appendChild(card);paint();document.body.appendChild(overlay);
  };
  function picker(i){
    return '<button type="button" id="fixedPickerButton'+i+'" class="fixed-picker" aria-label="'+esc(t('Choose archer from list','Pilih pemanah daripada senarai'))+'" aria-haspopup="dialog" onclick="fixedOpenArcherPicker('+i+')"><span aria-hidden="true">▼</span></button>';
  }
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
    const f=S.setup.fixedArcher,names=slotNames(f),nTeams=teamCount(f),labels=teamNames(f);
    return '<div class="distance-mode-row"><button class="distance-mode-btn" onclick="setDistanceMode(\'single\')">'+t('SINGLE DISTANCE','SATU JARAK')+'</button><button class="distance-mode-btn" onclick="setDistanceMode(\'multiple\')">'+t('MULTIPLE DISTANCES','PELBAGAI JARAK')+'</button></div><div class="distance-mode-row fixed-team-mode">'+option+'</div>'+
      '<div class="setup-field fixed-team-count"><label>'+t('Number of Teams','Bilangan Pasukan')+'</label><div class="fixed-count-control"><button type="button" aria-label="'+t('Remove team','Kurangkan pasukan')+'" onclick="fixedSetTeamCount(-1)" '+(nTeams===1?'disabled':'')+'>−</button><output>'+nTeams+'</output><button type="button" aria-label="'+t('Add team','Tambah pasukan')+'" onclick="fixedSetTeamCount(1)" '+(nTeams===MAX_TEAMS?'disabled':'')+'>+</button></div></div>'+
      '<div class="fixed-team-roster">'+labels.map((label,j)=>'<div class="fixed-team-card">'+(nTeams>1?'<h3'+(S.setup.kmtkPreset?' class="kmtk-section-highlight"':'')+'>'+t('Team ','Pasukan ')+(j+1)+'</h3>':'')+
        '<div class="setup-field fixed-team-name"><label for="'+teamInputId(j)+'">'+t('Team Name','Nama Pasukan')+'</label><input type="text" id="'+teamInputId(j)+'" maxlength="80" value="'+esc(label)+'" placeholder="'+t('Enter team name','Masukkan nama pasukan')+'"></div>'+
        '<div class="fixed-team-names">'+names.slice(j*3,j*3+3).map((name,i)=>{const k=j*3+i;return '<div class="setup-field"><label class="fixed-team-slot-label" for="fixedArcherName'+k+'">'+esc(archerLabel(i,f.distances[i]))+'</label><div class="fixed-archer-entry"><input type="text" id="fixedArcherName'+k+'" maxlength="80" value="'+esc(name)+'" placeholder="'+t('Enter archer name','Masukkan nama pemanah')+'">'+picker(k)+'</div></div>';}).join('')+'</div></div>').join('')+'</div>'+
      '<div class="fixed-team-hint">'+t('Choose a name from the archer list using the dropdown, or type a name. Each team needs three different archers.','Pilih nama daripada senarai pemanah menggunakan senarai juntai bawah, atau taip nama. Setiap pasukan memerlukan tiga pemanah berlainan.')+'</div>'+
      '<div class="fixed-team-distances">'+f.distances.map((d,i)=>'<div class="setup-field"><label class="fixed-team-distance-label" for="fixedDistance'+i+'">'+esc((nTeams===1&&names[i])||t('Archer ','Pemanah ')+(i+1))+'</label><div class="input-unit"><input id="fixedDistance'+i+'" type="number" min="1" max="200" value="'+esc(d)+'"></div></div>').join('')+'</div>'+
      '<div class="setup-format-grid">'+numField(t('Target Face (cm)','Muka Sasaran (cm)'),'target',S.setup.target)+numField(t('Rounds','Pusingan'),'rounds',S.setup.rounds)+numField(t('Ends / Round','End / Pusingan'),'ends',S.setup.ends)+numField(t('Arrows / End','Anak Panah / End'),'arrows',S.setup.arrows)+numField((f.sharedTimer?t('Shared Team Time / End (sec)','Masa Bersama Pasukan / End (s)'):t('Time / End (sec)','Masa / End (s)')),'fixedTeamTime',f.time)+'</div>'+
      '<div class="multi-preview fixed-team-preview" id="fixedTeamPreview"></div>';
  };
  const baseSetup=setup;
  setup=function(){
    if(fixed(S.setup)&&S.setup.mode==='team'){setSlots(slotNames(S.setup.fixedArcher));setTeamNames(teamNames(S.setup.fixedArcher));}
    baseSetup();
    if(S.setup.mode==='team'&&S.setup.practiceType==='target')updatePreview();
  };
  function updatePreview(){
    const el=document.getElementById('fixedTeamPreview');
    if(!el||!fixed(S.setup))return;
    const s=S.setup,f=s.fixedArcher,seq=f.distances.map(d=>esc(d)+'m').join(' → ');
    const html='<b>'+t('FORMAT PREVIEW','PRATONTON FORMAT')+'</b><div>'+seq+' × '+esc(s.rounds)+'R</div><small>'+teamCount(f)+' '+t('team(s)','pasukan')+' • '+(3*teamCount(f))+' '+t('archers','pemanah')+'<br>'+esc(s.arrows)+'A × '+esc(s.ends)+'E × '+esc(s.rounds)+'R • '+(3*s.arrows*s.ends*s.rounds)+' '+t('arrows/team','anak panah/pasukan')+' • '+t('Max team score','Mata maksimum pasukan')+': '+max(s)+'</small>';
    if(el.innerHTML!==html)el.innerHTML=html;
  }
  const baseSync=syncSetup;
  syncSetup=function(){
    const out=baseSync.apply(this,arguments);
    if(fixed(S.setup)&&document.getElementById('fixedTeamName')){
      const f=S.setup.fixedArcher;
      setTeamNames(teamNames(f).map((n,i)=>document.getElementById(teamInputId(i))?.value.trim()??n));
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
    if(fixed(S.setup)&&(e.target.id?.startsWith('fixedArcherName')||e.target.id?.startsWith('fixedTeamName')))syncSetup();
  });
  document.addEventListener('change',e=>{
    if(fixed(S.setup)&&document.getElementById('fixedTeamPreview')&&e.target.closest('.setup-page')){
      syncSetup();
      if(e.target.id?.startsWith('fixedArcherName')&&(S.setup.lane||S.setup.group))toggleSetupLocationOption();
    }
  });
  document.addEventListener('click',e=>{if(e.target.closest('.matrix-btn')&&fixed(S.setup))queueMicrotask(updatePreview);});
  // The active archer list is a candidate pool, independent of the assigned slots.
  // Retain the existing tap-to-fill shortcut, but allow more active candidates than slots.
  function selectSlot(name,toggle){
    const names=slotNames(S.setup.fixedArcher),wasActive=S.active.includes(name);
    if(wasActive&&toggle){
      S.active=S.active.filter(n=>n!==name);
      setSlots(names.map(n=>n.toLowerCase()===name.toLowerCase()?'':n));
    }else{
      if(!wasActive)S.active.push(name);
      if(!names.some(n=>n.toLowerCase()===name.toLowerCase())){
        const empty=names.indexOf('');if(empty>=0)names[empty]=name;
      }
      setSlots(names);
    }
    preserveNextScrollY=window.scrollY;setup();
  }
  const baseToggle=toggleArcher;toggleArcher=function(name){
    if(!fixed(S.setup))return baseToggle.apply(this,arguments);
    syncSetup();selectSlot(name,true);
  };
  const baseAdd=addArcher;addArcher=function(){
    if(!fixed(S.setup))return baseAdd.apply(this,arguments);
    syncSetup();const name=canonicalName(document.getElementById('newArcher')?.value.trim()||'');if(!name)return;
    registerArcher(name);selectSlot(name,false);
  };
  // Lane/group inputs follow the actual assigned names, not unassigned dropdown candidates.
  function withAssigned(fn,args){if(!fixed(S.setup))return fn.apply(null,args);const pool=S.active;S.active=slotNames(S.setup.fixedArcher).filter(Boolean);try{return fn.apply(null,args);}finally{S.active=pool;}}
  const baseLane=laneHTML;laneHTML=function(){return withAssigned(baseLane,arguments);};
  const baseGroup=groupHTML;groupHTML=function(){return withAssigned(baseGroup,arguments);};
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
    const labels=teamNames(f),nTeams=teamCount(f);
    if(s.mode!=='team'||s.practiceType!=='target'||names.some(n=>!n)||new Set(names.map(n=>n.toLowerCase())).size!==names.length)return alertUser(t('Enter three distinct archers for each team. The same name cannot be used twice.','Masukkan tiga pemanah berlainan bagi setiap pasukan. Nama yang sama tidak boleh digunakan dua kali.'));
    if(labels.some(n=>!n)||new Set(labels.map(n=>n.toLowerCase())).size!==nTeams)return alertUser(t('Enter a different name for each team.','Masukkan nama berlainan bagi setiap pasukan.'));
    if(!f.distances.every(d=>int(d,1,200))||!int(f.time,1,3600)||!int(s.rounds,1,30)||!int(s.ends,1,30)||!int(s.arrows,1,30)||!int(s.target,1,300))return alertUser(t('Check distances, format and time values.','Semak nilai jarak, format dan masa.'));
    if(!matrices()[s.matrix]?.length)return alertUser(t('Select a valid scoring matrix.','Pilih matriks pemarkahan yang sah.'));
    const pool=[...S.active],previous=S.session;
    slotNames(f).forEach((old,i)=>{if(old!==names[i]){if(S.lanes[old]!==undefined)S.lanes[names[i]]=S.lanes[old];if(S.groups[old]!==undefined)S.groups[names[i]]=S.groups[old];}});
    setSlots(names);setTeamNames(labels);S.active=[...names];
    names.forEach(registerArcher);
    // Keep the entered slot order even when the standard starter synchronizes the form again.
    names.forEach((name,i)=>{const el=document.getElementById('fixedArcherName'+i);if(el)el.value=name;});
    s.distance=f.distances[0];
    if(s.timer){S.timer.shoot=f.time;put('as_timer',S.timer);}
    await baseStart.apply(this,arguments);
    if(live()&&S.session!==previous&&S.session.archers.length===names.length){
      S.session.title=defaultTeamTitle();
      S.session.archers.forEach((a,i)=>{a.fixedDistance=f.distances[i%3];a.fixedTeamIndex=Math.floor(i/3);});
      saveUnfinished();scoring();
    }else S.active=pool;
  };
  const baseCurrent=currentPracticeDistance;
  currentPracticeDistance=function(){return live()?dist(S.setup,activeArcher(),S.session.idx):baseCurrent.apply(this,arguments);};
  const baseDistText=resultDistanceText;resultDistanceText=function(s){return fixed(s)?window.fixedTeamDistanceText(s):baseDistText(s);};
  // Keep a completed scorecard recoverable until the user actually saves it to history.
  const baseSave=saveUnfinished;saveUnfinished=function(){if(live()&&!S.session.savedToHistory){S.session.lastSaved=new Date().toISOString();put('as_unfinished_session',{setup:S.setup,session:S.session});return;}return baseSave();};
  const baseSubmit=submitCurrentEnd;submitCurrentEnd=function(){
    if(roundView()&&editMode)return;
    if(live()&&!editMode){
      const r=currentRoundNo(),e=currentEndNo(),i=S.session.idx;
      for(let prev=1;!roundView()&&prev<r;prev++)if(!allArchersRoundComplete(prev))return alertUser(t('Complete previous rounds first.','Lengkapkan pusingan sebelumnya.'));
      for(let prev=1;prev<e;prev++)if(S.session.archers.some(a=>!a.retired&&!endLocked(a,r,prev)))return alertUser(t('Complete previous ends first.','Lengkapkan End sebelumnya.'));
      if(S.session.archers.slice(Math.floor(i/3)*3,i).some(a=>!a.retired&&!endLocked(a,r,e)))return alertUser(t('Follow the shooting sequence shown in the setup.','Ikuti urutan panahan dalam tetapan.'));
    }
    return baseSubmit.apply(this,arguments);
  };
  // Advance within the same End across teams, then advance the End only after all teams submit.
  function nextOpenRound(a,from=1){
    if(a?.retired)return null;
    for(let r=from;r<=S.setup.rounds;r++)if(!endLocked(a,r,1))return r;
    for(let r=1;r<from;r++)if(!endLocked(a,r,1))return r;
    return null;
  }
  function setRoundPosition(i,r){
    const a=S.session.archers[i];S.session.idx=i;S.session.currentRound=r;S.session.currentEnd=1;
    a.r=r;a.e=1;S.session.roundReady=false;selectedScoreCell=null;
  }
  function moveAfterRound(){
    const as=S.session.archers,r=currentRoundNo(),idx=S.session.idx;
    // Continue the usual rotation at this Round. When every archer is done,
    // jump to the first incomplete Round automatically without a Finish Round dialog.
    for(let offset=1;offset<=as.length;offset++){
      const i=(idx+offset)%as.length;
      if(!as[i].retired&&!endLocked(as[i],r,1)){setRoundPosition(i,r);saveUnfinished();scoring();return;}
    }
    for(let rr=1;rr<=S.setup.rounds;rr++)for(let i=0;i<as.length;i++){
      if(!as[i].retired&&!endLocked(as[i],rr,1)){setRoundPosition(i,rr);saveUnfinished();scoring();return;}
    }
    setRoundPosition(idx,r);saveUnfinished();scoring();
  }
  const baseMove=moveAfterSubmit;moveAfterSubmit=function(){
    if(roundView())return moveAfterRound();
    if(!live()||teamCount(S.setup.fixedArcher)===1)return baseMove.apply(this,arguments);
    const r=currentRoundNo(),e=currentEndNo(),idx=S.session.idx,as=S.session.archers;
    as[idx].r=r;as[idx].e=nextSequentialEndForArcher(as[idx],r)||endsForRound(r);
    for(let offset=1;offset<=as.length;offset++){
      const i=(idx+offset)%as.length;
      if(!as[i].retired&&!endLocked(as[i],r,e)){S.session.idx=i;as[i].r=r;as[i].e=e;S.session.currentRound=r;S.session.currentEnd=e;saveUnfinished();scoring();return;}
    }
    const next=findNextOpenScoringPosition(r);
    if(next){
      S.session.idx=next.idx;as[next.idx].r=r;as[next.idx].e=next.end;S.session.currentRound=r;S.session.currentEnd=next.end;
    }else{S.session.currentEnd=endsForRound(r);}
    saveUnfinished();scoring();
  };
  let roundDraft=null,lastGridSession=null,lastGridRound=null;
  const baseGetEnd=getEnd;
  const hasRoundDraft=()=>roundView()&&editMode&&roundDraft?.session===S.session&&roundDraft.archer===activeArcher()&&roundDraft.round===currentRoundNo();
  getEnd=function(a,r,e){
    if(hasRoundDraft()&&a===roundDraft.archer&&r===roundDraft.round&&e===1)return roundDraft.values;
    return baseGetEnd.apply(this,arguments);
  };
  const baseScoring=scoring;scoring=function(){
    if(roundView()){
      // Also handles an unfinished session saved by an older build on the Round Ready screen.
      S.session.roundReady=false;S.session.currentEnd=1;
      if(S.session!==lastGridSession||currentRoundNo()!==lastGridRound){lastScoringEnd=null;lastGridSession=S.session;lastGridRound=currentRoundNo();}
    }else{lastGridSession=null;lastGridRound=null;}
    return baseScoring.apply(this,arguments);
  };
  function roundCumulative(a,r){let total=0;for(let i=1;i<=r;i++)total+=endTotal(a,i,1);return total;}
  const baseGrid=scoreGrid;scoreGrid=function(a){
    if(!roundView())return baseGrid.apply(this,arguments);
    const active=currentRoundNo(),n=Number(S.setup.rounds),arrows=Number(S.setup.arrows);
    const header='<div class="score-grid-header"><div class="score-end-head">R</div>'+Array.from({length:arrows},(_,i)=>'<div>'+(i+1)+'</div>').join('')+'<div title="'+t('Round total','Jumlah pusingan')+'">'+t('ROUND','ROUND')+'</div><div>'+t('TOTAL','JUMLAH')+'</div></div>';
    const rows=Array.from({length:n},(_,i)=>{
      const r=i+1,values=getEnd(a,r,1),locked=endLocked(a,r,1),current=r===active,editing=current&&hasRoundDraft();
      const next=values.findIndex(v=>v==='');
      const cells=Array.from({length:arrows},(_,ai)=>{
        const v=values[ai]??'',selected=current&&((selectedScoreCell?.end===1&&selectedScoreCell.arrow===ai)||(!locked&&!editMode&&!selectedScoreCell&&next===ai));
        return '<button type="button" class="score-cell '+scoreClass(v)+(selected?' selected':'')+'" aria-label="'+esc(t('Round ','Pusingan ')+r+' • '+t('Arrow ','Anak panah ')+(ai+1))+'" onclick="event.stopPropagation();fixedChooseRound('+r+','+ai+')">'+esc(v)+'</button>';
      }).join('');
      return '<div class="score-end-row fixed-round-row '+(current?'current ':'')+(locked?'locked ':'')+(editing?'editing':'')+'" data-round="'+r+'" onclick="fixedChooseRound('+r+')"><div class="end-number">'+r+'</div>'+cells+'<div class="end-total">'+(endHasScore(a,r,1)?endTotal(a,r,1):'')+'</div><div class="running-total">'+(endHasScore(a,r,1)?roundCumulative(a,r):'')+'</div></div>';
    }).join('');
    return '<div class="score-grid fixed-round-grid" style="--arrow-count:'+arrows+';">'+header+rows+'<div class="fixed-round-grand-total"><span>'+t('TOTAL SCORE','JUMLAH MATA')+'</span><strong>'+roundCumulative(a,n)+' / '+(n*arrows*maxPointForMatrix(S.setup.matrix))+'</strong></div></div>';
  };
  window.fixedChooseRound=function(r,arrow=null){
    if(!roundView()||activeArcher()?.retired||!int(r,1,S.setup.rounds))return;
    r=Number(r);const a=activeArcher(),locked=endLocked(a,r,1);if(!a)return;
    if(editMode){
      if(!locked)return;
      if(roundDraft&&roundDraft.round!==r&&editDirty&&!confirm(t('Discard unsaved edits?','Buang perubahan yang belum disimpan?')))return;
      if(!roundDraft||roundDraft.round!==r||roundDraft.archer!==a){
        roundDraft={session:S.session,archer:a,round:r,values:[...baseGetEnd(a,r,1)]};editDirty=false;
      }
      editEnd=1;
    }else{
      if(locked)return;
      roundDraft=null;
    }
    setRoundPosition(S.session.idx,r);
    if(arrow!==null&&int(arrow,0,S.setup.arrows-1))selectedScoreCell={end:1,arrow:Number(arrow)};
    saveUnfinished();scoring();
  };
  const baseEdit=beginEditEnd;beginEditEnd=function(){
    if(!roundView())return baseEdit.apply(this,arguments);
    if(hasRoundDraft())return updateEditedEnd();
    if(activeArcher()?.retired||!activeArcher().locked.some(round=>round[0]))return;
    roundDraft=null;editMode=true;editEnd=null;editDirty=false;selectedScoreCell=null;
    saveUnfinished();scoring();
  };
  const baseEnter=enterScore;enterScore=function(){
    if(roundView()&&editMode&&!hasRoundDraft())return;
    return baseEnter.apply(this,arguments);
  };
  const baseUndo=undoArrow;undoArrow=function(){
    if(roundView()&&editMode&&!hasRoundDraft())return;
    return baseUndo.apply(this,arguments);
  };
  const baseUpdate=updateEditedEnd;updateEditedEnd=function(){
    if(!roundView())return baseUpdate.apply(this,arguments);
    if(!hasRoundDraft())return;
    const r=currentRoundNo(),a=activeArcher();
    if(!endComplete(a,r,1))return alertUser(t('Complete all arrows before updating this Round.','Lengkapkan semua anak panah sebelum mengemas kini Round ini.'));
    a.scores[r-1][0]=[...roundDraft.values];
    roundDraft=null;editMode=false;editEnd=null;editDirty=false;selectedScoreCell=null;
    if(S.session.savedToHistory){
      const index=S.history.findIndex(h=>h.id===S.session.id);
      if(index>=0){
        const previous=S.history[index],synced=JSON.parse(JSON.stringify(S.session));
        delete synced.savedToHistory;synced.setup={...S.setup};synced.completedAt=previous.completedAt||new Date().toISOString();synced.title=previous.title||synced.title;synced.note=previous.note??synced.note??'';
        S.history[index]=synced;save();
      }
    }
    saveUnfinished();scoring();
  };
  const baseAction=scoreActionHTML;scoreActionHTML=function(a,r,e,complete,locked,roundComplete,sessionComplete){
    if(!roundView())return baseAction.apply(this,arguments);
    if(editMode){
      if(!hasRoundDraft())return '<div class="score-locked-message">'+t('SELECT A SUBMITTED ROUND TO EDIT','PILIH ROUND YANG TELAH DIHANTAR UNTUK DIEDIT')+'</div>';
      return '<button class="score-main-action update" onclick="updateEditedEnd()" '+(complete?'':'disabled')+'>'+t('UPDATE ROUND ','KEMAS KINI ROUND ')+r+'</button>';
    }
    if(sessionComplete)return baseAction.apply(this,arguments);
    if(locked)return '<div class="score-locked-message">'+t('ROUND '+r+' SUBMITTED','ROUND '+r+' TELAH DIHANTAR')+'</div>';
    return '<button class="score-main-action submit-end" onclick="submitCurrentEnd()" '+(complete?'':'disabled')+'>'+t('SUBMIT ROUND ','HANTAR ROUND ')+r+' ('+esc(a.name).toUpperCase()+')</button>';
  };
  function fixedScoringEnd(r){return findNextOpenScoringPosition(r)?.end||endsForRound(r);}
  window.fixedSelectArcher=function(i){
    if(!live())return selectArcher(i);
    if(S.session.archers[i]?.retired)return;
    if(roundView()){
      if(!S.session.archers[i])return;
      if(editMode&&editDirty&&!confirm(t('Discard unsaved edits?','Buang perubahan yang belum disimpan?')))return;
      roundDraft=null;editMode=false;editEnd=null;editDirty=false;
      const a=S.session.archers[i],r=currentRoundNo();
      setRoundPosition(i,!endLocked(a,r,1)?r:nextOpenRound(a,r)||r);saveUnfinished();scoring();return;
    }
    if(teamCount(S.setup.fixedArcher)===1)return selectArcher(i);
    if(!S.session.archers[i])return;
    if(editMode&&editDirty&&!confirm(t('Discard unsaved edits?','Buang perubahan yang belum disimpan?')))return;
    const r=currentRoundNo(),e=fixedScoringEnd(r);
    editMode=false;editDirty=false;editEnd=null;selectedScoreCell=null;
    S.session.idx=i;S.session.currentRound=r;S.session.currentEnd=e;
    saveUnfinished();scoring();
  };
  window.fixedSelectTeam=function(index){
    if(!live())return;
    const first=Number(index)*3;
    if(!S.session.archers[first]||S.session.archers[first].retired)return;
    const r=currentRoundNo(),e=roundView()?1:fixedScoringEnd(r),group=S.session.archers.slice(first,first+3);
    let available=group.findIndex(a=>!endLocked(a,r,e));
    if(roundView()&&available<0)available=group.findIndex(a=>nextOpenRound(a,r)!==null);
    fixedSelectArcher(first+(available<0?0:available));
  };
  const baseTabs=archerTabs;archerTabs=function(){
    if(!live())return baseTabs();
    const f=S.setup.fixedArcher,j=Math.floor(S.session.idx/3),first=j*3,as=S.session.archers.slice(first,first+3);
    const group=teamCount(f)>1?'<div class="fixed-scoring-team"><label for="fixedScoringTeam">'+t('Team','Pasukan')+'</label><select id="fixedScoringTeam" onchange="fixedSelectTeam(this.value);this.value=Math.floor(S.session.idx/3)">'+teamNames(f).map((name,i)=>'<option value="'+i+'" '+(i===j?'selected':'')+(S.session.archers[i*3]?.retired?' disabled':'')+'>'+esc(name||teamLabel(f,i))+(S.session.archers[i*3]?.retired?' · RET':'')+'</option>').join('')+'</select></div>':'';
    return group+'<div class="archer-tabs compact-archer-tabs">'+as.map((a,i)=>'<button class="archer-tab '+(first+i===S.session.idx?'active':'')+'" '+(a.retired?'disabled':'')+' onclick="fixedSelectArcher('+(first+i)+')"><span>'+esc(a.name)+(a.retired?' · RET':'')+' · '+dist(S.setup,a,first+i)+'m</span></button>').join('')+'</div>';
  };
  const baseNav=bottomNavHTML;bottomNavHTML=function(){if(!live())return baseNav();return '<nav class="score-bottom-nav compact-bottom-nav fixed-team-nav'+(!S.session.savedToHistory?' fixed-roster-nav':'')+'"><button onclick="showExitDialog()"><span class="nav-icon nav-back">‹</span><small>'+t('Back','Kembali')+'</small></button>'+(!S.session.savedToHistory?'<button onclick="manageSessionArchers()"><span class="nav-icon nav-archer">♙</span><small>'+t('Archer','Pemanah')+'</small></button>':'')+'<button onclick="summary()"><span class="nav-icon nav-emoji">📊</span><small>'+t('Live Summary','Ringkasan Langsung')+'</small></button></nav>';};
  function teamResults(h){
    const s=h.setup,f=s.fixedArcher;
    const data=teamNames(f).map((name,i)=>{
      const archers=h.archers.slice(i*3,i*3+3);
      const total=teamTotal({setup:s,archers});
      const count=value=>archers.reduce((n,a)=>n+(a.scores||[]).reduce((sum,r,ri)=>sum+r.reduce((x,e,ei)=>x+(a.locked?.[ri]?.[ei]?e.filter(v=>String(v)===value).length:0),0),0),0);
      return {name:name||teamLabel(f,i),index:i,archers,total,maximum:max(s),five:count('5'),four:count('4'),retired:archers.some(a=>a.retired)};
    });
    const compare=(a,b)=>b.total-a.total||(s.kmtkPreset?(b.five-a.five||b.four-a.four):0);
    const ranked=data.filter(x=>!x.retired).sort(compare);
    ranked.forEach((x,i)=>x.rank=i&&compare(x,ranked[i-1])===0?ranked[i-1].rank:i+1);
    data.filter(x=>x.retired).forEach(x=>x.rank="RET");
    return data;
  }
  window.fixedTeamResults=teamResults;
  window.fixedTeamHistoryText=h=>{const ts=teamResults(h);return ts.length===1?ts[0].name+(ts[0].retired?' · RET':'')+' • '+ts[0].total+' pts':ts.length+' '+t('teams','pasukan')+' • '+t('Top score','Mata tertinggi')+': '+(ts.some(x=>!x.retired)?Math.max(...ts.filter(x=>!x.retired).map(x=>x.total))+' pts':'RET');};
  const endRows=s=>Number(s.rounds)===1&&Number(s.ends)>1;
  function teamProgress(s,archers){
    const byEnd=endRows(s),count=Number(byEnd?s.ends:s.rounds);
    const complete=Array.from({length:count},(_,i)=>archers.length===3&&archers.every(a=>byEnd
      ? !!a.locked?.[0]?.[i]
      : Array.from({length:s.ends},(_,e)=>!!a.locked?.[i]?.[e]).every(Boolean))).filter(Boolean).length;
    return complete+'/'+count+' '+(byEnd?t('ends submitted','end dihantar'):t('rounds submitted','pusingan dihantar'));
  }
  const tableWrap=(html,extra='')=>'<div class="responsive-scroll fixed-team-table-wrap"><table class="fixed-team-table '+extra+'">'+html+'</table></div>';
  const defaultTeamTitle=()=>t('Archery Team Practice Results','Keputusan Latihan Memanah Berpasukan');
  function customTeamTitle(h){
    const title=String(h.title||'').trim();
    if(!title)return '';
    // The old fixed-team starter generated these titles automatically.
    if(String(h.note||'').trim()===title)return title;
    const defaults=['Archery Team Practice Results','Keputusan Latihan Memanah Berpasukan','Archery Detailed Results','Archery Team Results','Keputusan Memanah Berpasukan'];
    const oldNames=teamNames(h.setup.fixedArcher);
    if(defaults.includes(title)||oldNames.some(name=>title===name+' – Team Results'||title===name+' – Keputusan Pasukan')||/^\d+ (?:Teams – Team Results|Pasukan – Keputusan Pasukan)$/.test(title))return '';
    return title;
  }
  const reportTitle=h=>customTeamTitle(h)||defaultTeamTitle();
  const breakdownTitle=()=>t('Accuracy & Point Breakdown','Ketepatan & Pecahan Mata');
  function reportStats(archers,s){
    const counts=Object.create(null);let total=0,arrows=0;
    archers.forEach(a=>Array.from({length:s.rounds},(_,r)=>Array.from({length:s.ends},(_,e)=>{
      if(!a.locked?.[r]?.[e])return;
      (a.scores?.[r]?.[e]||[]).forEach(v=>{if(v==null||v==='')return;const key=String(v);counts[key]=(counts[key]||0)+1;arrows++;total+=scoreValue(v);});
    })));
    const maximum=Number(s.rounds)*Number(s.ends)*Number(s.arrows)*maxPointForMatrix(s.matrix)*archers.length;
    return {counts,total,arrows,maximum,avg:arrows?total/arrows:0,score:maximum?total/maximum*100:0};
  }
  function statCards(stats,s){
    const [l1,l2]=resultStatLabels(s),items=[
      [t('TOTAL','JUMLAH'),stats.total+'/'+stats.maximum],[l1,stats.counts[l1]||0],[l2,stats.counts[l2]||0],
      [t('AVG','PURATA'),stats.avg.toFixed(2)],[t('SCORE','MARKAH'),stats.score.toFixed(1)+'%']];
    return '<div class="result-archer-total">'+items.map(([label,value])=>'<span><b>'+esc(label)+'</b>'+esc(value)+'</span>').join('')+'</div>';
  }
  function breakdownHTML(stats,s,printMode=false){
    if(!stats.arrows)return '<div class="notice">'+t('No scoring data yet.','Tiada data pemarkahan.')+'</div>';
    return '<div class="breakdown-list">'+[...matrixValues(s.matrix),'M'].map(label=>{
      const count=stats.counts[label]||0,pct=count/stats.arrows*100;
      // PDF uses the same print-safe vector bars as standard Detailed Results.
      const bar=printMode?'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 18" preserveAspectRatio="none" width="100%" height="18" role="img" aria-label="'+pct.toFixed(1)+'%"><rect x="0" y="0" width="1000" height="18" fill="#e1e5eb"/><rect x="0" y="0" width="'+(pct*10)+'" height="18" fill="#4b5563"/></svg>':'<div class="breakdown-fill" style="width:'+pct+'%;"></div>';
      return '<div class="breakdown-row"><div class="breakdown-label"><b>'+esc(label)+':</b> <span>'+count+'</span></div><div class="breakdown-track">'+bar+'</div><div class="breakdown-pct">'+pct.toFixed(1)+'%</div></div>';
    }).join('')+'</div>';
  }
  function breakdownBlock(stats,s,printMode=false,heading=''){
    return printMode?window.scoreboardReportPrint.block('<h3>'+esc(heading+' — '+breakdownTitle())+'</h3>'+breakdownHTML(stats,s,true),matrixValues(s.matrix).length<=12,'report-breakdown'):
      '<div class="session-breakdown-block"><div class="section session-breakdown-title">'+esc(breakdownTitle().toUpperCase())+'</div>'+breakdownHTML(stats,s)+'</div>';
  }
  function rankTable(h,liveMode=false,options=null){
    const s=h.setup,ts=teamResults(h),showStats=!liveMode;
    const opts=options||new Set(['highest','score','average']);
    const [l1,l2]=resultStatLabels(s),distanceCols=showStats?[...new Set(distances(s).map(Number))]:[];
    if(distanceCols.length===1)distanceCols.length=0;
    const headers=[t('Rank','Kedudukan'),t('Team','Pasukan'),...distanceCols.map(d=>d+'m'),t('Total','Jumlah'),
      ...(showStats&&opts.has('highest')?[l1,l2]:[]),...(showStats&&opts.has('score')?[t('Score %','Markah %')]:[]),...(showStats&&opts.has('average')?[t('Average','Purata')]:[])];
    const rows=[...ts].sort((a,b)=>(Number(a.rank)||Infinity)-(Number(b.rank)||Infinity)).map(team=>{
      const stats=reportStats(team.archers,s),values=[team.rank,team.name,...distanceCols.map(d=>team.archers.reduce((sum,a,i)=>sum+(dist(s,a,i)===d?reportStats([a],s).total:0),0)),team.total+' / '+team.maximum,
        ...(showStats&&opts.has('highest')?[stats.counts[l1]||0,stats.counts[l2]||0]:[]),...(showStats&&opts.has('score')?[stats.score.toFixed(1)+'%']:[]),...(showStats&&opts.has('average')?[stats.avg.toFixed(2)]:[])];
      return '<tr>'+values.map((value,i)=>'<td>'+(i>=1&&i<=distanceCols.length+2?'<b>'+esc(value)+'</b>':esc(value))+'</td>').join('')+'</tr>';
    });
    const head=headers.map(label=>'<th>'+esc(label)+'</th>').join(''),classes='result-ranking-table fixed-team-ranking'+(showStats?' fixed-team-ranking-wide':'');
    if(options)return window.scoreboardReportPrint.table({heading:'<h2>'+t('Scoring Summary','Ringkasan Pemarkahan')+'</h2>',head,rows,classes,columns:headers.length});
    return tableWrap('<thead><tr>'+head+'</tr></thead><tbody>'+rows.join('')+'</tbody>',classes);
  }
  function rankingSection(h,liveMode){
    if(liveMode&&teamCount(h.setup.fixedArcher)===1&&!h.archers.some(a=>a.retired))return '';
    return '<section class="card fixed-team-ranking-card"><div class="section result-section-title">'+(liveMode?t('CURRENT RANKING','KEDUDUKAN SEMASA'):t('RANKING SUMMARY','RINGKASAN KEDUDUKAN'))+'</div>'+rankTable(h,liveMode)+'</section>';
  }
  function table(h,team,printMode=false,heading=''){
    const s=h.setup,as=team.archers,total=team.total,maximum=team.maximum,byEnd=endRows(s);
    const value=(a,r)=>byEnd?(a.locked?.[0]?.[r]?(a.scores?.[0]?.[r]||[]).reduce((x,y)=>x+scoreValue(y),0):0):roundScore(a,s,r,true);
    const submitted=(a,r)=>byEnd?!!a.locked?.[0]?.[r]:!!a.locked?.[r]?.some(Boolean);
    const rows=Array.from({length:byEnd?s.ends:s.rounds},(_,r)=>{
      const vals=as.map(a=>value(a,r));
      return '<tr><td>'+(r+1)+'</td>'+as.map((a,i)=>'<td>'+(!submitted(a,r)?'—':vals[i])+'</td>').join('')+'<td><b>'+vals.reduce((x,y)=>x+y,0)+'</b></td></tr>';
    });
    const totals='<td>'+t('Total','Jumlah')+'</td>'+as.map(a=>'<td>'+Array.from({length:s.rounds},(_,r)=>roundScore(a,s,r,true)).reduce((x,y)=>x+y,0)+'</td>').join('')+'<td>'+total+'</td>';
    const head='<th>'+(byEnd?t('Ends','End'):t('Rounds','Pusingan'))+'</th>'+as.map((a,i)=>'<th>'+esc(a.name)+'<br><span class="fixed-team-distance">'+dist(s,a,i)+'m</span></th>').join('')+'<th>'+t('Total','Jumlah')+'</th>';
    const after='<div class="fixed-team-total"><strong>'+t('TEAM SCORE','MATA PASUKAN')+' '+total+' / '+maximum+'</strong><span>'+((total/maximum)*100).toFixed(1)+'% • '+teamProgress(s,as)+'</span></div>';
    if(printMode)return window.scoreboardReportPrint.table({heading,head,rows,total:totals,after,classes:'detail-table fixed-team-rounds',columns:as.length+2});
    return tableWrap('<thead><tr>'+head+'</tr></thead><tbody>'+rows.join('')+'</tbody><tfoot><tr>'+totals+'</tr></tfoot>','detail-table fixed-team-rounds')+after;
  }
  function teamSections(h,liveMode,details){
    const s=h.setup,teams=teamResults(h);
    if(details)teams.sort((a,b)=>(Number(a.rank)||Infinity)-(Number(b.rank)||Infinity));
    return teams.map(team=>{
      const stats=reportStats(team.archers,s);
      return '<section class="card fixed-team-result">'+(details?'<div class="section result-section-title">'+t('DETAILED RESULTS','KEPUTUSAN TERPERINCI')+'</div>':'')+'<h2 class="fixed-team-heading">'+esc(team.name)+(team.retired?' · RET':'')+'</h2>'+table(h,team)+(details?
        statCards(stats,s)+breakdownBlock(stats,s)+team.archers.map((a,i)=>{
          const individual=reportStats([a],s);
          return '<div class="result-archer"><h3>'+esc(a.name)+' · '+dist(s,a,i)+'m</h3>'+arrowDetails(a,s)+statCards(individual,s)+breakdownBlock(individual,s)+'</div>';
        }).join(''):'')+'</section>';
    }).join('');
  }
  function maximumTeamText(s){
    const perEnd=Number(s.arrows)*maxPointForMatrix(s.matrix)*3,parts=[perEnd+' ('+t('per end','setiap end')+')'];
    if(Number(s.rounds)>1)parts.push(perEnd*s.ends+' ('+t('per round','setiap pusingan')+')');
    parts.push(max(s)+' ('+t('total','jumlah')+')');return parts.join(', ');
  }
  function reportMeta(h){
    const dt=shortDateTime(h.completedAt||h.date),s=h.setup;
    const rows=[[t('Date / Day / Time','Tarikh / Hari / Masa'),dt.date+' | '+dt.day+' | '+dt.time]];
    if(h.location)rows.push([t('Location','Lokasi'),h.location]);
    rows.push([t('Distance','Jarak'),window.fixedTeamDistanceText(s)],[t('Target Face','Muka Sasaran'),s.target+'cm'],
      [t('Matrix','Matriks'),s.matrix],[t('Format','Format'),s.arrows+'A × '+s.ends+'E × '+s.rounds+'R'],[t('Maximum Score (Team)','Markah Maksimum (Pasukan)'),maximumTeamText(s)]);
    return rows;
  }
  function resultHeader(h){
    const rows=reportMeta(h);
    return '<section class="card result-header-card fixed-team-print"><div class="result-brand">SCOREBOARD</div><h2 class="result-title">'+esc(reportTitle(h))+'</h2><div class="result-meta">'+
      rows.map(([label,value],i)=>'<span'+(i===0||label===t('Location','Lokasi')||i===rows.length-1?' class="fixed-team-meta-wide'+(i===rows.length-1?' fixed-team-max':'')+'"':'')+'><b>'+esc(i===0?t('Date','Tarikh'):label)+'</b> '+esc(value)+'</span>').join('')+'</div></section>';
  }
  window.fixedTeamEditTitle=index=>{
    const h=S.history[index];if(!fixed(h?.setup)||document.getElementById('resultTitleDialog'))return;
    const overlay=document.createElement('div');overlay.id='resultTitleDialog';overlay.className='modal-overlay';
    overlay.innerHTML='<div class="modal-card"><h3>'+t('EDIT TITLE','EDIT TAJUK')+'</h3><label class="field-label">'+t('Current Title','Tajuk Semasa')+'</label><div class="current-title-box">'+esc(reportTitle(h))+'</div><label class="field-label">'+t('New Title','Tajuk Baharu')+'</label><input id="newResultTitle" value="" placeholder="'+t('Enter new title','Masukkan tajuk baharu')+'"><div class="modal-actions"><button class="btn green" onclick="saveResultTitle('+index+')">'+t('SAVE','SIMPAN')+'</button><button class="btn soft" onclick="closeModal(\'resultTitleDialog\')">'+t('CANCEL','BATAL')+'</button></div></div>';
    document.body.appendChild(overlay);
  };
  const baseSummary=summary;summary=function(){
    if(!live())return baseSummary();
    const h=S.session,s=h.setup;
    page(head(t('LIVE SUMMARY','RINGKASAN LANGSUNG')).replace('onclick="appBack()"','onclick="scoring()"')+
      '<section class="card"><div class="summary-meta fixed-team-summary-meta"><b>'+esc(window.fixedTeamDistanceText(s).toUpperCase()+' • TF '+s.target+'CM')+'</b><span>'+esc(s.arrows+'A × '+s.ends+'E × '+s.rounds+'R • '+s.matrix)+'</span></div></section>'+
      rankingSection(h,true)+teamSections(h,true,false)+'<button class="btn primary full" onclick="scoring()">'+t('BACK TO SCORING','KEMBALI KE PEMARKAHAN')+'</button>','summary');
  };
  const baseDetail=detailedResult;detailedResult=function(index,origin=null){
    const h=S.history[index];if(!fixed(h?.setup))return baseDetail(index,origin);
    if(origin)detailedResultOrigin=origin;viewHistoryIndex=index;
    page('<div class="result-page"><div class="top result-top"><h1>'+t('DETAILED RESULT','KEPUTUSAN TERPERINCI')+'</h1><button class="btn soft" onclick="backFromDetailedResults()">‹ '+t('Back','Kembali')+'</button></div>'+resultHeader(h)+rankingSection(h,false)+teamSections(h,false,true)+
      '<div class="result-actions fixed-team-actions"><button class="btn soft" onclick="fixedTeamEditTitle('+index+')">'+t('EDIT TITLE','EDIT TAJUK')+'</button><button class="btn green" onclick="fixedTeamShare('+index+')">'+t('SHARE TO WHATSAPP','KONGSI KE WHATSAPP')+'</button><button class="btn primary" onclick="fixedTeamPrintDialog('+index+')">'+t('PRINT / SAVE PDF','CETAK / SIMPAN PDF')+'</button></div><div class="footer result-footer">PWA: SCOREBOARD</div></div>','detail');
  };
  function arrowDetails(a,s,printMode=false,heading=''){
    const byRound=Number(s.ends)===1&&Number(s.rounds)>1,byEnd=Number(s.rounds)===1;
    const rows=Array.from({length:s.rounds},(_,r)=>Array.from({length:s.ends},(_,e)=>{
      const submitted=!!a.locked?.[r]?.[e],v=submitted?(a.scores?.[r]?.[e]||[]):[];
      return '<tr><td>'+(byRound?r+1:byEnd?e+1:(r+1)+' / '+(e+1))+'</td>'+Array.from({length:s.arrows},(_,i)=>'<td>'+esc(v[i]??'—')+'</td>').join('')+'<td><b>'+(submitted?v.reduce((x,y)=>x+scoreValue(y),0):'—')+'</b></td></tr>';
    })).flat();
    const total=Array.from({length:s.rounds},(_,r)=>roundScore(a,s,r,true)).reduce((x,y)=>x+y,0);
    const head='<th>'+(byRound?t('Rounds','Pusingan'):byEnd?t('Ends','End'):'R / E')+'</th>'+Array.from({length:s.arrows},(_,i)=>'<th>'+(printMode?'A':'')+(i+1)+'</th>').join('')+'<th>'+t('Total','Jumlah')+'</th>';
    const foot='<td colspan="'+(Number(s.arrows)+1)+'">'+t('Total','Jumlah')+'</td><td>'+total+'</td>';
    if(printMode)return window.scoreboardReportPrint.table({heading,head,rows,total:foot,classes:'detail-table fixed-team-arrows',columns:Number(s.arrows)+2});
    return tableWrap('<thead><tr>'+head+'</tr></thead><tbody>'+rows.join('')+'</tbody><tfoot><tr>'+foot+'</tr></tfoot>','detail-table fixed-team-arrows');
  }
  function fixedTeamShareText(h){
    const s=h.setup,dt=shortDateTime(h.completedAt||h.date),teams=teamResults(h).sort((a,b)=>(Number(a.rank)||Infinity)-(Number(b.rank)||Infinity));
    const rule='--------------------------------------------------',pts=t('pts','mata');
    const lines=['🎯 *'+(customTeamTitle(h)||t('Archery Team Results','Keputusan Memanah Berpasukan'))+'*',
      '*'+dt.date.replace(/\//g,'-')+'* | '+dt.day+' | '+dt.time,
      window.fixedTeamDistanceText(s)+' | '+s.target+'cm | '+s.matrix+' | '+s.arrows+'A × '+s.ends+'E × '+s.rounds+'R',
      rule];
    teams.forEach((team,index)=>{
      if(index)lines.push('');
      lines.push(team.rank+'. *'+team.name+'*');
      team.archers.forEach((a,j)=>{
        const total=Array.from({length:s.rounds},(_,r)=>roundScore(a,s,r,true)).reduce((x,y)=>x+y,0);
        lines.push(a.name+' ('+dist(s,a,j)+'m): '+total+' '+pts);
      });
      lines.push('*'+t('Team score','Mata pasukan')+': '+team.total+'/'+team.maximum+' '+pts+'*');
    });
    lines.push('',rule,'App: Scoreboard');
    if(String(h.location||'').trim())lines.push(t('Loc','Lokasi')+': '+String(h.location).trim());
    return lines.join('\n');
  }
  function openFixedTeamWhatsApp(h,target='_blank'){
    // Use the same direct-link approach as the standard result share.
    // The legacy window.open individual-score rewriter would replace the team maximum
    // with the archer maximum and swallow newlines after the score.
    const a=document.createElement('a');
    a.href='https://wa.me/?text='+encodeURIComponent(fixedTeamShareText(h));
    a.target=target;a.rel='noopener';document.body.appendChild(a);a.click();a.remove();
  }
  window.fixedTeamShare=async i=>{
    const h=S.history[i];if(!fixed(h?.setup))return;
    if(String(h.location||'').trim()||!S.gps||h.coords?.lat==null||h.coords?.lon==null){
      openFixedTeamWhatsApp(h);return;
    }
    // Recover the location from this session's saved GPS coordinates, not the
    // phone's current position. Open a tab before waiting to preserve user activation.
    const lat=Number(h.coords.lat),lon=Number(h.coords.lon);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180){openFixedTeamWhatsApp(h);return;}
    const tab=window.open('','_blank');
    if(tab){try{tab.opener=null;}catch{}}
    try{
      const place=await resolveLocationName(lat,lon);
      h.location=String(place||'').trim()||lat.toFixed(5)+', '+lon.toFixed(5);
      if(S.session?.id===h.id)S.session.location=h.location;
      save();
    }catch{
      // Follow the standard fallback when a readable place name is unavailable.
      h.location=lat.toFixed(5)+', '+lon.toFixed(5);
      if(S.session?.id===h.id)S.session.location=h.location;
      save();
    }
    const url='https://wa.me/?text='+encodeURIComponent(fixedTeamShareText(h));
    if(tab&&!tab.closed){try{tab.location.href=url;return;}catch{}}
    // If the temporary tab was blocked, navigate through the direct link.
    openFixedTeamWhatsApp(h,'_self');
  };
  const printDefaults=()=>new Set(['summary','arrowdetails','highest','score','average','breakdown']);
  function pdfArcherName(h,a,index,options){
    const tags=[];
    if(options.has('lane')&&h.lanes?.[a.name]!=null&&String(h.lanes[a.name]).trim())tags.push(t('Lane','Lorong')+' '+h.lanes[a.name]);
    if(options.has('group')&&h.groups?.[a.name]!=null&&String(h.groups[a.name]).trim())tags.push(t('Group','Kumpulan')+' '+h.groups[a.name]);
    return a.name+' · '+dist(h.setup,a,index)+'m'+(tags.length?' ('+tags.join(', ')+')':'');
  }
  function printTeamResult(h,options=printDefaults(),fragment=false){
    if(!fixed(h?.setup))return;
    const w=fragment?null:window.open('','_blank');if(!fragment&&!w)return alertUser(t('Allow pop-ups to print.','Benarkan pop-up untuk mencetak.'));
    const layout=window.scoreboardReportPrint,s=h.setup,title=reportTitle(h),teams=teamResults(h).sort((a,b)=>(Number(a.rank)||Infinity)-(Number(b.rank)||Infinity));
    const meta='<table class="meta"><tbody>'+reportMeta(h).map(([label,value])=>'<tr><th>'+esc(label)+'</th><td>'+esc(value)+'</td></tr>').join('')+'</tbody></table>';
    const ranking=options.has('summary')?rankTable(h,false,options):'';
    const details=teams.map(team=>{
      if(!options.has('summary')&&!options.has('arrowdetails')&&!options.has('breakdown'))return '';
      const stats=reportStats(team.archers,s);
      const heading='<h2>'+esc(team.name)+(team.retired?' · RET':'')+'</h2>';
      const teamSummary=options.has('summary')?table(h,team,true,heading):heading;
      const teamBreakdown=options.has('breakdown')?breakdownBlock(stats,s,true,team.name):'';
      const individual=options.has('arrowdetails')||options.has('breakdown')?team.archers.map((a,i)=>{
        const name=pdfArcherName(h,a,i,options),astats=reportStats([a],s);
        return '<section class="fixed-pdf-archer">'+(options.has('arrowdetails')?arrowDetails(a,s,true,'<h3>'+esc(name)+'</h3>'):'')+
          (options.has('breakdown')?breakdownBlock(astats,s,true,name):'')+'</section>';
      }).join(''):'';
      return '<section class="fixed-pdf-team">'+teamSummary+teamBreakdown+individual+'</section>';
    }).join('');
    const content=layout.block('<h1>'+esc(title)+'</h1>'+meta,true,'report-meta')+ranking+details;
    if(fragment)return content;
    w.document.write('<!doctype html><html><head><title>'+esc(title)+'</title><style>'+layout.css+'</style></head><body>'+content+'<div class="footer">PWA: SCOREBOARD</div></body></html>');
    w.document.close();w.focus();setTimeout(()=>w.print(),150);
  }
  window.fixedTeamPrint=i=>printTeamResult(S.history[i]);
  window.fixedTeamPrintDialog=i=>typeof r76OutputDialog==='function'?r76OutputDialog('pdf',i):fixedTeamPrint(i);
  // Route the existing standard PDF settings (including its title and breakdown
  // checkboxes) to the correct team renderer, not the individual one.
  if(typeof r76Print==='function'){
    const basePrint=r76Print;
    r76Print=function(h,o,fragment=false){return fixed(h?.setup)?printTeamResult(h,o,fragment):basePrint.apply(this,arguments);};
  }
  const style=document.createElement('style');style.textContent='.compact-grid-scroll .fixed-round-grid .score-grid-header>div:nth-last-child(2){font-size:.68rem!important;white-space:nowrap}.fixed-round-grand-total{display:flex;align-items:center;justify-content:space-between;margin:8px 4px 12px;padding:10px 12px;border-radius:9px;background:#075a9c;color:#fff;font-size:.88rem;font-weight:850}.fixed-round-grand-total strong{font-size:1.05rem}.fixed-team-count{margin:0 0 14px}.fixed-count-control{display:grid;grid-template-columns:52px 1fr 52px;align-items:center;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;min-height:48px}.fixed-count-control button{height:48px;border:0;background:#e7eef6;color:#0b2f5b;font-size:1.4rem;font-weight:850}.fixed-count-control button:disabled{opacity:.4}.fixed-count-control output{text-align:center;font-size:1.1rem;font-weight:800}.fixed-team-roster{display:grid;gap:14px}.fixed-team-roster:has(.fixed-team-card:nth-child(2)) .fixed-team-card{border:1px solid var(--line,#cbd5e1);border-radius:12px;padding:12px}.fixed-team-card h3{margin:0 0 10px;color:var(--navy);font-size:1rem}.fixed-archer-entry{position:relative;width:100%}.setup-page .fixed-archer-entry input{padding-right:50px!important}.setup-page .fixed-picker{position:absolute;z-index:2;right:1px;top:1px;bottom:1px;width:48px;display:flex;align-items:center;justify-content:center;padding:0!important;margin:0!important;border:0;border-left:1px solid #cbd5e1;border-radius:0 11px 11px 0;background:#eaf1f8;color:#0b2f5b;cursor:pointer;touch-action:manipulation;pointer-events:auto}.fixed-picker span{font-size:11px;font-weight:900;line-height:1;pointer-events:none}body.dark .setup-page .fixed-picker{background:#243449;color:#f8fafc;border-color:#475467}.fixed-roster-picker{display:flex;flex-direction:column;gap:10px}.fixed-roster-picker .fixed-picker-hint{margin:0;text-align:center;font-size:.86rem}.fixed-picker-search{width:100%;min-height:44px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:10px;font-size:16px}.fixed-picker-list{display:grid;gap:6px;max-height:48vh;overflow-y:auto;overscroll-behavior:contain;min-height:0}.fixed-picker-option{display:block;width:100%;min-height:46px;padding:10px 12px;text-align:left;white-space:normal;overflow-wrap:anywhere;color:var(--text,#102f50);background:var(--card,#fff);border:1px solid var(--line,#cbd5e1);border-radius:9px;font-size:1rem;font-weight:650;touch-action:manipulation;cursor:pointer}.fixed-picker-option.selected{border-color:#075a9c;background:#075a9c;color:#fff}.fixed-picker-empty{color:var(--text,#102f50);padding:12px 0}.fixed-roster-picker .fixed-picker-close{margin-top:4px}.fixed-scoring-team{display:flex;align-items:center;gap:8px;padding:5px 8px;background:var(--card,#fff);flex:0 0 auto}.fixed-scoring-team label{font-size:.8rem;font-weight:800}.fixed-scoring-team select{flex:1;min-width:0;min-height:32px;padding:4px 8px;border:1px solid var(--line,#cbd5e1);border-radius:8px;font-size:.85rem;font-weight:750}.fixed-team-ranking{margin:10px 0}.fixed-team-result{margin-top:12px}.setup-page .fixed-team-mode{grid-template-columns:1fr;margin:8px 0 14px}.setup-page .fixed-team-mode .distance-mode-btn{width:100%;white-space:normal!important}.fixed-team-name{display:block;margin:8px 0 12px}.fixed-team-names{display:grid;gap:10px}.setup-page .fixed-team-name input,.setup-page .fixed-team-names input{width:100%;border:1px solid #cbd5e1!important;border-radius:12px!important;box-shadow:none!important;padding:8px 12px;font-size:1rem;font-weight:500}.setup-page .fixed-team-name input:focus,.setup-page .fixed-team-names input:focus{outline:2px solid #0d6efd;outline-offset:1px}.fixed-team-hint{font-size:.86rem;margin:10px 0}.fixed-team-distances{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0}.fixed-team-distances label{overflow-wrap:anywhere}.fixed-team-preview{margin-top:12px}.fixed-team-nav{grid-template-columns:1fr 1fr!important}.fixed-team-table th,.fixed-team-table td{padding:7px 5px;text-align:center;white-space:normal}.fixed-team-total{display:flex;flex-direction:column;align-items:center;gap:5px;margin:16px 0}.fixed-team-total strong{font-size:1.25rem}.fixed-team-actions{display:grid;gap:8px;margin-top:12px}#fixedTaamPreset{margin:8px 0}';style.textContent+=`
.fixed-roster-nav{grid-template-columns:repeat(3,minmax(0,1fr))!important}.fixed-team-table-wrap{width:100%;overflow-x:auto;margin:12px 0 0}.fixed-team-table{width:100%;border-collapse:separate;border-spacing:0;font-size:.76rem;table-layout:auto}.fixed-team-table th,.fixed-team-table td{padding:8px 5px;text-align:center;overflow-wrap:anywhere;border-right:1px solid var(--line,#d1d5db);border-bottom:1px solid var(--line,#d1d5db)}.fixed-team-table tr>:first-child{border-left:1px solid var(--line,#d1d5db)}.fixed-team-table thead th{background:#0b2f50;color:#fff;border-top:1px solid var(--line,#d1d5db);font-weight:900}.fixed-team-table thead th:first-child{border-radius:7px 0 0 0}.fixed-team-table thead th:last-child{border-radius:0 7px 0 0}.fixed-team-table tbody tr:nth-child(even){background:#f8fafc}.fixed-team-table tfoot td{background:#eaf0f6;color:#0b2f50;font-weight:900}.fixed-team-table td{white-space:nowrap}.fixed-team-ranking td:nth-child(2){white-space:normal}.fixed-team-ranking-wide th{white-space:nowrap}.fixed-team-ranking-wide td:nth-child(2){min-width:72px}.fixed-team-result .result-archer-total{grid-template-columns:minmax(0,1.35fr) minmax(0,.8fr) minmax(0,.8fr) minmax(0,1fr) minmax(0,1.1fr);gap:4px;overflow:visible}.fixed-team-result .result-archer-total span{overflow-wrap:anywhere}.fixed-team-actions.result-actions{grid-template-columns:1fr}.fixed-team-actions.result-actions .btn{width:100%}.fixed-team-rounds th{white-space:normal;min-width:0}.fixed-team-rounds th:first-child,.fixed-team-rounds th:last-child{white-space:nowrap}.fixed-team-arrows{min-width:240px}.fixed-team-arrows th{white-space:nowrap}.fixed-team-ranking{margin:0}.fixed-team-heading{color:var(--navy);font-size:1.18rem;margin:4px 0 10px;overflow-wrap:anywhere}.fixed-team-print .fixed-team-meta-wide{flex-basis:100%}.fixed-team-max b{display:block;margin-bottom:3px}.fixed-team-summary-meta{flex-wrap:wrap;gap:8px}.fixed-team-result .result-archer{margin-top:18px;padding-top:15px}.fixed-team-total{text-align:center}.fixed-team-total span{font-size:.85rem}.dark .fixed-team-table tbody tr:nth-child(even){background:#243449}.dark .fixed-team-table tfoot td{background:#243449;color:#fff}.dark .fixed-team-table{background:var(--card,#182334)}.dark .fixed-team-print .result-meta span{color:var(--text,#e5e7eb)}
`;document.head.appendChild(style);
})();
