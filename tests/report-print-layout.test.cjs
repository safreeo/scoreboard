const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const sandbox={window:{}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../report-print-layout.js'),'utf8'),sandbox);
const layout=sandbox.window.scoreboardReportPrint;
for(const n of [0,1,5,6,8,9,20,30,900]){
 const rows=Array.from({length:n},(_,i)=>'<tr><td>Row '+(i+1)+'</td></tr>');
 const html=layout.table({heading:'<h3>Round 1</h3>',head:'<th>End</th>',rows,total:'<td>GRAND TOTAL</td>',columns:8});
 assert(html.includes(n<=8?'report-keep report-table-block':'report-flow report-table-block'));
 assert.equal((html.match(/GRAND TOTAL/g)||[]).length,1);
 assert.equal((html.match(/<thead>/g)||[]).length,1);
 assert.equal((html.match(/<tr><td>Row /g)||[]).length,n);
 assert(!html.includes('<tfoot'));
 assert(html.includes((n?'<tr><td>Row '+n+'</td></tr>':'')+'<tr class="report-total-row">'));
}
const big=layout.table({head:'<th>Arrows</th>',rows:['<tr><td>1</td></tr>'],columns:32});
assert(big.includes('report-many-columns'));
assert(layout.css.includes('thead{display:table-header-group'));
assert(layout.css.includes('.report-tail{break-inside:avoid'));
assert(layout.css.includes('@page{margin:9mm}'));
assert(!/@page[^}]*size\s*:/.test(layout.css));
assert(!/break-(?:before|after)\s*:\s*(?:page|always)/.test(layout.css));
assert(layout.css.includes('@media print{body{margin:0;padding:0'));
console.log('PASS shared print layout: short/long tables, one final total, repeated header, no forced paper size or page breaks');
