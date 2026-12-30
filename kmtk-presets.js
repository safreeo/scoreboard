/* KMTK 2027 official practice presets; separate from user-saved presets. */
(function(){
  'use strict';
  const name={adultIndividual:'KMTK Individu Dewasa',youthIndividual:'KMTK Individu Remaja/Cilik',adultTeam:'KMTK Berpasukan Dewasa',youthTeam:'KMTK Berpasukan Remaja/Cilik'};
  const ageDistances={B17:30,B15:25,B12:20};
  const youth=kind=>kind==='youthIndividual'||kind==='youthTeam';
  const team=kind=>kind==='adultTeam'||kind==='youthTeam';
  const bm=()=>String(window.getScoreboardLanguage?.()||localStorage.getItem('scoreboard_language_v11')).toLowerCase()==='bm';
  const tr=(en,ms)=>bm()?ms:en;
  const clone=x=>JSON.parse(JSON.stringify(x));
  // The built-in KMTK presets and saved Quick Presets share one visual selection.
  // Keep the choice separate from the KMTK scoring marker (saved KMTK formats
  // still need their original tie-break rules).
  let chosenQuick=null;
  const currentQuick=()=>chosenQuick&&S.presets.includes(chosenQuick)?chosenQuick:null;
  const selectedKmtk=kind=>!currentQuick()&&S.setup.kmtkPreset?.kind===kind;
  const matchQuick=presetMatch;
  presetMatch=function(p){
    const selected=currentQuick();
    if(selected)return p===selected&&matchQuick(p);
    if(S.setup.kmtkPreset)return false;
    return p===S.presets.find(candidate=>matchQuick(candidate));
  };
  window.kmtkSettings=function(kind,age){
    if(!Object.prototype.hasOwnProperty.call(name,kind)||youth(kind)&&!Object.prototype.hasOwnProperty.call(ageDistances,age))return null;
    const d=youth(kind)?ageDistances[age]:30, s=clone(DEFAULT_SETUP);
    Object.assign(s,{mode:team(kind)?'team':'personal',practiceType:'target',distance:d,target:80,arrows:kind==='youthTeam'?3:6,matrix:'5-1',timer:true,lane:false,group:false,kmtkPreset:{version:1,kind,category:youth(kind)?age:null}});
    if(kind==='adultIndividual'){
      Object.assign(s,{distance:50,distanceMode:'multiple',rounds:3,ends:5});
      Object.assign(s.multi,{count:3,distances:[50,40,30],roundMode:'one',roundDistances:[50,40,30],roundEnds:[5,5,5],endsByDistance:[5,5,5],endsPerDistance:5,timeEnd:120,timerEnabled:true,oneModeInitialized:true,orders:['desc','desc','desc']});
    }else if(kind==='youthIndividual'){
      Object.assign(s,{distanceMode:'single',rounds:2,ends:6});
    }else{
      Object.assign(s,{distanceMode:'single',rounds:kind==='adultTeam'?5:1,ends:kind==='adultTeam'?1:5});
      s.fixedArcher={version:1,teamName:'',distances:kind==='adultTeam'?[30,40,50]:[d,d,d],time:kind==='adultTeam'?120:180,sharedTimer:kind==='youthTeam'};
    }
    return s;
  };
  window.applyKmtkPreset=function(kind,age){
    const next=kmtkSettings(kind,age);if(!next)return;
    syncSetup();const old=S.setup;
    // Individual formats can be practised by one or multiple archers.
    if(!team(kind))next.mode=old.mode;
    if(old.mode!==next.mode){S.active=[];S.lanes={};S.groups={};}
    else if(next.fixedArcher&&old.fixedArcher){next.fixedArcher.teamName=old.fixedArcher.teamName||'';next.fixedArcher.teamCount=old.fixedArcher.teamCount||1;if(Array.isArray(old.fixedArcher.teamNames))next.fixedArcher.teamNames=[...old.fixedArcher.teamNames];if(Array.isArray(old.fixedArcher.names))next.fixedArcher.names=[...old.fixedArcher.names];}
    chosenQuick=null;S.setup=next;editingPreset=null;savePresetOpen=false;preserveNextScrollY=window.scrollY;setup();
  };
  window.chooseKmtkPreset=function(kind){
    if(!youth(kind)){applyKmtkPreset(kind);return;}
    if(document.getElementById('kmtkCategoryDialog'))return;
    const overlay=document.createElement('div');overlay.id='kmtkCategoryDialog';overlay.className='modal-overlay';
    overlay.innerHTML='<div class="modal-card"><h3>'+esc(name[kind])+'</h3><p>'+tr('Select category','Pilih kategori')+'</p><div class="kmtk-category-buttons">'+Object.entries(ageDistances).map(([age,d])=>'<button type="button" class="btn soft full" data-age="'+age+'">'+age+' · '+d+'m</button>').join('')+'</div><button class="btn soft full" data-cancel>'+tr('Cancel','Batal')+'</button></div>';
    overlay.querySelectorAll('[data-age]').forEach(b=>b.onclick=()=>{const age=b.dataset.age;overlay.remove();applyKmtkPreset(kind,age);});
    overlay.querySelector('[data-cancel]').onclick=()=>overlay.remove();document.body.appendChild(overlay);
  };
  const baseSetup=setup;
  setup=function(){
    baseSetup();const list=document.querySelector('.setup-page .preset-list');
    if(!list||document.getElementById('kmtkPresetGroup'))return;
    const block=document.createElement('div');block.id='kmtkPresetGroup';block.className='kmtk-preset-group';
    const details={adultIndividual:'50m → 40m → 30m • 6A × 5E × 3R',youthIndividual:'B17 / B15 / B12 • 6A × 6E × 2R',adultTeam:'30m → 40m → 50m • 6A × 1E × 5R',youthTeam:'B17 / B15 / B12 • 3A × 5E × 1R'};
    block.innerHTML='<div class="section">KMTK 2027</div>'+Object.keys(name).map(k=>{
      const active=selectedKmtk(k);
      return '<button type="button" class="btn soft full kmtk-preset'+(active?' kmtk-selected':'')+'" aria-pressed="'+active+'" data-kmtk="'+k+'"><b>'+name[k]+'</b><small>'+details[k]+(active&&S.setup.kmtkPreset.category?' • '+S.setup.kmtkPreset.category:'')+'</small></button>';
    }).join('');
    block.querySelectorAll('[data-kmtk]').forEach(b=>b.onclick=()=>chooseKmtkPreset(b.dataset.kmtk));list.insertAdjacentElement('afterend',block);
  };
  const clear=()=>{chosenQuick=null;delete S.setup.kmtkPreset;};
  const oldMode=setMode;setMode=function(mode){if(mode!==S.setup.mode)clear();return oldMode.apply(this,arguments);};
  const oldDistance=setDistanceMode;setDistanceMode=function(){clear();return oldDistance.apply(this,arguments);};
  const oldType=setPracticeType;setPracticeType=function(type){if(type!==S.setup.practiceType)clear();return oldType.apply(this,arguments);};
  const oldPreset=applyPreset;applyPreset=function(i){clear();chosenQuick=S.presets[i]||null;return oldPreset.apply(this,arguments);};
  const oldEdit=editPreset;editPreset=function(i){clear();chosenQuick=S.presets[i]||null;return oldEdit.apply(this,arguments);};
  const oldStart=startSession;startSession=async function(){
    syncSetup();if(S.setup.kmtkPreset?.kind==='youthIndividual'&&S.setup.timer){S.timer.shoot=120;put('as_timer',S.timer);}
    return oldStart.apply(this,arguments);
  };
  // KMTK 6.2.2: total, more 5s, more 4s. A remaining tie is unresolved;
  // the local practice preset is not a formal shoot-off or competition ranking system.
  const count=(a,v)=>(a?.scores||[]).flat(2).filter(x=>String(x)===v).length;
  window.kmtkCompare=(a,b)=>b.metrics.total-a.metrics.total||count(b.archer,'5')-count(a.archer,'5')||count(b.archer,'4')-count(a.archer,'4');
  const cr=currentRanking;currentRanking=function(){const result=cr.apply(this,arguments);return S.session?.setup?.kmtkPreset?result.sort(kmtkCompare):result;};
  const hr=historyRanking;historyRanking=function(h){const result=hr.apply(this,arguments);return h?.setup?.kmtkPreset?result.sort(kmtkCompare):result;};
  // First unfinished team End is the timer key, not the active archer.
  window.kmtkSharedTimerKey=function(s){
    if(!s?.setup?.fixedArcher?.sharedTimer||!s.archers?.length||s.archers.length!==3*(Number(s.setup.fixedArcher.teamCount)||1))return null;
    for(let r=0;r<s.setup.rounds;r++)for(let e=0;e<s.setup.ends;e++)if(s.archers.some(a=>!a.locked?.[r]?.[e]))return s.id+':'+r+':'+e;
    return null;
  };
  const style=document.createElement('style');style.textContent='.kmtk-preset-group{display:grid;gap:8px;margin:14px 0 8px}.kmtk-preset-group .section{margin-bottom:0}.kmtk-preset-group .kmtk-preset{display:flex!important;flex-direction:column;align-items:flex-start;text-align:left;gap:4px;white-space:normal;min-height:58px;height:auto;padding:10px 14px}.kmtk-preset small{font-size:.78rem;line-height:1.35;font-weight:500}.kmtk-preset-group .kmtk-preset.kmtk-selected{border-color:#075a9c!important;background:#075a9c!important;color:#fff!important;box-shadow:inset 0 0 0 1px var(--blue)}.kmtk-preset-group .kmtk-preset.kmtk-selected b,.kmtk-preset-group .kmtk-preset.kmtk-selected small{color:#fff!important}.kmtk-category-buttons{display:grid;gap:8px;margin:12px 0}.kmtk-shared-label{text-align:center;font-weight:700;margin-bottom:10px}';document.head.appendChild(style);
})();
