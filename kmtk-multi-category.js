/* KMTK category batches: independent, existing score engines with one saved session. */
(function(){
  'use strict';
  const clone=x=>JSON.parse(JSON.stringify(x));
  const bm=()=>String(window.getScoreboardLanguage?.()||localStorage.getItem('scoreboard_language_v11')).toLowerCase()==='bm';
  const t=(en,ms)=>bm()?ms:en;
  const labels={adultIndividual:'KMTK Individu Dewasa',youthIndividual:'KMTK Individu Remaja/Cilik',adultTeam:'KMTK Berpasukan Dewasa',youthTeam:'KMTK Berpasukan Remaja/Cilik'};
  const age={B17:30,B15:25,B12:20};
  const isTeam=k=>k.endsWith('Team'), isYouth=k=>k.startsWith('youth');
  // Store a stable age+gender key for each youth category. Age alone still
  // resolves the shooting distance, and existing R236 age-only records remain
  // readable without guessing anyone's gender or rewriting their scores.
  const youthSex=['Lelaki','Perempuan','Campuran'];
  const categories=k=>isYouth(k)?Object.keys(age).flatMap(a=>youthSex.map(sex=>a+' '+sex)):['Lelaki','Wanita','Campuran'];
  const ageFor=c=>String(c||'').match(/^(B17|B15|B12)(?: (?:Lelaki|Perempuan|Campuran))?$/)?.[1]||null;
  const categoryLabel=c=>{
    if(c==='Lelaki')return t('Men','Lelaki');
    if(c==='Wanita')return t('Women','Wanita');
    if(c==='Campuran')return t('Mixed','Campuran');
    const a=ageFor(c);
    if(a)return window.kmtkAgeCode(a)+(c===a?'':' '+(c.endsWith('Campuran')?t('Mixed','Campuran'):c.endsWith('Lelaki')?t('Boys','Lelaki'):t('Girls','Perempuan')));
    return c;
  };
  window.kmtkCategoryLabel=categoryLabel;
  const categoryDistance=(kind,c)=>isYouth(kind)?age[ageFor(c)]+'m':isTeam(kind)?'30m/40m/50m':'50m/40m/30m';
  const labelFor=(kind,c)=>categoryLabel(c)+' · '+categoryDistance(kind,c);
  const fmt=s=>s.arrows+'A × '+s.ends+'E × '+s.rounds+'R';
  const alertUser=m=>typeof scoreboardAlert==='function'?scoreboardAlert(m):alert(m);
  const confirmUser=m=>typeof scoreboardConfirm==='function'?scoreboardConfirm(m):Promise.resolve(confirm(m));
  const canonical=n=>S.archers.find(a=>a.toLowerCase()===n.toLowerCase())||n;
  const maxCount=20;
  let draft=null,batch=null,choice=null;
  const member=h=>h?.kmtkGroup?.version===1;
  const activeBatch=()=>batch&&member(S.session)&&S.session.kmtkGroup.id===batch.id;
  const matches=(h,id)=>member(h)&&h.kmtkGroup.id===id;
  const historyGroup=h=>S.history.map((record,index)=>({record,index})).filter(x=>matches(x.record,h.kmtkGroup.id)).sort((a,b)=>a.record.kmtkGroup.order-b.record.kmtkGroup.order);
  const complete=h=>!!h?.archers?.length&&h.archers.every(a=>a.retired||Array.from({length:h.setup.rounds},(_,r)=>Array.from({length:endsForRound(r+1,h.setup)},(_,e)=>!!a.locked?.[r]?.[e]).every(Boolean)).every(Boolean));
  const progress=h=>{
    const total=h.archers.filter(a=>!a.retired).length*Array.from({length:h.setup.rounds},(_,r)=>endsForRound(r+1,h.setup)).reduce((a,b)=>a+b,0);
    const done=h.archers.filter(a=>!a.retired).reduce((n,a)=>n+a.locked.flat().filter(Boolean).length,0);
    return {done,total};
  };
  const allComplete=()=>batch?.sessions.every(complete);
  const resetEdit=()=>{editMode=false;editEnd=null;editDirty=false;selectedScoreCell=null;lastScoringArcherIndex=null;lastScoringEnd=null;};
  const titleFor=(kind,c)=> (isTeam(kind)?'Archery Team Practice Results':'Archery Detailed Results')+' — '+categoryLabel(c);
  const pool=()=>[...new Set([...S.active,...S.archers])];

  // Team mode offers category checkboxes; personal practice applies the age-specific preset directly. The roster is entered
  // per category instead of distributing names automatically or guessing sex/age.
  window.chooseKmtkPreset=function(kind,selectedAge){
    if(!labels[kind])return;
    if(getUnfinished()?.session)return alertUser(t('Resume or discard the unfinished session first.','Sambung atau batalkan sesi belum selesai dahulu.'));
    if(!draft&&S.setup.mode==='personal'){
      if(!isTeam(kind))applyKmtkPreset(kind,isYouth(kind)?ageFor(selectedAge):null);
      return;
    }
    if(document.getElementById('kmtkCategoryDialog'))return;
    syncSetup();
    choice={kind,selected:new Set(draft?.kind===kind?draft.rosters.map(r=>r.category):[]),fromDraft:!!draft};
    const overlay=document.createElement('div');overlay.id='kmtkCategoryDialog';overlay.className='modal-overlay';
    overlay.innerHTML='<div class="modal-card kmtk-multi-modal"><h3>'+esc(labels[kind])+'</h3><p>'+t('Select one or more categories','Pilih satu atau lebih kategori')+'</p><div class="kmtk-choice-list'+(isYouth(kind)?' kmtk-youth-choice':'')+'">'+categories(kind).map(c=>'<label'+(c.endsWith('Campuran')?' class="kmtk-mixed-choice"':'')+'><input type="checkbox" '+(choice.selected.has(c)?'checked':'')+' onchange="kmtkToggleCategory(\''+c+'\',this.checked)"><span><b>'+esc(categoryLabel(c))+'</b><small>'+categoryDistance(kind,c)+'</small></span></label>').join('')+'</div><div class="modal-actions"><button class="btn primary" onclick="kmtkConfirmCategories()">'+t('CONTINUE','TERUSKAN')+'</button><button class="btn soft" onclick="closeModal(\'kmtkCategoryDialog\')">'+t('CANCEL','BATAL')+'</button></div></div>';
    document.body.appendChild(overlay);
  };
  window.kmtkToggleCategory=(c,on)=>{if(choice&&categories(choice.kind).includes(c)){if(on)choice.selected.add(c);else choice.selected.delete(c);}};
  window.kmtkConfirmCategories=async function(){
    if(!choice?.selected.size)return alertUser(t('Select at least one category.','Pilih sekurang-kurangnya satu kategori.'));
    const {kind,selected}=choice,old=draft?.kind===kind?draft:null;
    if(old?.rosters.some(r=>!selected.has(r.category)&&(r.names.some(Boolean)||r.teams.some(Boolean)))&&!await confirmUser(t('Remove the unselected categories and their entered names?','Buang kategori yang tidak dipilih dan nama yang telah dimasukkan?')))return;
    const chosen=categories(kind).filter(c=>selected.has(c));
    draft={kind,timer:old?.timer??true,rosters:chosen.map(c=>old?.rosters.find(r=>r.category===c)||{category:c,names:Array(isTeam(kind)?3:1).fill(''),teams:isTeam(kind)?['']:[]})};
    closeModal('kmtkCategoryDialog');choice=null;renderRoster();
  };
  const nameInput=(i,j,caption,value)=>'<label class="kmtk-roster-label" for="kmtkName'+i+'_'+j+'">'+esc(caption)+'</label><div class="kmtk-name-entry"><input id="kmtkName'+i+'_'+j+'" value="'+esc(value)+'" placeholder="'+t('Enter archer name','Masukkan nama pemanah')+'" oninput="kmtkSetName('+i+','+j+',this.value)" autocomplete="off"><button type="button" aria-label="'+t('Choose archer','Pilih pemanah')+'" onclick="kmtkOpenNamePicker('+i+','+j+')"><span aria-hidden="true">▼</span></button></div>';
  function renderRoster(){
    if(!draft)return setup();
    const team=isTeam(draft.kind);
    page('<div class="setup-page kmtk-multi-setup"><div class="setup-header page-main-header page-head-blue"><h1>'+t('PRACTICE SETUP','TETAPAN LATIHAN')+'</h1><button class="btn page-header-back" onclick="kmtkCancelRoster()">‹ '+t('Back','Kembali')+'</button></div><section class="setup-card"><div class="section">KMTK 2027</div><button class="btn full kmtk-batch-selected" onclick="chooseKmtkPreset(\''+draft.kind+'\')"><b>'+esc(labels[draft.kind])+'</b><small>'+draft.rosters.map(r=>esc(categoryLabel(r.category))).join(' / ')+'</small></button><button class="btn soft full" onclick="chooseKmtkPreset(\''+draft.kind+'\')">'+t('CHANGE CATEGORIES','TUKAR KATEGORI')+'</button>'+(draft.rosters.length===1?'<button class="btn soft full" onclick="kmtkStandardSetup()">'+t('USE STANDARD SETUP','GUNA TETAPAN STANDARD')+'</button>':'')+'</section>'+
      draft.rosters.map((r,i)=>{
        const s=kmtkSettings(draft.kind,isYouth(draft.kind)?ageFor(r.category):null),count=team?r.teams.length:r.names.length;
        const countControl='<div class="kmtk-count"><button type="button" onclick="kmtkChangeCount('+i+',-1)" '+(count===1?'disabled':'')+'>−</button><strong>'+count+'</strong><button type="button" onclick="kmtkChangeCount('+i+',1)" '+(count===maxCount?'disabled':'')+'>+</button></div>';
        return '<section class="setup-card kmtk-roster-card"><div class="section kmtk-section-highlight">'+esc(categoryLabel(r.category))+'</div><p class="kmtk-roster-format">'+categoryDistance(draft.kind,r.category)+' • 80cm • '+fmt(s)+' • 5-1</p><label class="field-label">'+(team?t('Number of Teams','Bilangan Pasukan'):t('Number of Archers','Bilangan Pemanah'))+'</label>'+countControl+
          (team?r.teams.map((n,j)=>'<div class="kmtk-team-roster"><h3 class="kmtk-section-highlight">'+t('Team ','Pasukan ')+(j+1)+'</h3><label class="kmtk-roster-label">'+t('Team Name','Nama Pasukan')+'</label><input class="kmtk-team-name" value="'+esc(n)+'" placeholder="'+t('Enter team name','Masukkan nama pasukan')+'" oninput="kmtkSetTeamName('+i+','+j+',this.value)">'+Array.from({length:3},(_,a)=>nameInput(i,3*j+a,t('Archer ','Pemanah ')+(a+1)+' ('+s.fixedArcher.distances[a]+'m)',r.names[3*j+a])).join('')+'</div>').join(''):r.names.map((n,j)=>nameInput(i,j,t('Archer ','Pemanah ')+(j+1),n)).join(''))+'</section>';
      }).join('')+'<section class="setup-card"><label class="kmtk-timer-toggle"><input type="checkbox" '+(draft.timer?'checked':'')+' onchange="kmtkSetTimer(this.checked)"> '+t('Timer','Pemasa')+'</label></section><div class="start-dock"><button class="setup-start" onclick="kmtkStartBatch()">'+t('START SCORING SESSION','MULA SESI PEMARKAHAN')+' ›</button></div></div>','setup');
  }
  window.kmtkSetName=(i,j,v)=>{if(draft?.rosters[i]?.names[j]!==undefined)draft.rosters[i].names[j]=String(v);};
  window.kmtkSetTeamName=(i,j,v)=>{if(draft?.rosters[i]?.teams[j]!==undefined)draft.rosters[i].teams[j]=String(v);};
  window.kmtkSetTimer=v=>{if(draft)draft.timer=!!v;};
  window.kmtkChangeCount=async function(i,delta){
    const r=draft?.rosters[i];if(!r)return;
    const team=isTeam(draft.kind),list=team?r.teams:r.names,count=list.length;
    if(count+delta<1||count+delta>maxCount||Math.abs(delta)!==1)return;
    if(delta<0&&(list[count-1]||(team&&r.names.slice(-3).some(Boolean)))&&!await confirmUser(t('Remove the last entry and its names?','Buang entri terakhir dan namanya?')))return;
    if(delta>0){list.push('');if(team)r.names.push('','','');}else{list.pop();if(team)r.names.splice(-3);}
    preserveNextScrollY=window.scrollY;renderRoster();
  };
  window.kmtkStandardSetup=function(){
    if(draft?.rosters.length!==1)return;
    const {kind,rosters,timer}=draft,r=rosters[0];draft=null;choice=null;
    applyKmtkPreset(kind,isYouth(kind)?ageFor(r.category):null);
    S.setup.kmtkPreset.category=r.category;S.setup.timer=timer;
    if(isTeam(kind)){
      S.setup.fixedArcher.teamCount=r.teams.length;S.setup.fixedArcher.teamName=r.teams[0];S.setup.fixedArcher.teamNames=r.teams;S.setup.fixedArcher.names=r.names;
      S.active=[...new Set([...S.active,...r.names.filter(Boolean)])];
    }else if(r.names.some(Boolean)){S.setup.mode='team';S.active=r.names.filter(Boolean);}
    r.names.filter(Boolean).forEach(registerArcher);setup();
    if(!isTeam(kind)&&S.setup.mode==='personal'&&r.names[0]&&document.getElementById('archerName'))document.getElementById('archerName').value=r.names[0];
  };
  window.kmtkCancelRoster=async function(){
    if(draft?.rosters.some(r=>r.names.some(Boolean)||r.teams.some(Boolean))&&!await confirmUser(t('Return to setup and discard this roster?','Kembali ke tetapan dan buang senarai ini?')))return;
    draft=null;choice=null;setup();
  };
  window.kmtkOpenNamePicker=function(i,j){
    if(draft?.rosters[i]?.names[j]===undefined||document.getElementById('kmtkNamePicker'))return;
    const o=document.createElement('div');o.id='kmtkNamePicker';o.className='modal-overlay';
    const card=document.createElement('div');card.className='modal-card fixed-roster-picker';
    const heading=document.createElement('h3');heading.textContent=t('SELECT ARCHER','PILIH PEMANAH');card.appendChild(heading);
    const list=document.createElement('div');list.className='fixed-picker-list';card.appendChild(list);
    const paint=()=>{
      list.replaceChildren();const names=pool();
      if(!names.length){const empty=document.createElement('p');empty.className='fixed-picker-empty';empty.textContent=t('No saved archers. Close and type a name manually.','Tiada pemanah berdaftar. Tutup dan taip nama secara manual.');list.appendChild(empty);}
      names.forEach(n=>{const b=document.createElement('button');b.type='button';b.className='fixed-picker-option';b.textContent=n;b.onclick=()=>{kmtkSetName(i,j,n);const input=document.getElementById('kmtkName'+i+'_'+j);if(input)input.value=n;o.remove();};list.appendChild(b);});
    };
    paint();
    const cancel=document.createElement('button');cancel.className='btn soft full';cancel.textContent=t('CLOSE','TUTUP');cancel.onclick=()=>o.remove();card.appendChild(cancel);o.appendChild(card);document.body.appendChild(o);
  };

  function syncCurrent(){
    if(!activeBatch())return;
    S.session.setup=clone(S.setup);batch.sessions[batch.active]=S.session;
    const located=batch.sessions.find(h=>h.coords||h.location);
    if(located)batch.sessions.forEach(h=>{h.coords=located.coords||null;h.location=located.location||'';});
  }
  function select(i){
    batch.active=i;S.session=batch.sessions[i];S.setup=clone(S.session.setup);
    S.active=S.session.archers.map(a=>a.name);S.lanes={...S.session.lanes};S.groups={...S.session.groups};
    if(S.setup.timer){S.timer.shoot=S.setup.fixedArcher?.time||120;put('as_timer',S.timer);}
    resetEdit();
  }
  function persistBatch(){
    syncCurrent();if(!activeBatch()||batch.saved)return;
    const now=new Date().toISOString();batch.sessions.forEach(h=>h.lastSaved=now);
    put('as_unfinished_session',{setup:S.setup,session:S.session,kmtkBatch:batch});
  }
  function captureBatchLocation(b){
    if(!S.gps||!navigator.geolocation)return;
    const update=(coords,place)=>{
      b.sessions.forEach(h=>{h.coords=coords;h.location=place;});
      if(activeBatch()&&batch.id===b.id){batch.sessions.forEach(h=>{h.coords=coords;h.location=place;});persistBatch();}
      else {
        const stored=getUnfinished();
        if(stored?.kmtkBatch?.id===b.id){
          stored.kmtkBatch.sessions.forEach(h=>{h.coords=coords;h.location=place;});stored.session.coords=coords;stored.session.location=place;put('as_unfinished_session',stored);
        }
      }
      const archived=S.history.filter(h=>matches(h,b.id));if(archived.length){archived.forEach(h=>{h.coords=coords;h.location=place;});save();}
    };
    navigator.geolocation.getCurrentPosition(async position=>{
      const lat=position.coords.latitude,lon=position.coords.longitude,coords={lat,lon};
      update(coords,'');
      let place='';try{place=await resolveLocationName(lat,lon);}catch{}
      update(coords,place||lat.toFixed(5)+', '+lon.toFixed(5));
    },()=>{}, {enableHighAccuracy:true,timeout:8000,maximumAge:300000});
  }
  window.kmtkStartBatch=function(){
    if(!draft)return;
    if(getUnfinished()?.session)return alertUser(t('Resume or discard the unfinished session first.','Sambung atau batalkan sesi belum selesai dahulu.'));
    const kind=draft.kind,team=isTeam(kind),rosters=clone(draft.rosters);
    for(const r of rosters){
      r.names=r.names.map(x=>canonical(x.trim()));r.teams=r.teams.map(x=>x.trim());
      if(r.names.some(n=>!n)||new Set(r.names.map(n=>n.toLowerCase())).size!==r.names.length)return alertUser(categoryLabel(r.category)+': '+t('Enter a different name for every archer.','Masukkan nama berlainan bagi setiap pemanah.'));
      if(team&&(r.teams.some(n=>!n)||new Set(r.teams.map(n=>n.toLowerCase())).size!==r.teams.length))return alertUser(categoryLabel(r.category)+': '+t('Enter different team names.','Masukkan nama pasukan yang berlainan.'));
    }
    // Names are unique within a category, but may reappear in different categories.
    // Team labels likewise need only be unique within their own ranking.
    const now=new Date().toISOString(),stamp=Date.now(),id='kmtk-'+stamp+'-'+Math.random().toString(36).slice(2,10);
    const records=rosters.map((r,i)=>{
      const s=kmtkSettings(kind,isYouth(kind)?ageFor(r.category):null);s.mode=team||r.names.length>1?'team':'personal';s.timer=draft.timer;
      s.kmtkPreset.category=r.category;
      if(team)Object.assign(s.fixedArcher,{teamName:r.teams[0],teamNames:r.teams,teamCount:r.teams.length,names:r.names});
      const archers=r.names.map((name,j)=>({name,r:1,e:1,joinedAtRound:1,joinedAtEnd:1,
        scores:Array.from({length:s.rounds},(_,ri)=>Array.from({length:endsForRound(ri+1,s)},()=>Array(s.arrows).fill(''))),
        locked:Array.from({length:s.rounds},(_,ri)=>Array(endsForRound(ri+1,s)).fill(false)),
        ...(team?{fixedDistance:s.fixedArcher.distances[j%3],fixedTeamIndex:Math.floor(j/3)}:{})}));
      return {id:stamp+i,date:now,lastSaved:now,title:titleFor(kind,r.category),idx:0,currentRound:1,currentEnd:1,roundReady:false,location:'',coords:null,setup:s,lanes:{},groups:{},archers,kmtkGroup:{version:1,id,kind,category:r.category,order:i}};
    });
    rosters.flatMap(r=>r.names).forEach(registerArcher);
    batch={version:1,id,kind,active:0,sessions:records,saved:false};
    draft=null;choice=null;select(0);persistBatch();captureBatchLocation(batch);scoring();
  };
  async function switchCategory(i){
    i=Number(i);if(!activeBatch()||!batch.sessions[i])return false;
    if(i!==batch.active){
      if(editMode&&editDirty){alertUser(t('Update the score being edited before switching category.','Kemas kini markah yang sedang diedit sebelum menukar kategori.'));return false;}
      if(window.scoreboardCategoryTimerActive?.()&&!await confirmUser(t('Stop the running timer and switch category?','Hentikan pemasa yang sedang berjalan dan tukar kategori?')))return false;
      window.scoreboardStopCategoryTimer?.();syncCurrent();select(i);persistBatch();
    }
    return true;
  }
  window.kmtkSwitchCategory=async function(i,view='scoring'){
    if(!await switchCategory(i))return;
    if(view==='summary')baseSummary();else scoring();
  };
  const baseSave=saveUnfinished;
  saveUnfinished=function(){return activeBatch()?persistBatch():baseSave.apply(this,arguments);};
  const baseStart=startSession;
  startSession=function(){if(draft)return kmtkStartBatch();if(getUnfinished()?.kmtkBatch)return alertUser(t('Resume or discard the unfinished session first.','Sambung atau batalkan sesi belum selesai dahulu.'));batch=null;return baseStart.apply(this,arguments);};
  const baseResume=resumeUnfinished;
  resumeUnfinished=function(){
    const stored=getUnfinished(),b=stored?.kmtkBatch;
    if(!b||b.version!==1||!b.sessions?.length){batch=null;return baseResume.apply(this,arguments);}
    if(!b.sessions.every(h=>matches(h,b.id)&&h.archers?.length&&h.setup))return alertUser(t('Unable to resume this category session.','Sesi kategori ini tidak dapat disambung.'));
    draft=null;batch=b;select(Math.max(0,Math.min(b.sessions.length-1,Number(b.active)||0)));scoring();
  };
  const oldResumePaused=window.resumePausedSession;
  window.resumePausedSession=function(){return getUnfinished()?.kmtkBatch?resumeUnfinished():oldResumePaused?.apply(this,arguments);};
  const baseUnfinished=unfinishedHTML;
  unfinishedHTML=function(data){
    const b=data?.kmtkBatch;
    if(!b?.sessions?.length)return baseUnfinished.apply(this,arguments);
    return '<section class="unfinished-card"><div class="unfinished-title">⚠ '+t('UNFINISHED SESSION DETECTED','SESI BELUM SELESAI')+'</div><b>'+esc(labels[b.kind]||'KMTK')+'</b><p>'+b.sessions.map(h=>esc(categoryLabel(h.kmtkGroup.category))+' '+progress(h).done+'/'+progress(h).total).join(' • ')+'</p><div class="unfinished-actions"><button class="btn green" onclick="resumeUnfinished()">'+t('RESUME','SAMBUNG')+'</button><button class="btn danger" onclick="discardUnfinished()">'+t('DISCARD','BUANG')+'</button></div></section>';
  };
  const baseSetup=setup;setup=function(){if(draft)return renderRoster();return baseSetup.apply(this,arguments);};
  const baseNew=startPracticeSetup;startPracticeSetup=function(){draft=null;choice=null;if(!S.session)batch=null;return baseNew.apply(this,arguments);};
  const baseHome=home;home=function(){draft=null;choice=null;return baseHome.apply(this,arguments);};
  // Category switch appears even when a category contains just one archer.
  function tabs(){
    return '<div class="kmtk-category-strip'+(batch.sessions.length>3?' kmtk-many-categories':'')+'"><span>'+t('Category','Kategori')+'</span><div>'+batch.sessions.map((h,i)=>'<button class="kmtk-category-tab '+(i===batch.active?'active ':'')+(complete(h)?'done':'')+'" aria-pressed="'+(i===batch.active)+'" onclick="kmtkSwitchCategory('+i+')">'+esc(categoryLabel(h.kmtkGroup.category))+(complete(h)?' ✓':'')+'</button>').join('')+'</div></div>';
  }
  const basePage=page;
  page=function(html,view){
    if(activeBatch()&&view==='scoring')html=html.replace('</header>','</header>'+tabs());
    if(activeBatch()&&view==='summary'&&!html.includes('kmtk-overview'))html=html.replace('</section>','</section><section class="card"><div class="section">'+esc(labelFor(batch.kind,S.session.kmtkGroup.category))+'</div><button class="btn soft full" onclick="summary()">'+t('ALL CATEGORIES','SEMUA KATEGORI')+'</button></section>');
    if(view==='detail'&&member(S.history[viewHistoryIndex])){
      const h=S.history[viewHistoryIndex],others=historyGroup(h);
      const strip='<section class="card kmtk-result-strip"><div class="section">'+esc(labels[h.kmtkGroup.kind]||'KMTK')+'</div><div class="kmtk-result-tabs'+(others.length>3?' kmtk-many-result-tabs':'')+'">'+others.map(x=>'<button class="kmtk-category-tab '+(x.index===viewHistoryIndex?'active':'')+'" onclick="detailedResult('+x.index+')">'+esc(categoryLabel(x.record.kmtkGroup.category))+'</button>').join('')+'</div>'+(others.length>1?'<button class="btn green full" onclick="kmtkExportDialog('+viewHistoryIndex+',\'whatsapp\')">'+t('SHARE SELECTED CATEGORIES','KONGSI KATEGORI DIPILIH')+'</button><button class="btn primary full" onclick="kmtkExportDialog('+viewHistoryIndex+',\'pdf\')">'+t('PRINT SELECTED CATEGORIES','CETAK KATEGORI DIPILIH')+'</button>':'')+'</section>';
      html=html.replace(/(<div class="result-page">[\s\S]*?<div class="top result-top">[\s\S]*?<\/div>)/,'$1'+strip);
    }
    return basePage.call(this,html,view);
  };
  const baseAction=scoreActionHTML;
  scoreActionHTML=function(a,r,e,c,l,rc,sc){
    if(activeBatch()&&sc&&!editMode){
      if(batch.saved)return '<button class="score-main-action finish-session" onclick="kmtkViewSaved()">'+t('VIEW DETAILED RESULT','LIHAT KEPUTUSAN TERPERINCI')+'</button>';
      if(!allComplete())return '<button class="score-main-action finish-session" onclick="kmtkNextCategory()">'+t('CATEGORY COMPLETED · NEXT CATEGORY','KATEGORI SELESAI · KATEGORI SETERUSNYA')+' ›</button>';
    }
    return baseAction.apply(this,arguments);
  };
  window.kmtkNextCategory=()=>{if(activeBatch()){const i=batch.sessions.findIndex(h=>!complete(h));if(i>=0)kmtkSwitchCategory(i);}};
  function groupSummaryHTML(h,i){
    const team=!!h.setup.fixedArcher,rows=team?fixedTeamResults(h).sort((a,b)=>(Number(a.rank)||Infinity)-(Number(b.rank)||Infinity)).map(x=>[x.rank,x.name,x.total,x.maximum]):historyRanking(h).map((x,j)=>[archerRankLabel(x.archer,j),x.archer.name,x.metrics.total,x.metrics.max||x.metrics.maximum||h.setup.arrows*5*Array.from({length:h.setup.rounds},(_,ri)=>endsForRound(ri+1,h.setup)).reduce((a,b)=>a+b,0)]);
    const p=progress(h);
    return '<section class="card"><div class="section">'+esc(labelFor(h.kmtkGroup.kind,h.kmtkGroup.category))+'</div><p>'+p.done+'/'+p.total+' '+t('score rows submitted','baris markah dihantar')+(complete(h)?' ✓':'')+'</p><div class="responsive-scroll"><table class="summary-table live-summary-table"><thead><tr><th>'+t('Rank','Kedudukan')+'</th><th>'+ (team?t('Team','Pasukan'):t('Archer','Pemanah'))+'</th><th>'+t('Points','Mata')+'</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+x[0]+'</td><td><b>'+esc(x[1])+'</b></td><td>'+x[2]+' / '+x[3]+'</td></tr>').join('')+'</tbody></table></div><button class="btn soft full kmtk-category-summary-button" onclick="kmtkSwitchCategory('+i+',\'summary\')">'+t('VIEW CATEGORY SUMMARY','LIHAT RINGKASAN KATEGORI')+'</button></section>';
  }
  const baseSummary=summary;
  summary=function(){
    if(!activeBatch())return baseSummary.apply(this,arguments);
    syncCurrent();page(head(t('LIVE SUMMARY','RINGKASAN LANGSUNG'))+'<section class="card kmtk-overview"><div class="section">'+esc(labels[batch.kind])+'</div><b>'+batch.sessions.filter(complete).length+'/'+batch.sessions.length+' '+t('categories completed','kategori selesai')+'</b></section>'+batch.sessions.map(groupSummaryHTML).join('')+'<button class="btn primary full" onclick="scoring()">'+t('BACK TO SCORING','KEMBALI KE PEMARKAHAN')+'</button>','summary');
  };
  // Finished categories are not archived individually until the whole batch is finished.
  const baseFinish=finishSession;
  finishSession=async function(){
    if(!activeBatch())return baseFinish.apply(this,arguments);
    if(batch.saved)return kmtkViewSaved();
    if(!allComplete())return alertUser(t('Complete all categories before finishing the session.','Lengkapkan semua kategori sebelum menamatkan sesi.'));
    if(!await confirmUser(t('Finish and save all categories?','Tamatkan dan simpan semua kategori?')))return;
    syncCurrent();const ended=new Date().toISOString();
    const archived=batch.sessions.map(h=>({...clone(h),completedAt:ended}));
    S.history.unshift(...archived);save();batch.saved=true;batch.sessions.forEach(h=>h.savedToHistory=true);
    clearUnfinished();resetEdit();kmtkViewSaved();
  };
  window.kmtkViewSaved=function(){
    if(!activeBatch())return;
    const i=S.history.findIndex(h=>h.id===S.session.id&&matches(h,batch.id));if(i>=0)detailedResult(i,'scoring');
  };
  const oldShowExit=showExitDialog;
  showExitDialog=function(){
    if(!activeBatch()||batch.saved)return oldShowExit.apply(this,arguments);
    if(document.getElementById('exitDialog'))return;
    const o=document.createElement('div');o.id='exitDialog';o.className='modal-overlay';o.innerHTML='<div class="modal-card"><h3>'+t('Leave Scoring?','Keluar dari pemarkahan?')+'</h3><p>'+t('Save or discard all categories in this session.','Simpan atau buang semua kategori dalam sesi ini.')+'</p><div class="modal-actions"><button class="btn green" onclick="saveAndExit()">'+t('SAVE & EXIT','SIMPAN & KELUAR')+'</button><button class="btn danger" onclick="discardAndExit()">'+t('DISCARD & EXIT','BUANG & KELUAR')+'</button><button class="btn soft" onclick="closeExitDialog()">'+t('CANCEL','BATAL')+'</button></div></div>';document.body.appendChild(o);
  };
  function leave(toHome=false){window.scoreboardStopCategoryTimer?.();closeExitDialog();closeModal('discardSessionDialog');batch=null;draft=null;S.session=null;S.setup=clone(DEFAULT_SETUP);S.active=[];S.lanes={};S.groups={};resetEdit();if(toHome)home();else setup();}
  const baseExit=saveAndExit;saveAndExit=function(){if(!activeBatch())return baseExit.apply(this,arguments);if(editMode&&editDirty)return alertUser(t('Update the edited score before leaving.','Kemas kini markah yang diedit sebelum keluar.'));persistBatch();leave(true);};
  const oldPause=window.pauseScoringSession;window.pauseScoringSession=function(){if(!activeBatch())return oldPause?.apply(this,arguments);return saveAndExit();};
  const baseDiscard=confirmDiscardAndExit;confirmDiscardAndExit=function(){if(!activeBatch())return baseDiscard.apply(this,arguments);clearUnfinished();leave();};
  const oldExitSaved=window.exitSavedSession;window.exitSavedSession=function(){if(activeBatch()){window.scoreboardStopCategoryTimer?.();batch=null;}return oldExitSaved?.apply(this,arguments);};

  // Category-aware late-entry footer for individual sessions.
  // Existing participants remain available through scoring tabs; trio rosters stay intact.
  const baseNav=bottomNavHTML;
  bottomNavHTML=function(){
    if(!activeBatch())return baseNav.apply(this,arguments);
    const round=S.setup.fixedArcher?'':'<button onclick="kmtkRoundPicker()"><span class="nav-icon nav-emoji">🔄</span><small>'+t('Rounds','Round')+'</small></button>';
    const archer=batch.saved?'':'<button onclick="kmtkManageArchers()"><span class="nav-icon nav-archer">♙</span><small>'+t('Archer','Pemanah')+'</small></button>';
    return '<nav class="score-bottom-nav compact-bottom-nav kmtk-batch-nav '+(round?(archer?'four':'three'):(archer?'three':'two'))+'"><button onclick="showExitDialog()"><span class="nav-icon nav-back">‹</span><small>'+t('Back','Kembali')+'</small></button>'+archer+round+'<button onclick="summary()"><span class="nav-icon nav-emoji">📊</span><small>'+t('Live Summary','Ringkasan Langsung')+'</small></button></nav>';
  };
  function archerPickerCard(content){
    if(!activeBatch())return;
    let o=document.getElementById('kmtkScoringArcherDialog');
    if(!o){o=document.createElement('div');o.id='kmtkScoringArcherDialog';o.className='modal-overlay';document.body.appendChild(o);}
    o.innerHTML='<div class="modal-card kmtk-multi-modal">'+content+'</div>';
  }
  const pickerClose=()=>'<button class="btn soft full" onclick="closeModal(\'kmtkScoringArcherDialog\')">'+t('CLOSE','TUTUP')+'</button>';
  const pickerBack=()=>'<button class="btn soft full" onclick="kmtkScoringArcherPicker()">‹ '+t('CATEGORIES','KATEGORI')+'</button>';
  window.kmtkAddCurrentArcher=()=>{if(activeBatch())kmtkAddScoringArcherForm(batch.active);};
  window.kmtkManageArchers=function(){
    if(!activeBatch()||batch.saved)return;
    if(batch.sessions.length===1)return manageSessionArchers();
    archerPickerCard('<h3>'+t('SELECT CATEGORY','PILIH KATEGORI')+'</h3><div class="kmtk-choice-list">'+batch.sessions.map((h,i)=>'<button class="btn '+(i===batch.active?'primary':'soft')+'" onclick="kmtkManageCategory('+i+')">'+esc(categoryLabel(h.kmtkGroup.category))+' · '+categoryDistance(batch.kind,h.kmtkGroup.category)+'</button>').join('')+'</div>'+pickerClose());
  };
  window.kmtkManageCategory=async function(i){
    if(!await switchCategory(i)||batch.saved)return;
    closeModal('kmtkScoringArcherDialog');scoring();manageSessionArchers();
  };
  window.kmtkScoringArcherPicker=function(){
    if(!activeBatch()||S.setup.fixedArcher||batch.saved)return;
    if(batch.sessions.length===1)return kmtkAddScoringArcherForm(0);
    archerPickerCard('<h3>'+t('SELECT CATEGORY','PILIH KATEGORI')+'</h3><div class="kmtk-choice-list">'+batch.sessions.map((h,i)=>'<button class="btn '+(i===batch.active?'primary':'soft')+'" onclick="kmtkScoringArcherCategory('+i+')">'+esc(categoryLabel(h.kmtkGroup.category))+' · '+categoryDistance(batch.kind,h.kmtkGroup.category)+'</button>').join('')+'</div>'+pickerClose());
  };
  window.kmtkScoringArcherCategory=function(i){return kmtkAddScoringArcherForm(i);};
  function canChangeArcher(){
    if(!activeBatch())return false;
    if(editMode&&editDirty){alertUser(t('Update the edited score before switching archer.','Kemas kini markah yang diedit sebelum menukar pemanah.'));return false;}
    return true;
  }
  window.kmtkAddScoringArcherForm=function(i){
    const h=activeBatch()&&batch.sessions[i];if(!h||h.setup.fixedArcher||batch.saved)return;
    if(h.archers.length>=maxCount)return alertUser(t('Maximum 20 archers per category.','Maksimum 20 pemanah bagi setiap kategori.'));
    const available=pool().filter(n=>!h.archers.some(a=>a.name.toLowerCase()===n.toLowerCase()));
    archerPickerCard('<h3>'+t('ADD ARCHER','TAMBAH PEMANAH')+'</h3><p>'+esc(labelFor(batch.kind,h.kmtkGroup.category))+'</p><p>'+t('New archers start from Round 1, End 1.','Pemanah baharu bermula pada Round 1, End 1.')+'</p><label class="modal-field-label" for="kmtkExistingArcher">'+t('Select Registered Archer','Pilih Pemanah Berdaftar')+'</label><select id="kmtkExistingArcher"><option value="">'+t('-- Select Archer --','-- Pilih Pemanah --')+'</option>'+available.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('')+'</select><label class="modal-field-label" for="kmtkNewArchers">'+t('Or Add New Archer(s)','Atau Tambah Pemanah Baharu')+'</label><textarea id="kmtkNewArchers" rows="3" placeholder="Ali, Abu, Ahmad"></textarea><small>'+t('Separate names with commas.','Pisahkan nama dengan koma.')+'</small><div class="modal-actions"><button class="btn green" onclick="kmtkAddScoringArchers('+i+')">'+t('ADD ARCHER','TAMBAH PEMANAH')+'</button>'+(batch.sessions.length>1?pickerBack():'')+pickerClose()+'</div>');
  };
  window.kmtkAddScoringArchers=async function(i){
    const h=activeBatch()&&batch.sessions[i];if(!h||h.setup.fixedArcher||batch.saved||!canChangeArcher())return;
    const names=[document.getElementById('kmtkExistingArcher')?.value||'',...(document.getElementById('kmtkNewArchers')?.value||'').split(',')].map(n=>canonical(n.trim())).filter(Boolean);
    const unique=names.filter((n,j)=>names.findIndex(x=>x.toLowerCase()===n.toLowerCase())===j&&!h.archers.some(a=>a.name.toLowerCase()===n.toLowerCase()));
    if(!unique.length)return alertUser(t('Select or enter at least one new archer.','Pilih atau masukkan sekurang-kurangnya seorang pemanah baharu.'));
    if(h.archers.length+unique.length>maxCount)return alertUser(t('Maximum 20 archers per category.','Maksimum 20 pemanah bagi setiap kategori.'));
    if(!await switchCategory(i))return;
    if(S.session!==h||batch.saved||h.archers.length+unique.length>maxCount||unique.some(n=>h.archers.some(a=>a.name.toLowerCase()===n.toLowerCase())))return;
    const joinedAtRound=currentRoundNo(),joinedAtEnd=currentEndNo(),first=S.session.archers.length;
    unique.forEach(name=>{registerArcher(name);S.session.archers.push({name,r:1,e:1,joinedAtRound,joinedAtEnd,scores:makeScoreArray(),locked:makeLockArray()});});
    S.setup.mode='team';S.active=S.session.archers.map(a=>a.name);S.session.roundReady=false;
    closeModal('kmtkScoringArcherDialog');selectArcher(first);
  };
  window.kmtkRoundPicker=function(){
    if(!activeBatch()||S.setup.fixedArcher||document.getElementById('manageRoundsDialog'))return;
    const o=document.createElement('div');o.id='manageRoundsDialog';o.className='modal-overlay';
    o.innerHTML='<div class="modal-card"><h3>'+t('SELECT ROUND','PILIH ROUND')+'</h3><div class="kmtk-choice-list">'+Array.from({length:S.setup.rounds},(_,i)=>'<button class="btn '+(i+1===currentRoundNo()?'primary':allArchersRoundComplete(i+1)?'green':'soft')+'" onclick="selectRound('+(i+1)+')">ROUND '+(i+1)+(S.setup.distanceMode==='multiple'?' · '+S.setup.multi.roundDistances[i]+'m':'')+'</button>').join('')+'</div><button class="btn soft full" onclick="closeModal(\'manageRoundsDialog\')">'+t('CLOSE','TUTUP')+'</button></div>';document.body.appendChild(o);
  };
  // A grouped card in Practice History still uses ordinary category records,
  // so Profiles, backup/restore, old datasets and Excel continue to work.
  window.kmtkHistoryCard=function(h,index){
    const g=historyGroup(h),dt=shortDateTime(h.completedAt||h.date),checked=g.every(x=>historySelected.has(x.index));
    const names=g.map(x=>categoryLabel(x.record.kmtkGroup.category)).join(' / '),archerCount=g.reduce((n,x)=>n+x.record.archers.length,0);
    // The first category is the stable note owner, even when another category is filtered in.
    const owner=g[0]||{record:h,index};
    const {action,row}=historyNoteMarkup(owner.record.note,'editHistoryNote('+owner.index+')');
    return '<section class="card history-item history-wide-title kmtk-history-item '+(checked?'selected':'')+'"><label class="history-select"><input type="checkbox" '+(checked?'checked':'')+' onchange="kmtkSelectHistory('+index+',this.checked)"></label><div class="history-open" role="button" tabindex="0" onclick="detailedResult('+index+',\'history\')" onkeydown="if(event.key===\'Enter\')detailedResult('+index+',\'history\')"><div class="history-date"><b>'+esc(dt.date)+'</b><span>'+esc(dt.day+' • '+dt.time)+'</span></div><div class="history-format"><b>'+esc(labels[h.kmtkGroup.kind]||'KMTK')+'</b><span>'+esc(names)+'</span></div><div class="history-result"><b>'+g.length+' '+t(g.length===1?'category':'categories','kategori')+' • '+archerCount+' '+t(archerCount===1?'archer':'archers','pemanah')+'</b></div>'+action+row+'</div></section>';
  };
  window.kmtkSelectHistory=function(index,checked){
    const h=S.history[index];if(!member(h))return;
    historyGroup(h).forEach(x=>checked?historySelected.add(x.index):historySelected.delete(x.index));historyPage();
  };
  window.kmtkHistorySelectionCount=()=>new Set([...historySelected].map(i=>member(S.history[i])?S.history[i].kmtkGroup.id:'single-'+i)).size;
  // Combined exports reuse the normal individual/team PDF renderers (including
  // their print-safe tables and accuracy breakdown), one section per category.
  window.kmtkExportDialog=function(index,kind){
    const h=S.history[index];if(!member(h))return;
    document.getElementById('kmtkExportDialog')?.remove();
    const o=document.createElement('div');o.id='kmtkExportDialog';o.className='modal-overlay';o.innerHTML='<div class="modal-card kmtk-multi-modal"><h3>'+ (kind==='pdf'?t('PRINT / SAVE PDF','CETAK / SIMPAN PDF'):t('SHARE TO WHATSAPP','KONGSI KE WHATSAPP'))+'</h3><p>'+t('Select categories to include','Pilih kategori untuk disertakan')+'</p><div class="kmtk-choice-list'+(isYouth(h.kmtkGroup.kind)?' kmtk-youth-choice':'')+'">'+historyGroup(h).map(x=>'<label><input type="checkbox" data-kmtk-export="'+x.index+'" checked> '+esc(labelFor(h.kmtkGroup.kind,x.record.kmtkGroup.category))+'</label>').join('')+'</div>'+(kind==='pdf'?'<label class="kmtk-timer-toggle"><input type="checkbox" id="kmtkExportBreakdown" checked> '+t('Accuracy & Point Breakdown','Ketepatan & Pecahan Mata')+'</label>':'')+'<div class="modal-actions"><button class="btn '+(kind==='pdf'?'primary':'green')+'" onclick="kmtkRunExport(\''+kind+'\')">'+t('CONTINUE','TERUSKAN')+'</button><button class="btn soft" onclick="closeModal(\'kmtkExportDialog\')">'+t('CANCEL','BATAL')+'</button></div></div>';document.body.appendChild(o);
  };
  function shareText(records){
    const first=records[0],dt=shortDateTime(first.completedAt||first.date),rule='--------------------------------------------------';
    const lines=['🎯 *'+(labels[first.kmtkGroup.kind]||'KMTK')+'*','*'+dt.date.replace(/\//g,'-')+'* | '+dt.day+' | '+dt.time,rule];
    records.forEach(h=>{
      const s=h.setup;lines.push('', '*'+labelFor(h.kmtkGroup.kind,h.kmtkGroup.category)+'*',s.target+'cm | '+s.matrix+' | '+fmt(s));
      if(s.fixedArcher){
        fixedTeamResults(h).sort((a,b)=>(Number(a.rank)||Infinity)-(Number(b.rank)||Infinity)).forEach(team=>{
          lines.push('',team.rank+'. *'+team.name+'*');
          team.archers.forEach((a,i)=>lines.push(a.name+' ('+(a.fixedDistance||s.fixedArcher.distances[i])+'m): '+historyMetrics(a,s).total+' pts'));
          lines.push('*Team score: '+team.total+'/'+team.maximum+' pts*');
        });
      }else{
        const maximum=s.arrows*5*Array.from({length:s.rounds},(_,r)=>endsForRound(r+1,s)).reduce((a,b)=>a+b,0);
        historyRanking(h).forEach((x,i)=>{const m=x.metrics,a=x.archer;lines.push('',archerRankLabel(a,i)+'. *'+a.name+'*: '+m.total+'/'+maximum+' pts','    └ '+a.scores.map((r,j)=>'R'+(j+1)+(s.distanceMode==='multiple'?' '+s.multi.roundDistances[j]+'m':'')+': '+retiredRoundDisplay(a,j+1,r.flat().reduce((n,v)=>n+scoreValue(v),0))).join(', ')+' | 5:'+scoreCountFor(a,'5')+' | 4:'+scoreCountFor(a,'4')+' | Avg:'+m.avg.toFixed(2)+' | Score: '+m.score.toFixed(1)+'%');});
      }
    });
    lines.push('',rule,'App: Scoreboard');if(first.location)lines.push('Loc: '+first.location);return lines.join('\n');
  }
  window.kmtkRunExport=function(kind){
    const indexes=[...document.querySelectorAll('#kmtkExportDialog [data-kmtk-export]:checked')].map(e=>Number(e.dataset.kmtkExport));
    const records=indexes.map(i=>S.history[i]).filter(member);if(!records.length)return alertUser(t('Select at least one category.','Pilih sekurang-kurangnya satu kategori.'));
    const breakdown=document.getElementById('kmtkExportBreakdown')?.checked!==false;closeModal('kmtkExportDialog');
    if(kind==='pdf')return kmtkPrintCategories(records,breakdown);
    return kmtkShareCategories(records);
  };
  window.kmtkShareCategories=async function(records){
    const first=records[0];if(!first)return;
    if(!first.location&&S.gps&&first.coords?.lat!=null&&first.coords?.lon!=null){
      const popup=window.open('','_blank'),{lat,lon}=first.coords;
      let place='';try{place=await resolveLocationName(lat,lon);}catch{}
      const location=place||Number(lat).toFixed(5)+', '+Number(lon).toFixed(5);
      historyGroup(first).forEach(x=>x.record.location=location);save();
      if(popup&&!popup.closed){popup.location.href='https://wa.me/?text='+encodeURIComponent(shareText(records));return;}
    }
    const a=document.createElement('a');a.href='https://wa.me/?text='+encodeURIComponent(shareText(records));a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove();
  };
  window.kmtkPrintCategories=function(records,breakdown=true){
    if(!records.length)return;
    const o=new Set(['summary','arrowdetails','highest','score','average']);if(breakdown)o.add('breakdown');
    const title=labels[records[0].kmtkGroup.kind]||'KMTK',body=records.map(h=>'<section><h2 class="report-category">'+esc(labelFor(h.kmtkGroup.kind,h.kmtkGroup.category))+'</h2>'+r76Print(h,o,true)+'</section>').join('');
    const w=window.open('','_blank');if(!w)return alertUser(t('Allow pop-ups to print.','Benarkan pop-up untuk mencetak.'));
    w.document.write('<!doctype html><html><head><title>'+esc(title)+'</title><style>'+window.scoreboardReportPrint.css+'.report-category{background:#eaf1f8;color:#0b2f50;padding:8px;break-after:avoid;margin-top:16px}</style></head><body>'+body+'<div class="footer">PWA: SCOREBOARD</div></body></html>');w.document.close();w.focus();setTimeout(()=>w.print(),150);
  };

  if(currentView==='home'&&getUnfinished()?.kmtkBatch&&document.querySelector('.home .home-menu'))home();
  const style=document.createElement('style');style.textContent=`
.kmtk-multi-modal .modal-actions{display:grid;grid-template-columns:1fr;gap:8px}.kmtk-choice-list{display:grid;gap:8px;margin:12px 0}.kmtk-choice-list label{display:flex;align-items:center;gap:12px;border:1px solid var(--line,#cbd5e1);padding:12px;border-radius:10px;text-align:left;cursor:pointer}.kmtk-choice-list input,.kmtk-timer-toggle input{width:20px;height:20px;flex:0 0 20px;accent-color:#075a9c}.kmtk-choice-list label:has(input:checked){border-color:#075a9c;background:#e9f2fb;color:#0b2f50}.kmtk-choice-list small{display:block;margin-top:3px;font-size:.8rem}.kmtk-batch-selected{display:flex!important;flex-direction:column;align-items:flex-start;gap:4px;white-space:normal!important;background:#075a9c!important;color:white!important;text-align:left;margin:8px 0!important}.kmtk-batch-selected b,.kmtk-batch-selected small{color:white!important}.kmtk-multi-setup .setup-header h1{font-size:clamp(17px,4.5vw,24px)}.kmtk-roster-format{font-weight:700;color:var(--text,#102f50);margin:3px 0 12px;font-size:.9rem}.kmtk-count{display:grid;grid-template-columns:52px 1fr 52px;align-items:center;text-align:center;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;margin:0 0 12px}.kmtk-count button{background:#e7eef6;color:#0b2f5b;border:0;min-height:46px;font-size:1.5rem;font-weight:800}.kmtk-count button:disabled{opacity:.45}.kmtk-roster-label{display:block;font-weight:750;margin:10px 0 5px}.kmtk-name-entry{position:relative;display:flex;align-items:center}.kmtk-name-entry input,.kmtk-team-name{width:100%;min-width:0;min-height:46px;border:1px solid var(--line,#cbd5e1)!important;border-radius:11px!important;padding:9px 10px;font-size:16px}.kmtk-name-entry input{padding-right:46px!important}.kmtk-name-entry button{position:absolute;right:1px;top:1px;bottom:1px;width:43px;border:0;border-radius:0 10px 10px 0;background:#e7eef6;color:#0b2f50;font-size:1.4rem;font-weight:850}.kmtk-team-roster{border:1px solid var(--line,#cbd5e1);border-radius:12px;padding:12px;margin:12px 0}.kmtk-team-roster h3{margin:0 0 8px;font-size:1rem}.kmtk-timer-toggle{display:flex;align-items:center;gap:8px;margin:4px 0 8px}.kmtk-category-strip{display:flex;align-items:center;gap:8px;padding:6px;background:var(--card,#fff);flex:0 0 auto;border-bottom:1px solid var(--line,#cbd5e1)}.kmtk-category-strip>span{font-size:.75rem;font-weight:800}.kmtk-category-strip>div,.kmtk-result-tabs{display:flex;flex:1;gap:5px;min-width:0}.kmtk-category-tab{flex:1;min-width:0;border:1px solid #aab8c5;border-radius:9px;background:#edf2f7;color:#0b2f50;font-size:.8rem;font-weight:800;padding:8px 4px;white-space:nowrap}.kmtk-category-tab.done{background:#168151;color:white;border-color:#168151}.kmtk-category-tab.active{background:#075a9c!important;color:white!important;border-color:#075a9c;box-shadow:inset 0 0 0 1px white}.kmtk-result-strip .btn{margin-top:8px}.kmtk-batch-nav.two{grid-template-columns:repeat(2,minmax(0,1fr))!important}.kmtk-batch-nav.three{grid-template-columns:repeat(3,minmax(0,1fr))!important}.kmtk-batch-nav.four{grid-template-columns:repeat(4,minmax(0,1fr))!important}.kmtk-batch-nav small{white-space:normal!important;text-align:center}.kmtk-result-tabs{margin:8px 0}.kmtk-multi-setup{padding-bottom:100px}.kmtk-multi-setup .start-dock{z-index:5}
.setup-page .kmtk-section-highlight{display:block;background:#075a9c;color:#fff!important;border-radius:10px;padding:10px 12px;margin:0 0 12px!important;line-height:1.25;overflow-wrap:anywhere}.kmtk-name-entry button{display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;touch-action:manipulation}.kmtk-name-entry button span{font-size:11px;font-weight:900;line-height:1;pointer-events:none}.kmtk-category-summary-button{margin-top:12px!important}.kmtk-youth-choice{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.kmtk-youth-choice .kmtk-mixed-choice{grid-column:1/-1}.kmtk-youth-choice label{min-width:0;gap:7px;padding:10px 8px;overflow-wrap:anywhere}.kmtk-youth-choice label span{min-width:0}.kmtk-youth-choice label b{font-size:.9rem}.kmtk-multi-modal{max-height:calc(100dvh - 32px);overflow-y:auto;overscroll-behavior:contain}.kmtk-category-tab{white-space:normal;overflow-wrap:anywhere;line-height:1.15;min-height:34px}.kmtk-category-strip.kmtk-many-categories{display:block;padding:5px 6px}.kmtk-many-categories>span{display:block;margin:0 0 4px}.kmtk-many-categories>div,.kmtk-result-tabs.kmtk-many-result-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}.kmtk-many-categories .kmtk-category-tab{font-size:.76rem;padding:6px 3px}.kmtk-many-result-tabs .kmtk-category-tab{padding:8px 5px}@media(max-width:350px){.kmtk-youth-choice label{font-size:.83rem;padding:8px 6px}.kmtk-youth-choice label b{font-size:.83rem}}

`;document.head.appendChild(style);
})();
