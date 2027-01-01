const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
process.chdir(path.resolve(__dirname,'..'));
const memory=new Map(),elements=new Map();
function node(tag){
 return {tag,children:[],value:'',textContent:'',className:'',attributes:{},listeners:{},nodes:new Map(),
 appendChild(child){this.children.push(child);return child;},querySelector(s){if(!this.nodes.has(s))this.nodes.set(s,node('control'));return this.nodes.get(s);},
 querySelectorAll(){return [];},setAttribute(k,v){this.attributes[k]=v;},addEventListener(k,v){this.listeners[k]=v;},
 remove(){if(this.id)elements.delete(this.id);},focus(){},click(){this.listeners.click?.();}};
}
elements.set('app',{innerHTML:''});
const doc={getElementById:id=>elements.get(id)||null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},createElement:node,
 head:{appendChild(){}},body:{appendChild(el){if(el.id)elements.set(el.id,el);}}};
const sandbox={console,document:doc,localStorage:{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
 window:null,navigator:{},location:{},history:{},alert:msg=>{throw Error(msg)},confirm:()=>true,requestAnimationFrame:()=>{},setTimeout:()=>{},clearTimeout(){},setInterval:()=>1,clearInterval(){},queueMicrotask,scrollY:0,addEventListener(){}};
sandbox.window=sandbox;vm.createContext(sandbox);const run=code=>vm.runInContext(code,sandbox);
run(fs.readFileSync('app.js','utf8').replace('initialiseApp();\n/* R157','/* R157'));
run("page=(html,view)=>{window.rendered=html;currentView=view};S.gps=false");
run(fs.readFileSync('elimination-guide.js','utf8'));
const backup=()=>JSON.parse(run('JSON.stringify(elGetHistoryBackup())'));
const state=JSON.parse(run('JSON.stringify(elGetBackup())'));
const initial={id:'legacy',title:'Previous Tournament',date:'2026-12-30T12:36:00.000Z',state};
run('elRestoreHistoryBackup('+JSON.stringify([initial])+');elHistoryPage()');
assert(sandbox.rendered.includes('ADD NOTE')&&sandbox.rendered.includes('elEditArchiveNote(0)'));
assert.equal(backup()[0].note,'');
run('elEditArchiveNote(0)');
let modal=elements.get('historyNoteDialog');assert(modal);
modal.querySelector('#historyNoteText').value='  Tournament <note>  ';
modal.querySelector('[data-el-save-note]').click();
assert.equal(backup()[0].note,'Tournament <note>');
assert(sandbox.rendered.includes('Tournament &lt;note&gt;')&&sandbox.rendered.includes('elEditArchiveNote(0)'));
assert(!sandbox.rendered.includes('elDeleteArchiveNote(0)'));
assert(!elements.has('historyNoteDialog'));assert(sandbox.rendered.includes('ADD NOTE'));
run('elEditArchiveNote(0)');modal=elements.get('historyNoteDialog');
assert(modal.innerHTML.includes('Tournament &lt;note&gt;'));
modal.querySelector('#historyNoteText').value='Updated ER note';modal.querySelector('[data-el-save-note]').click();
assert.equal(backup()[0].note,'Updated ER note');
const exported=backup();
run('elRestoreHistoryBackup([]);elRestoreHistoryBackup('+JSON.stringify(exported)+');elHistoryPage()');
assert(sandbox.rendered.includes('Updated ER note'));
run('elRestoreBackup('+JSON.stringify({...state,archiveId:'legacy',archiveTitle:'Previous Tournament'})+');elSaveHistory()');
modal=elements.get('el-save-history-dialog');modal.querySelector('#el-history-title').value='Tournament updated';modal.querySelector('[data-el-save]').click();
assert.equal(backup().length,1);assert.equal(backup()[0].id,'legacy');
assert.equal(backup()[0].title,'Tournament updated');assert.equal(backup()[0].note,'Updated ER note');
const beforeDelete=backup()[0];
run('elEditArchiveNote(0)');modal=elements.get('historyNoteDialog');modal.querySelector('#historyNoteText').value='';modal.querySelector('[data-el-cancel-note]').click();
assert.equal(backup()[0].note,'Updated ER note');
run('elEditArchiveNote(0)');modal=elements.get('historyNoteDialog');modal.querySelector('#historyNoteText').value='';modal.querySelector('[data-el-save-note]').click();
assert.deepEqual(backup()[0],{...beforeDelete,note:''});
assert(sandbox.rendered.includes('ADD NOTE'));
run("infoLang='BM';localStorage.setItem('scoreboard_language_v11','bm');elHistoryPage();elEditArchiveNote(0)");
assert(sandbox.rendered.includes('TAMBAH NOTA'));
assert(elements.get('historyNoteDialog').innerHTML.includes('SIMPAN NOTA'));
console.log('PASS ER old archive note, edit/delete/cancel, escaped text, backup/restore, re-save retention, BM');
