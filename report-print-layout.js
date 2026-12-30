/* Shared print layout for Detailed Results (individual and fixed-distance teams).
 * The device controls paper size and orientation. Only the page margin is set. */
(function(){
  'use strict';
  const css = `
    @page{margin:9mm}
    *{box-sizing:border-box}
    body{margin:0;font:13px/1.28 Arial,sans-serif;color:#111;background:#fff}
    h1{text-align:center;font-size:22px;margin:0 0 10px;overflow-wrap:anywhere}
    h2{font-size:17px;margin:8px 0 5px}
    h3{font-size:15px;margin:7px 0 5px}
    h4{font-size:13px;margin:5px 0 4px}
    h1,h2,h3,h4{break-after:avoid;page-break-after:avoid}
    .report-block{margin:0 0 10px;min-width:0}
    .report-keep{break-inside:avoid;page-break-inside:avoid}
    .report-flow{break-inside:auto;page-break-inside:auto}
    table{width:100%;max-width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;margin:4px 0 0}
    th,td{padding:4px 3px;border-right:1px solid #999;border-bottom:1px solid #999;text-align:center;vertical-align:middle;overflow-wrap:anywhere;word-break:normal;min-width:0}
    tr>:first-child{border-left:1px solid #999}
    thead tr:first-child>* ,.meta tbody tr:first-child>*{border-top:1px solid #999}
    th{font-weight:700}
    thead{display:table-header-group;break-inside:avoid;page-break-inside:avoid}
    tbody{display:table-row-group}
    tr{break-inside:avoid;page-break-inside:avoid}
    .report-tail{break-inside:avoid;page-break-inside:avoid}
    .report-tail tr:not(:last-child){break-after:avoid;page-break-after:avoid}
    .report-total-row{break-before:avoid;page-break-before:avoid;font-weight:700;background:#eef3f7}
    .meta th{text-align:left;width:34%}.meta td{text-align:left}
    .report-ranking th,.report-ranking td,.fixed-team-ranking-wide th,.fixed-team-ranking-wide td{font-size:12px;padding:4px 2px}
    .report-ranking th:nth-child(2),.fixed-team-ranking-wide th:nth-child(2){width:20%}
    .report-many-columns th,.report-many-columns td{font-size:10px;padding:3px 1px}
    .fixed-team-total{text-align:center;margin:5px 0 1px;break-before:avoid;page-break-before:avoid}
    .fixed-team-total strong{display:block;font-size:15px}
    .fixed-team-total span{display:block;font-size:12px}
    .breakdown-list{margin:0}
    .breakdown-row{display:grid;grid-template-columns:64px minmax(0,1fr) 48px;gap:6px;align-items:center;margin:3px 0;break-inside:avoid;page-break-inside:avoid}
    .breakdown-track{height:12px;background:#e1e5eb}
    .breakdown-fill{height:12px;background:#4b5563}
    .breakdown-track svg{display:block;width:100%;height:12px}
    .breakdown-pct{text-align:right;white-space:nowrap}
    .footer{text-align:center;margin:14px 0 0;font-weight:700;break-inside:avoid;page-break-inside:avoid}
    @media screen{body{max-width:900px;margin:0 auto;padding:16px}}
    @media print{body{margin:0;padding:0;width:auto;max-width:none;min-height:0}button{display:none}}
  `;
  // Keep a short table whole, but let a long table flow at row boundaries.
  // The last data row and final total live in an ordinary row group, not a
  // repeating table footer. This prevents duplicate or stranded totals.
  function block(html,keep=true,extra=''){
    return '<section class="report-block '+(keep?'report-keep':'report-flow')+(extra?' '+extra:'')+'">'+html+'</section>';
  }
  function table({heading='',head,rows=[],total='',after='',classes='',columns=0}){
    const data=Array.isArray(rows)?rows:[];
    const keep=data.length<=8;
    const headHTML='<thead><tr>'+head+'</tr></thead>';
    let body;
    if(total){
      const first=data.slice(0,-1).join('');
      const last=data.slice(-1).join('');
      body=(first?'<tbody>'+first+'</tbody>':'')+'<tbody class="report-tail">'+last+'<tr class="report-total-row">'+total+'</tr></tbody>';
    }else body='<tbody>'+data.join('')+'</tbody>';
    return block(heading+'<table class="'+classes+(columns>12?' report-many-columns':'')+'">'+headHTML+body+'</table>'+after,keep,'report-table-block');
  }
  window.scoreboardReportPrint=Object.freeze({css,block,table});
})();
