/* =========================================================
   SCOREBOARD
   app.js
   Compiled Test Build - Round Flow Update
   ========================================================= */

const A = document.getElementById("app");
const SCOREBOARD_BUILD_INFO = Object.freeze({version:"1.1.120",date:"1 January 2027"});

const LS = (key, fallback) => {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
};

const put = (key, value) =>
  localStorage.setItem(key, JSON.stringify(value));

const DEFAULT_SETUP = {
  mode: "personal",
  distance: 30,
  target: 80,
  rounds: 1,
  ends: 6,
  arrows: 6,
  matrix: "10-1, X",
  timer: false,
  lane: false,
  group: false,
  practiceType: "target",
  checkPoints: 20,
  gameMinDistance: 5,
  gameMaxDistance: 30,
  distanceMode: "single",
  multi: {
    count: 3,
    distances: [30, 40, 50],
    endsPerDistance: 5,
    timeEnd: 120,
    roundMode: "one",
    roundDistances: [30, 40],
    roundEnds: [6, 6],
    orders: ["asc", "desc"]
  }
};

const MATRIX_DEFAULTS = {
  "10-1, X": [
    "X", "10", "9", "8", "7", "6",
    "5", "4", "3", "2", "1", "M"
  ],
  "10-1": [
    "10", "9", "8", "7", "6",
    "5", "4", "3", "2", "1", "M"
  ],
  "5-1": ["5", "4", "3", "2", "1", "M"]
};

const S = {
  archers: LS("as_archers", []),

  history: LS("as_history", []),

  presets: LS("as_presets", [
    {
      name: "30M 10 Rings",
      ...DEFAULT_SETUP
    }
  ]),

  customMatrices: LS("as_matrices", {}),

  setup: {
    ...DEFAULT_SETUP
  },

  active: [],

  lanes: {},

  groups: {},

  session: null,

  gps: LS("as_gps", true),

  font: LS("as_font", "normal"),

  timer: LS("as_timer", {
    prep: 10,
    shoot: 120,
    warn: 10,
    whistle: true,
    vibration: true,
    volume: 100
  })
};


/* R25: GPS defaults ON. Existing installs are migrated once;
   after this, the user's own ON/OFF choice is preserved. */
if (!LS("as_gps_default_r25_applied", false)) {
  S.gps = true;
  put("as_gps", true);
  put("as_gps_default_r25_applied", true);
}


/* =========================================================
   RUNTIME STATE
   ========================================================= */

let currentView = "home";

let preserveNextScrollY = null;

let navReady = false;

let navRestoring = false;

let editingPreset = null;

let savePresetOpen = false;

let viewHistoryIndex = 0;
let detailedResultOrigin = "history";

let historyFilters = null;

let editMode = false;

let editEnd = null;

let editDirty = false;

let selectedScoreCell = null;

/* Scoring view stability state */
let lastScoringArcherIndex = null;
let lastScoringEnd = null;

let timerInt = null;

let timerPaused = false;

let profileArcher = "";

let profilePeriod = "weekly";

let profileMatrix = "10-1, X";

let audioCtx = null;
let historySelected = new Set();
let timerDraft = null;
let timerDirty = false;


/* =========================================================
   HELPERS
   ========================================================= */

const matrices = () => ({
  ...MATRIX_DEFAULTS,
  ...S.customMatrices
});


const esc = s =>
  String(s ?? "").replace(
    /[&<>"']/g,
    m =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[m]
  );


const escAttr = s =>
  String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'");


function save() {

  put(
    "as_archers",
    S.archers
  );

  put(
    "as_history",
    S.history
  );

  put(
    "as_presets",
    S.presets
  );

  put(
    "as_matrices",
    S.customMatrices
  );

  put(
    "as_gps",
    S.gps
  );

  put(
    "as_font",
    S.font
  );

  put(
    "as_timer",
    S.timer
  );
}


function saveUnfinished() {

  if (!S.session) {
    return;
  }

  if (S.session.savedToHistory) {
    clearUnfinished();
    return;
  }

  S.session.lastSaved =
    new Date().toISOString();

  put(
    "as_unfinished_session",
    {
      setup: S.setup,
      session: S.session
    }
  );
}


function clearUnfinished() {

  localStorage.removeItem(
    "as_unfinished_session"
  );
}


function getUnfinished() {

  return LS(
    "as_unfinished_session",
    null
  );
}


function defaultArcher() {

  return (
    localStorage.getItem(
      "as_default_archer"
    ) ||
    S.archers[0] ||
    ""
  );
}


function registerArcher(name) {

  name =
    (name || "").trim();

  if (!name) {
    return;
  }

  if (
    !localStorage.getItem(
      "as_default_archer"
    )
  ) {

    localStorage.setItem(
      "as_default_archer",
      name
    );
  }

  if (
    !S.archers.some(
      x =>
        x.toLowerCase() ===
        name.toLowerCase()
    )
  ) {

    S.archers.push(name);
  }

  save();
}


function matrixValues(matrix) {
  const values = matrices()[matrix] || [];
  return values.map(String).filter(v => v !== "M" && v !== "");
}

function topMatrixLabels(matrix) {
  const values = matrixValues(matrix);
  return [values[0] || "-", values[1] || values[0] || "-"];
}

function maxPointForMatrix(matrix) {
  const values = matrixValues(matrix);
  return Math.max(1, ...values.map(v => v === "X" ? 10 : (Number(v) || 0)));
}


function scoreValue(v) {

  if (v === "X") {
    return 10;
  }

  if (
    v === "M" ||
    v === "" ||
    v == null
  ) {
    return 0;
  }

  return Number(v) || 0;
}


function scoreClass(v) {

  if (
    ["X", "10", "9"].includes(v)
  ) {
    return "score-yellow";
  }

  if (
    ["8", "7"].includes(v)
  ) {
    return "score-red";
  }

  if (
    ["6", "5"].includes(v)
  ) {
    return "score-blue";
  }

  if (
    ["4", "3"].includes(v)
  ) {
    return "score-black";
  }

  if (
    ["2", "1"].includes(v)
  ) {
    return "score-white";
  }

  if (v === "M") {
    return "score-miss";
  }

  return "";
}


function pad2(n) {

  return String(n)
    .padStart(2, "0");
}


function shortDateTime(value) {

  const d =
    new Date(value);

  const date =
    `${pad2(d.getDate())}/` +
    `${pad2(
      d.getMonth() + 1
    )}/` +
    `${d.getFullYear()}`;

  const day =
    d.toLocaleDateString(
      "en-US",
      {
        weekday: "short"
      }
    );

  const time =
    `${pad2(
      d.getHours()
    )}:` +
    `${pad2(
      d.getMinutes()
    )}`;

  return {
    date,
    day,
    time
  };
}


/* =========================================================
   PAGE / NAVIGATION
   ========================================================= */

function page(
  html,
  view = "generic"
) {

  A.innerHTML =
    `<main class="page font-${S.font}">` +
    html +
    `</main>`;

  const restoreY = preserveNextScrollY;
  preserveNextScrollY = null;
  requestAnimationFrame(() => {
    window.scrollTo(0, restoreY === null ? 0 : restoreY);
  });

  if (navRestoring) {

    currentView = view;

    return;
  }

  if (!navReady) {

    history.replaceState(
      {
        view
      },
      "",
      location.href
    );

    navReady = true;

    currentView = view;

    return;
  }

  if (
    view !== currentView
  ) {

    history.pushState(
      {
        view
      },
      "",
      location.href
    );

    currentView = view;
  }
}


function renderView(view) {

  navRestoring = true;

  try {

    const map = {
      home,
      setup,
      scoring,
      summary,
      history: historyPage,
      detail: () => detailedResult(viewHistoryIndex, detailedResultOrigin),
      profiles,
      settings,
      info,
      timer: timerPage,
      matrixManager,
      archerManager,
      elimination: () => window.eliminationGuide(),
      'el-history': () => window.elHistoryPage(),
      'el-archive': () => window.elArchiveView()
    };

    (
      map[view] ||
      home
    )();

  } finally {

    navRestoring = false;
  }
}


const head = title => {

  const headerClass = {
    "PRACTICE HISTORY": "page-head-green",
    "ARCHER PROFILE": "page-head-orange",
    "SETTINGS": "page-head-purple",
    "APPLICATION INFO": "page-head-magenta"
  }[title] || "page-head-blue";


  return `
  <div class="top page-main-header ${headerClass}">

    <h1>
      ${title}
    </h1>

    <button
      class="btn page-header-back"
      onclick="appBack()"
    >
      ‹ Back
    </button>

  </div>
  `;
};


/* =========================================================
   NAVIGATION / BACK
   ========================================================= */

window.addEventListener(
  "popstate",
  e => {

    if (
      currentView ===
        "scoring" &&
      S.session
    ) {

      history.pushState(
        {
          view: "scoring"
        },
        "",
        location.href
      );

      showExitDialog();

      return;
    }

    renderView(
      e.state?.view ||
      "home"
    );
  }
);


function appBack(
  fallback = home
) {

  if (
    currentView ===
      "scoring" &&
    S.session
  ) {

    showExitDialog();

    return;
  }

  if (
    history.state &&
    currentView !==
      "home"
  ) {

    history.back();

  } else {

    fallback();
  }
}


/* =========================================================
   HOME
   ========================================================= */

function home() {

  page(
    `
    <div class="home">

      <img
        class="club-logo"
        src="assets/scoreboard-logo.png"
        alt="SCOREBOARD"
      >

      <div class="app-title">
        SCOREBOARD
      </div>

      <div class="tagline">
        Practice • Improve • Consistent
      </div>

      <div class="menu home-menu">

        <button
          class="homebtn hb-blue"
          onclick="startPracticeSetup()"
        >

          <span class="home-icon">
            🎯
          </span>

          <b>
            START PRACTICE
          </b>

          <span class="home-arrow">
            ›
          </span>

        </button>


        <button
          class="homebtn hb-green"
          onclick="historyPage(true)"
        >

          <span class="home-icon">
            📊
          </span>

          <b>
            PRACTICE HISTORY
          </b>

          <span class="home-arrow">
            ›
          </span>

        </button>


        <button
          class="homebtn hb-orange"
          onclick="profiles()"
        >

          <span class="home-icon">
            👤
          </span>

          <b>
            ARCHER PROFILE
          </b>

          <span class="home-arrow">
            ›
          </span>

        </button>


        <button
          class="homebtn hb-purple"
          onclick="settings()"
        >

          <span class="home-icon">
            ⚙️
          </span>

          <b>
            SETTINGS
          </b>

          <span class="home-arrow">
            ›
          </span>

        </button>


        <button
          class="homebtn hb-magenta"
          onclick="info()"
        >

          <span class="home-icon">
            ℹ️
          </span>

          <b>
            APPLICATION INFO
          </b>

          <span class="home-arrow">
            ›
          </span>

        </button>

      </div>


      <div class="footer home-footer">
        Developed by Abu Danial
      </div>

    </div>
    `,
    "home"
  );
}


function rerenderKeepScroll(renderFn) {
  preserveNextScrollY = window.scrollY;
  renderFn();
}


/* =========================================================
   PRACTICE SETUP
   ========================================================= */
function startPracticeSetup() {
  S.setup = JSON.parse(JSON.stringify(DEFAULT_SETUP));
  S.active = [];
  S.lanes = {};
  S.groups = {};
  editingPreset = null;
  savePresetOpen = false;
  setup();
}

function resetFormatOptions() {
  // Preserve the selected PERSONAL/TEAM mode across format changes.
  S.setup.timer = false;
  S.setup.lane = false;
  S.setup.group = false;
  S.active = [];
  S.lanes = {};
  S.groups = {};
}


function ensureMultiSetup() {
  if (!S.setup.multi || typeof S.setup.multi !== "object") S.setup.multi = {};
  const m = S.setup.multi;
  m.count = Math.max(2, Math.min(8, Number(m.count) || 3));
  m.distances = Array.isArray(m.distances) ? m.distances.slice(0, m.count) : [];
  while (m.distances.length < m.count) m.distances.push((m.distances.length + 1) * 10 + 20);
  m.endsByDistance = Array.isArray(m.endsByDistance) ? m.endsByDistance.slice(0, m.count) : [];
  const fallbackEnds = Math.max(1, Number(m.endsPerDistance) || 5);
  while (m.endsByDistance.length < m.count) m.endsByDistance.push(fallbackEnds);
  m.endsByDistance = m.endsByDistance.map(v => Math.max(1, Number(v) || fallbackEnds));
  m.endsPerDistance = m.endsByDistance[0] || fallbackEnds; // legacy compatibility
  m.timeEnd = Math.max(1, Number(m.timeEnd) || Number(S.timer?.shoot) || 120);
  m.roundMode = m.roundMode === 'one' ? 'one' : 'all';
  m.roundDistances = Array.isArray(m.roundDistances) ? m.roundDistances : [];
  m.roundEnds = Array.isArray(m.roundEnds) ? m.roundEnds : [];
  while (m.roundDistances.length < Math.max(2, Number(S.setup.rounds)||2)) m.roundDistances.push(Number(m.distances[(m.roundDistances.length)%m.distances.length])||30);
  while (m.roundEnds.length < Math.max(2, Number(S.setup.rounds)||2)) m.roundEnds.push(6);
  m.orders = Array.isArray(m.orders) ? m.orders.slice() : [];
  while (m.orders.length < Math.max(1, Number(S.setup.rounds) || 1)) m.orders.push(m.orders.length % 2 === 0 ? "asc" : "desc");
  S.setup.distanceMode = S.setup.distanceMode === "multiple" ? "multiple" : "single";
  return m;
}

function multiTotalEnds() {
  const m = ensureMultiSetup();
  return m.roundMode === 'one' ? Math.max(...m.roundEnds.slice(0, Math.max(2,Number(S.setup.rounds)||2)).map(v=>Math.max(1,Number(v)||1))) : m.endsByDistance.reduce((sum, v) => sum + Math.max(1, Number(v) || 1), 0);
}

function endsForRound(roundNo, setup=S.setup) {
  const m=setup?.multi;
  return setup?.distanceMode==='multiple' && setup?.practiceType==='target' && m?.roundMode==='one' ? Math.max(1,Number(m.roundEnds?.[roundNo-1])||1) : Math.max(1,Number(setup?.ends)||1);
}

function setMultiRoundMode(mode) {
  syncSetup();
  const m=ensureMultiSetup();m.roundMode=mode==='one'?'one':'all';
  if(m.roundMode==='one'){
    S.setup.rounds=Math.max(2,Number(S.setup.rounds)||2);
    if(!m.oneModeInitialized){m.roundEnds=Array.from({length:S.setup.rounds},()=>6);m.oneModeInitialized=true;}
  }
  S.setup.ends=multiTotalEnds();
  preserveNextScrollY=window.scrollY;setup();
}

function setMultiRoundCount(value) {
  syncSetup();S.setup.rounds=Math.max(2,Math.min(30,Math.trunc(Number(value)||2)));
  ensureMultiSetup();S.setup.ends=multiTotalEnds();
  preserveNextScrollY=window.scrollY;setup();
}

function multiSequence(roundNo) {
  const m = ensureMultiSetup();
  const base = m.distances.map((distance, originalIndex) => ({ distance: Number(distance), originalIndex }));
  const order = m.orders[Math.max(0, roundNo - 1)] || "asc";
  return order === "desc" ? [...base].reverse() : base;
}

function multiBlocks(roundNo = currentRoundNo()) {
  const m = ensureMultiSetup();
  if(m.roundMode==='one') {const ends=endsForRound(roundNo);return [{distance:Math.max(1,Number(m.roundDistances[roundNo-1])||30),originalIndex:roundNo-1,ends,start:1,end:ends}];}
  let cursor = 1;
  return multiSequence(roundNo).map(item => {
    const ends = Math.max(1, Number(m.endsByDistance[item.originalIndex]) || 1);
    const block = { ...item, ends, start: cursor, end: cursor + ends - 1 };
    cursor += ends;
    return block;
  });
}

function currentDistanceBlock(roundNo = currentRoundNo(), endNo = currentEndNo()) {
  const blocks = multiBlocks(roundNo);
  return blocks.find(b => endNo >= b.start && endNo <= b.end) || blocks[0] || null;
}

function currentPracticeDistance(roundNo = currentRoundNo(), endNo = currentEndNo()) {
  if (S.setup.distanceMode !== "multiple") return Number(S.setup.distance) || 0;
  return currentDistanceBlock(roundNo, endNo)?.distance || Number(S.setup.distance) || 0;
}

function setDistanceMode(mode) {
  syncSetup();
  preserveNextScrollY = window.scrollY;
  const next = mode === "multiple" ? "multiple" : "single";
  if (S.setup.distanceMode !== next) resetFormatOptions();
  S.setup.distanceMode = next;
  if (S.setup.distanceMode === "multiple") S.setup.ends = multiTotalEnds();
  setup();
}

function setMultiCount(value) {
  const nextCount = Math.max(2, Math.min(8, Math.trunc(Number(value) || 2)));
  const m = ensureMultiSetup();
  // Save visible values, but do not call syncSetup here: it reads the old count
  // and can reintroduce hidden distance rows during a stepper change.
  for (let i = 0; i < m.count; i++) {
    const d = document.getElementById('multiDistance' + i);
    const e = document.getElementById('multiDistanceEnds' + i);
    if (d && Number(d.value) > 0) m.distances[i] = Number(d.value);
    if (e && Number(e.value) > 0) m.endsByDistance[i] = Number(e.value);
  }
  const oldDistances = m.distances.slice();
  const oldEnds = m.endsByDistance.slice();
  m.count = nextCount;
  m.distances = oldDistances.slice(0, nextCount);
  m.endsByDistance = oldEnds.slice(0, nextCount);
  while (m.distances.length < nextCount) m.distances.push((m.distances.length + 1) * 10 + 20);
  while (m.endsByDistance.length < nextCount) m.endsByDistance.push(oldEnds[0] || 5);
  S.setup.ends = m.endsByDistance.reduce((sum, n) => sum + Math.max(1, Number(n) || 1), 0);
  // Update the distance rows in place. Avoid a full setup rerender, which
  // re-triggers legacy stepper/change handlers and causes count/row mismatch.
  const grid = document.querySelector('.multi-distance-grid');
  if (grid) {
    // Keep existing distance/ends inputs mounted. Replacing innerHTML caused
    // mobile browser scroll anchoring and repeated stepper enhancement.
    const rows = Array.from(grid.querySelectorAll('.multi-distance-item'));
    while (rows.length > nextCount) {
      rows.pop().remove();
    }
    for (let i = rows.length; i < nextCount; i++) {
      const holder = document.createElement('div');
      holder.innerHTML = `<div class="multi-distance-item">
        <div class="setup-field"><label>Distance ${i+1} (m)</label><div class="input-unit">
          <input id="multiDistance${i}" type="number" min="1" value="${m.distances[i]}" onchange="syncSetup(); r155MarkPreviewDirty()">
        </div></div>
        <div class="setup-field"><label>Ends</label><div class="input-unit">
          <input id="multiDistanceEnds${i}" type="number" min="1" value="${m.endsByDistance[i]}" onchange="syncSetup(); r155MarkPreviewDirty()">
        </div></div>
      </div>`;
      grid.appendChild(holder.firstElementChild);
    }
    for (let i = 0; i < Math.min(rows.length, nextCount); i++) {
      const d = document.getElementById('multiDistance' + i);
      const e = document.getElementById('multiDistanceEnds' + i);
      if (d && document.activeElement !== d) d.value = m.distances[i];
      if (e && document.activeElement !== e) e.value = m.endsByDistance[i];
    }
  }
  // Update round sequence and preview without rebuilding the entire page.
  const roundList = document.querySelector('.multi-round-list');
  if (roundList) roundList.querySelectorAll('.multi-round-row').forEach((row,i)=>{
    const seq=multiSequence(i+1);
    const small=row.querySelector('small');
    if(small)small.textContent=seq.map(x=>`${x.distance}m (${m.endsByDistance[x.originalIndex]}E)`).join(' → ');
  });
  const preview = document.querySelector('.multi-preview');
  if(preview){
    const totalEnds = multiTotalEnds() * Math.max(1,Number(S.setup.rounds)||1);
    const totalArrows = totalEnds * Math.max(1,Number(S.setup.arrows)||1);
    preview.innerHTML = '<b>FORMAT PREVIEW</b>' +
      Array.from({length:Math.max(1,Number(S.setup.rounds)||1)},(_,i)=>
        `<div>R${i+1}: ${multiSequence(i+1).map(x=>`${x.distance}m × ${m.endsByDistance[x.originalIndex]}E`).join(' → ')}</div>`).join('') +
      `<small>${S.setup.arrows} Arrows/End • Total ${totalEnds} Ends • ${totalArrows} Arrows</small>`;
  }
  // The layout is allowed to shrink naturally; no forced scroll, padding,
  // minimum height or repeated animation-frame scroll corrections.
}

function setRoundOrder(index, value) {
  syncSetup();
  const m = ensureMultiSetup();
  m.orders[index] = value === "desc" ? "desc" : "asc";
  r155MarkPreviewDirty();
}

function setPracticeType(type) {
  syncSetup();
  preserveNextScrollY = window.scrollY;
  const next = ["3d","2d"].includes(type) ? type : "target";
  if ((S.setup.practiceType || "target") !== next) resetFormatOptions();
  S.setup.practiceType = next;
  if (next !== "target") {
    S.setup.distanceMode = "single";
    S.setup.checkPoints = Math.max(1, Number(S.setup.checkPoints) || 20);
    S.setup.ends = S.setup.checkPoints;
    S.setup.gameMinDistance = Math.max(1, Number(S.setup.gameMinDistance) || 5);
    S.setup.gameMaxDistance = Math.max(S.setup.gameMinDistance, Number(S.setup.gameMaxDistance) || 30);
  }
  setup();
}

function practiceTypeSelectorHTML() {
  const t = S.setup.practiceType || "target";
  return `<div class="practice-type-row mini-format-switch">
    <button class="practice-type-btn ${t === "target" ? "active" : ""}" onclick="setPracticeType('target')">Normal</button>
    <button class="practice-type-btn ${t === "3d" ? "active" : ""}" onclick="setPracticeType('3d')">3D</button>
    <button class="practice-type-btn ${t === "2d" ? "active" : ""}" onclick="setPracticeType('2d')">2D</button>
  </div>`;
}

function formatFieldsHTML() {
  S.setup.practiceType = S.setup.practiceType || "target";
  if (S.setup.practiceType !== "target") {
    const game = S.setup.practiceType.toUpperCase();
    return `<div class="game-format-panel">
        <div class="game-title">${game} GAME</div>
        <div class="setup-format-grid game-format-grid">
          ${numField("Check Points (CP)", "checkPoints", S.setup.checkPoints || 20)}
          ${numField("Arrows / CP", "arrows", S.setup.arrows)}
          ${numField("Rounds", "rounds", S.setup.rounds)}
        </div>
        <div class="game-distance-title">Distance</div>
        <div class="game-distance-grid">
          ${numField("Min (m)", "gameMinDistance", S.setup.gameMinDistance || 5)}
          ${numField("Max (m)", "gameMaxDistance", S.setup.gameMaxDistance || 30)}
        </div>
      </div>`;
  }
  if (S.setup.distanceMode !== "multiple") {
    return `<div class="distance-mode-row">
        <button class="distance-mode-btn active" onclick="setDistanceMode('single')">SINGLE DISTANCE</button>
        <button class="distance-mode-btn" onclick="setDistanceMode('multiple')">MULTIPLE DISTANCES</button>
      </div>
      <div class="setup-format-grid">
        ${numField("Distance (m)", "distance", S.setup.distance)}
        ${numField("Target Face (cm)", "target", S.setup.target)}
        ${numField("Rounds", "rounds", S.setup.rounds)}
        ${numField("Ends / Round", "ends", S.setup.ends)}
        ${numField("Arrows / End", "arrows", S.setup.arrows)}
      </div>`;
  }

  const m = ensureMultiSetup();
  if(m.roundMode==='one') {
    const n=Math.max(2,Number(S.setup.rounds)||2);
    return `<div class="distance-mode-row"><button class="distance-mode-btn" onclick="setDistanceMode('single')">SINGLE DISTANCE</button><button class="distance-mode-btn active" onclick="setDistanceMode('multiple')">MULTIPLE DISTANCES</button></div>
    <div class="distance-mode-row r157-round-mode"><button class="distance-mode-btn active" onclick="setMultiRoundMode('one')">ONE DISTANCE PER ROUND</button><button class="distance-mode-btn" onclick="setMultiRoundMode('all')">ALL DISTANCES PER ROUND</button></div>
    <div class="multi-common-layout r155-common"><div class="multi-common-left">${numField('Target Face (cm)','target',S.setup.target)}${numField('Arrows / End','arrows',S.setup.arrows)}</div><div class="multi-common-right"><div class="setup-field"><label>No. of Rounds</label><div class="input-unit"><input id="multiRoundCount" type="number" min="2" max="30" value="${n}" onchange="setMultiRoundCount(this.value)"></div></div>${numField('Time / End (sec)','multiTime',m.timeEnd)}</div></div>
    <div class="multi-round-title">ROUND DISTANCES & ENDS</div><div class="multi-distance-grid r155-one-round-grid">${Array.from({length:n},(_,i)=>`<div class="multi-distance-item"><b>ROUND ${i+1}</b><div class="setup-field"><label>Distance (m)</label><div class="input-unit"><input id="oneRoundDistance${i}" type="number" min="1" value="${m.roundDistances[i]}" onchange="syncSetup();r155MarkPreviewDirty()"></div></div><div class="setup-field"><label>Ends</label><div class="input-unit"><input id="oneRoundEnds${i}" type="number" min="1" value="${m.roundEnds[i]}" onchange="syncSetup();r155MarkPreviewDirty()"></div></div></div>`).join('')}</div>
    <div class="r155-apply-row"><button type="button" id="r155ApplyFormat" class="r155-apply-btn" onclick="r155ApplyPreview()">APPLY</button></div><div class="multi-preview" id="r155FormatPreview"><b>FORMAT PREVIEW</b>${Array.from({length:n},(_,i)=>`<div>R${i+1}: ${m.roundDistances[i]}m × ${m.roundEnds[i]}E</div>`).join('')}<small>${S.setup.arrows} Arrows/End • Total ${m.roundEnds.slice(0,n).reduce((a,b)=>a+Number(b),0)} Ends • ${m.roundEnds.slice(0,n).reduce((a,b)=>a+Number(b),0)*Number(S.setup.arrows)} Arrows</small></div>`;
  }
  const distFields = m.distances.map((d, i) => `
    <div class="multi-distance-item">
      <div class="setup-field"><label>Distance ${i + 1} (m)</label><div class="input-unit">
        <input id="multiDistance${i}" type="number" min="1" value="${d}" onchange="syncSetup(); refreshSetupAt('multiDistance${i}')">
      </div></div>
      <div class="setup-field"><label>Ends</label><div class="input-unit">
        <input id="multiDistanceEnds${i}" type="number" min="1" value="${m.endsByDistance[i]}" onchange="syncSetup(); refreshSetupAt('multiDistanceEnds${i}')">
      </div></div>
    </div>`).join("");
  const rounds = Array.from({length: Math.max(1, Number(S.setup.rounds) || 1)}, (_, i) => {
    const order = m.orders[i] || (i % 2 === 0 ? "asc" : "desc");
    const seq = multiSequence(i + 1);
    return `<div class="multi-round-row">
      <div><b>ROUND ${i + 1}</b><small>${seq.map(x => `${x.distance}m (${m.endsByDistance[x.originalIndex]}E)`).join(" → ")}</small></div>
      <select id="roundOrder${i}" onchange="setRoundOrder(${i},this.value)">
        <option value="asc" ${order === "asc" ? "selected" : ""}>ASCENDING</option>
        <option value="desc" ${order === "desc" ? "selected" : ""}>DESCENDING</option>
      </select>
    </div>`;
  }).join("");
  const totalEnds = multiTotalEnds() * Math.max(1, Number(S.setup.rounds) || 1);
  const totalArrows = totalEnds * Math.max(1, Number(S.setup.arrows) || 1);

  return `<div class="distance-mode-row">
      <button class="distance-mode-btn" onclick="setDistanceMode('single')">SINGLE DISTANCE</button>
      <button class="distance-mode-btn active" onclick="setDistanceMode('multiple')">MULTIPLE DISTANCES</button>
      </div><div class="distance-mode-row r157-round-mode"><button class="distance-mode-btn" onclick="setMultiRoundMode('one')">ONE DISTANCE PER ROUND</button><button class="distance-mode-btn active" onclick="setMultiRoundMode('all')">ALL DISTANCES PER ROUND</button>
    </div>
    <div class="multi-distance-panel">
      <div class="multi-top-grid multi-count-full">
        <div class="setup-field multi-count-field"><label>No. of Distances</label><div class="input-unit">
          <input id="multiCount" type="number" min="2" max="8" value="${m.count}" onchange="setMultiCount(this.value)">
        </div></div>
      </div>
      <div class="multi-distance-grid">${distFields}</div>
      <div class="multi-common-layout">
        <div class="multi-common-left">
          ${numField("Target Face (cm)", "target", S.setup.target)}
          ${numField("Arrows / End", "arrows", S.setup.arrows)}
        </div>
        <div class="multi-common-right">
          ${numField("Rounds", "rounds", S.setup.rounds)}
          ${numField("Time / End (sec)", "multiTime", m.timeEnd)}
        </div>
      </div>
      <div class="multi-round-title">ROUND SEQUENCE</div>
      <div class="multi-round-list">${rounds}</div>
      <div class="r155-apply-row"><button type="button" id="r155ApplyFormat" class="r155-apply-btn" onclick="r155ApplyPreview()">APPLY</button></div>
      <div class="multi-preview" id="r155FormatPreview">
        <b>FORMAT PREVIEW</b>
        ${Array.from({length: Math.max(1, Number(S.setup.rounds) || 1)}, (_,i) => `<div>R${i+1}: ${multiSequence(i+1).map(x => `${x.distance}m × ${m.endsByDistance[x.originalIndex]}E`).join(" → ")}</div>`).join("")}
        <small>${S.setup.arrows} Arrows/End • Total ${totalEnds} Ends • ${totalArrows} Arrows</small>
      </div>
    </div>`;
}

function syncSetup() {

  [
    "distance",
    "target",
    "rounds",
    "ends",
    "arrows",
    "gameMinDistance",
    "gameMaxDistance"
  ].forEach(k => {

    const el =
      document.getElementById(k);

    if (el) {

      S.setup[k] =
        Number(el.value) ||
        S.setup[k];
    }
  });


  const cpEl = document.getElementById("checkPoints");
  if (cpEl) {
    S.setup.checkPoints = Math.max(1, Number(cpEl.value) || 20);
    S.setup.ends = S.setup.checkPoints;
  }

  if (S.setup.distanceMode === "multiple" && S.setup.practiceType === "target") {
    const m = ensureMultiSetup();
    if(m.roundMode==='one') {
      const countInput=document.getElementById('multiRoundCount');
      if(countInput)S.setup.rounds=Math.max(2,Math.min(30,Number(countInput.value)||2));
      for(let i=0;i<S.setup.rounds;i++) {
        const d=document.getElementById('oneRoundDistance'+i),e=document.getElementById('oneRoundEnds'+i);
        if(d)m.roundDistances[i]=Math.max(1,Number(d.value)||30);
        if(e)m.roundEnds[i]=Math.max(1,Number(e.value)||1);
      }
    }
    const countEl = document.getElementById("multiCount");
    if (countEl) m.count = Math.max(2, Number(countEl.value) || m.count);
    for (let i = 0; i < m.count; i++) {
      const el = document.getElementById(`multiDistance${i}`);
      const endsEl = document.getElementById(`multiDistanceEnds${i}`);
      if (el) m.distances[i] = Number(el.value) || m.distances[i];
      if (endsEl) m.endsByDistance[i] = Math.max(1, Number(endsEl.value) || m.endsByDistance[i]);
    }
    const timeEl = document.getElementById("multiTime");
    if (timeEl) m.timeEnd = Math.max(1, Number(timeEl.value) || m.timeEnd);
    S.setup.ends = multiTotalEnds();
    ensureMultiSetup();
  }

  const timer =
    document.getElementById(
      "timerOpt"
    );

  const lane =
    document.getElementById(
      "laneOpt"
    );

  const group =
    document.getElementById(
      "groupOpt"
    );


  if (timer) {

    S.setup.timer =
      timer.checked;
  }


  if (lane) {

    S.setup.lane =
      lane.checked;
  }

  if (group) {
    S.setup.group = group.checked;
  }


  // Persist per-archer group values before any setup rerender.
  document.querySelectorAll('[data-group]').forEach(el => {
    S.groups[el.dataset.group] = el.value;
  });

  document
    .querySelectorAll(
      "[data-lane]"
    )
    .forEach(el => {

      S.lanes[
        el.dataset.lane
      ] =
        el.value;
    });
}


function toggleSetupLocationOption(kind) {
  // Update only the Lane/Group fields, without rebuilding the entire Setup page.
  syncSetup();
  const options = document.querySelector('.setup-options');
  if (!options) return;
  const cards = options.parentElement;
  cards.querySelectorAll(':scope > .lane-box').forEach(box => box.remove());
  const holder = document.createElement('div');
  holder.innerHTML = laneHTML() + groupHTML();
  const next = options.nextElementSibling;
  while (holder.firstElementChild) cards.insertBefore(holder.firstElementChild, next);
}

function setup() {

  const unfinished =
    getUnfinished();


  page(
    `
    <div class="setup-page">

      <div class="setup-header page-main-header page-head-blue">

        <div>

          <h1>
            PRACTICE SETUP
          </h1>


        </div>


        <button
          class="btn page-header-back"
          onclick="home()"
        >
          ‹ Back
        </button>

      </div>


      ${
        unfinished
          ? unfinishedHTML(
              unfinished
            )
          : ""
      }


      <section class="setup-card">

        <div class="section">
          PRACTICE MODE
        </div>


        <div class="setup-mode">

          <button
            class="${
              S.setup.mode ===
              "personal"
                ? "active"
                : ""
            }"
            onclick="
              setMode('personal')
            "
          >
            PERSONAL
          </button>


          <button
            class="${
              S.setup.mode ===
              "team"
                ? "active"
                : ""
            }"
            onclick="
              setMode('team')
            "
          >
            TEAM
          </button>

        </div>


        <div id="archerArea">
        </div>

      </section>


      <section class="setup-card">

        <div class="section-row">

          <div class="section">
            QUICK PRESETS
          </div>

          <small>
            Tap preset to apply
          </small>

        </div>


        <div class="preset-list">

          ${
            S.presets
              .map(
                (p, i) => `
                <div class="preset-row">

                  <button
                    class="
                      preset-select
                      ${
                        presetMatch(p)
                          ? "selected"
                          : ""
                      }
                    "
                    onclick="
                      applyPreset(${i})
                    "
                  >

                    <b>
                      ${esc(p.name)}
                    </b>

                    <small data-preset-summary="${i}">${presetDisplay(p)}</small>

                  </button>


                  <button
                    class="preset-edit"
                    onclick="
                      editPreset(${i})
                    "
                  >
                    ✎
                  </button>


                  <button
                    class="preset-del" title="Delete preset" aria-label="Delete preset"
                    onclick="
                      deletePreset(${i})
                    "
                  >🗑️</button>

                </div>
                `
              )
              .join("")
          }

        </div>


        ${
          editingPreset !==
          null
            ? presetEditor()
            : ""
        }

      </section>


      <section class="setup-card">

        <div class="section-row format-heading-row">
          <div class="section">FORMAT</div>
          ${practiceTypeSelectorHTML()}
        </div>

        ${formatFieldsHTML()}


        <div class="setup-options">

          <label>

            <input
              id="timerOpt"
              type="checkbox"
              ${
                S.setup.timer
                  ? "checked"
                  : ""
              }
            >

            Timer

          </label>


          <label>

            <input
              id="laneOpt"
              type="checkbox"
              ${
                S.setup.lane
                  ? "checked"
                  : ""
              }
              onchange="toggleSetupLocationOption('lane')"
            >

            Lane

          </label>

          <label>
            <input
              id="groupOpt"
              type="checkbox"
              ${S.setup.group ? "checked" : ""}
              onchange="toggleSetupLocationOption('group')"
            >
            Group
          </label>

        </div>


        ${laneHTML()}
        ${groupHTML()}

      </section>


      <section class="setup-card">

        <div class="section-row">

          <div class="section">
            SCORING MATRIX
          </div>


          <button
            class="linkbtn"
            onclick="
              syncSetup();
              matrixManager()
            "
          >
            Manage / + Add Matrix
          </button>

        </div>


        <div class="matrix-buttons">

          ${
            Object
              .keys(
                matrices()
              )
              .map(
                name => `
                <button
                  class="
                    matrix-btn
                    ${
                      S.setup.matrix ===
                      name
                        ? "active"
                        : ""
                    }
                  "
                  onclick="
                    syncSetup();
                    S.setup.matrix=
                    '${escAttr(name)}';
                    this.parentElement.querySelectorAll('.matrix-btn').forEach(b=>b.classList.remove('active'));
                    this.classList.add('active')
                  "
                >
                  ${esc(name)}
                </button>
                `
              )
              .join("")
          }

        </div>


        <p class="help">
          M = Miss • X is recorded separately
          and scores 10 points.
        </p>

      </section>


      <section class="setup-card">

        <label class="save-toggle">

          <input
            type="checkbox"
            ${
              savePresetOpen
                ? "checked"
                : ""
            }
            onchange="
              savePresetOpen=this.checked;
              refreshSetupAt(
                'newPresetName',
                this.checked
              )
            "
          >


          <span>

            <b>
              Save as Quick Preset
            </b>

            <small>
              Save this setup for future practice.
            </small>

          </span>

        </label>


        ${
          savePresetOpen
            ? `
            <div class="save-preset">

              <input
                id="newPresetName"
                placeholder="Preset name"
              >


              <div class="row">

                <button
                  class="btn green"
                  onclick="
                    saveQuickPreset()
                  "
                >
                  SAVE PRESET
                </button>


                <button
                  class="btn soft"
                  onclick="
                    savePresetOpen=false;
                    setup()
                  "
                >
                  CANCEL
                </button>

              </div>

            </div>
            `
            : ""
        }

      </section>


      <div class="start-dock">

        <button
          class="setup-start"
          onclick="
            startSession()
          "
        >
          START SCORING SESSION ›
        </button>

      </div>

    </div>
    `,
    "setup"
  );


  renderArcherArea();
}


/* =========================================================
   UNFINISHED SESSION
   ========================================================= */

function unfinishedHTML(data) {

  const s =
    data.session;

  const setup =
    data.setup;


  if (
    !s?.archers?.length
  ) {

    return "";
  }


  const a =
    s.archers[
      s.idx || 0
    ];


  return `
    <section class="unfinished-card">

      <div class="unfinished-title">
        ⚠ UNFINISHED SESSION DETECTED
      </div>


      <b>
        ${setup.distance}M •
        TF ${setup.target}CM •
        ${
          String(
            setup.mode
          ).toUpperCase()
        }
      </b>


      <p>
        ${s.archers.length}
        Archer${
          s.archers.length > 1
            ? "s"
            : ""
        }
        • Round
        ${a?.r || 1}/${setup.rounds}
        • End
        ${a?.e || 1}/${setup.ends}
      </p>


      <small>
        Last saved:
        ${
          s.lastSaved
            ? new Date(
                s.lastSaved
              ).toLocaleString()
            : new Date(
                s.date
              ).toLocaleString()
        }
      </small>


      <div class="unfinished-actions">

        <button
          class="btn green"
          onclick="
            resumeUnfinished()
          "
        >
          RESUME
        </button>


        <button
          class="btn danger"
          onclick="
            discardUnfinished()
          "
        >
          DISCARD
        </button>

      </div>

    </section>
  `;
}


function resumeUnfinished() {

  const d =
    getUnfinished();


  if (!d) {
    return;
  }


  S.setup = {
    ...DEFAULT_SETUP,
    ...d.setup
  };


  S.session =
    d.session;


  normalizeSession();


  scoring();
}


function discardUnfinished() {

  if (
    !confirm(
      "Discard unfinished session?\n\n" +
      "All scores in this unfinished session " +
      "will be deleted."
    )
  ) {

    return;
  }


  clearUnfinished();


  setup();
}


/* =========================================================
   FORMAT FIELD
   ========================================================= */

function numField(
  label,
  id,
  value,
  unit = ""
) {

  return `
    <div class="setup-field">

      <label>
        ${label}
      </label>


      <div class="input-unit">

        <input
          id="${id}"
          type="number"
          min="1"
          value="${value}"
          onchange="
            syncSetup()
          "
        >


        ${
          unit
            ? `<span>${unit}</span>`
            : ""
        }

      </div>

    </div>
  `;
}


/* =========================================================
   ARCHER SETUP
   ========================================================= */

function renderArcherArea() {

  const e =
    document.getElementById(
      "archerArea"
    );


  if (!e) {
    return;
  }


  if (
    S.setup.mode ===
    "personal"
  ) {

    e.innerHTML = `

      <label class="field-label">
        Archer Name
      </label>


      <div class="archer-input">

        <input
          id="archerName"
          list="alist"
          value="${
            esc(
              defaultArcher()
            )
          }"
          placeholder="Archer name"
        >


        <button
          class="btn soft"
          onclick="
            localStorage.removeItem(
              'as_default_archer'
            );
            archerName.value=''
          "
        >
          Reset
        </button>

      </div>


      <datalist id="alist">

        ${
          S.archers
            .map(
              n =>
                `<option value="${esc(n)}">`
            )
            .join("")
        }

      </datalist>


      <small class="help">
        The first registered archer on this device
        becomes the default name.
      </small>
    `;

  } else {

    e.innerHTML = `

      <div class="section-row teamrow">

        <b>
          ACTIVE ARCHERS

          <span>
            ${S.active.length} ACTIVE
          </span>
        </b>


        <button
          class="btn soft mini"
          onclick="
            archerManager()
          "
        >
          MANAGE
        </button>

      </div>


      ${
        S.archers.length

          ? `
          <div class="chips">

            ${
              S.archers
                .map(
                  n => `
                  <button
                    class="
                      chip
                      ${
                        S.active.includes(n)
                          ? "active"
                          : ""
                      }
                    "
                    onclick="
                      toggleArcher(
                        '${escAttr(n)}'
                      )
                    "
                  >
                    ${esc(n)}
                  </button>
                  `
                )
                .join("")
            }

          </div>
          `

          : `
          <div class="notice dangertext">
            CREATE ARCHER LIST
          </div>
          `
      }


      <div class="add-row">

        <input
          id="newArcher"
          placeholder="New archer name"
        >


        <button
          class="btn soft"
          onclick="
            addArcher()
          "
        >
          + ADD
        </button>

      </div>
    `;
  }
}


function setMode(mode) {

  syncSetup();


  if (S.setup.mode !== mode) {
    S.setup.timer = false;
    S.setup.lane = false;
    S.setup.group = false;
    S.lanes = {};
    S.groups = {};
  }

  S.setup.mode = mode;


  if (
    mode ===
    "personal"
  ) {

    S.active = [];
  }


  setup();
}


function toggleArcher(name) {

  if (
    S.active.includes(name)
  ) {

    S.active =
      S.active.filter(
        x =>
          x !== name
      );

  } else {

    S.active.push(name);
  }


  setup();
}


function addArcher() {

  const el =
    document.getElementById(
      "newArcher"
    );


  const name =
    el?.value.trim();


  if (!name) {
    return;
  }


  registerArcher(name);


  if (
    !S.active.includes(name)
  ) {

    S.active.push(name);
  }


  setup();
}


function laneHTML() {

  if (
    !S.setup.lane
  ) {

    return "";
  }


  const names =
    S.setup.mode ===
      "team"

      ? S.active

      : [
          "__personal__"
        ];


  return `
    <div class="lane-box">

      <b>
        Lane No.
      </b>


      ${
        names.length

          ? names
              .map(
                n => `
                <div class="lane-row">

                  <span>
                    ${
                      n ===
                      "__personal__"

                        ? esc(
                            defaultArcher() ||
                            "Archer"
                          )

                        : esc(n)
                    }
                  </span>


                  <input
                    data-lane="${esc(n)}"
                    type="number"
                    min="1"
                    value="${
                      esc(
                        S.lanes[n] ||
                        ""
                      )
                    }"
                    oninput="
                      S.lanes[
                        this.dataset.lane
                      ]=
                      this.value
                    "
                  >

                </div>
                `
              )
              .join("")

          : `
          <small>
            Select active archers first.
          </small>
          `
      }

    </div>
  `;
}



function groupHTML() {

  if (!S.setup.group) return "";

  const names =
    S.setup.mode === "team"
      ? S.active
      : ["__personal__"];

  return `
    <div class="lane-box group-box">
      <b>Group No.</b>
      ${
        names.length
          ? names.map(n => `
              <div class="lane-row">
                <span>${n === "__personal__" ? esc(defaultArcher() || "Archer") : esc(n)}</span>
                <input
                  data-group="${esc(n)}"
                  type="number"
                  min="1"
                  value="${esc(S.groups[n] || "")}"
                  oninput="S.groups[this.dataset.group]=this.value"
                >
              </div>
            `).join("")
          : `<small>Select active archers first.</small>`
      }
    </div>
  `;
}


/* =========================================================
   PRESETS
   ========================================================= */

function presetDisplay(p) {
  const type=String(p.practiceType||"target").toLowerCase();
  const game=type==="3d"||type==="2d";
  const multi=!game&&p.distanceMode==="multiple"&&Array.isArray(p.multi?.distances);
  const distances=multi?p.multi.distances.slice(0,Math.max(1,Number(p.multi.count)||p.multi.distances.length)).map(Number).filter(Number.isFinite):[];
  const dist=p.multi?.roundMode==='one'&&multi?p.multi.roundDistances.slice(0,p.rounds).join('/')+'M':game?`${p.gameMinDistance??5}~${p.gameMaxDistance??30}M`:distances.length?distances.join("/")+"M":String(p.distance??30)+"M";
  const cp=p.multi?.roundMode==='one'&&multi?p.multi.roundEnds.slice(0,p.rounds).join('/')+'E':game?String(p.checkPoints??p.ends??20)+"CP":multi&&p.multi?.endsByDistance?.length?p.multi.endsByDistance.slice(0,distances.length).join("/")+"E":String(p.ends??6)+"E";
  const matrix=String(p.matrix||"");
  const values=typeof matrices==="function"?matrices()[matrix]:null;
  const matrixText=Array.isArray(values)?values.map(String).filter(x=>x!=="M").join(", "):matrix;
  return esc((game?type.toUpperCase()+" • ":"")+dist+(game?"":" • "+(p.target??80)+"CM")+" • "+(p.arrows??6)+"A × "+cp+" × "+(p.rounds??1)+"R"+(matrixText?" • "+matrixText:""));
}
function presetMatch(p) {

  return [
    "distance",
    "target",
    "rounds",
    "ends",
    "arrows",
    "matrix",
    "timer",
    "lane"
  ].every(
    k =>
      String(
        p[k]
      ) ===
      String(
        S.setup[k]
      )
  );
}


function applyPreset(i) {

  syncSetup();


  // Presets describe shooting format, not the user's selected practice mode.
  const currentMode = S.setup.mode;
  Object.assign(S.setup, JSON.parse(JSON.stringify(S.presets[i])));
  S.setup.mode = currentMode;



  editingPreset =
    null;


  setup();
}


function editPreset(i) {

  syncSetup();


  editingPreset =
    i;


  Object.assign(
    S.setup,
    JSON.parse(JSON.stringify(S.presets[i]))
  );


  setup();
}


function presetEditor() {

  const p =
    S.presets[
      editingPreset
    ];


  return `
    <div class="preset-editor">

      <b>
        EDIT PRESET
      </b>


      <input
        id="editPresetName"
        value="${esc(p.name)}"
      >


      <label>
        Scoring Matrix
      </label>


      <select id="editPresetMatrix">

        ${
          Object
            .keys(
              matrices()
            )
            .map(
              n => `
              <option
                ${
                  n ===
                  S.setup.matrix
                    ? "selected"
                    : ""
                }
              >
                ${esc(n)}
              </option>
              `
            )
            .join("")
        }

      </select>


      <p class="help">
        Change Format, Timer, Lane or Matrix
        above, then Update.
      </p>


      <div class="row">

        <button
          class="btn primary"
          onclick="
            updatePreset()
          "
        >
          UPDATE PRESET
        </button>


        <button
          class="btn soft"
          onclick="
            editingPreset=null;
            setup()
          "
        >
          CANCEL
        </button>

      </div>

    </div>
  `;
}


function updatePreset() {

  syncSetup();


  S.setup.matrix =
    document.getElementById(
      "editPresetMatrix"
    ).value;


  const name =
    document.getElementById(
      "editPresetName"
    ).value.trim() ||
    "Practice Preset";


  S.presets[
    editingPreset
  ] = {
    ...JSON.parse(JSON.stringify(S.setup)),
    name
  };


  save();


  editingPreset =
    null;


  setup();
}


function deletePreset(i) {

  if (
    !confirm(
      "Delete this preset?"
    )
  ) {

    return;
  }


  S.presets.splice(
    i,
    1
  );


  save();


  setup();
}


function refreshSetupAt(id, focusField = false) {
  const y = window.scrollY;
  setup();
  requestAnimationFrame(() => {
    window.scrollTo(0, y);
    if (focusField) {
      const el = document.getElementById(id);
      if (el) {
        el.focus({ preventScroll: true });
        const len = el.value?.length || 0;
        try { el.setSelectionRange(len, len); } catch {}
      }
    }
  });
}


function saveQuickPreset() {

  syncSetup();


  const name =
    document.getElementById(
      "newPresetName"
    )?.value.trim();


  if (!name) {

    alert(
      "Enter preset name."
    );

    return;
  }


  S.presets.push({
    ...JSON.parse(JSON.stringify(S.setup)),
    name
  });


  save();


  savePresetOpen =
    false;


  setup();
}


/* =========================================================
   MATRIX MANAGER
   ========================================================= */

function matrixManager() {

  page(
    `
    ${head("SCORING MATRIX")}


    <section class="card">

      <div class="section">
        ADD / EDIT MATRIX
      </div>


      <input
        id="matrixName"
        placeholder="Matrix name"
      >


      <div class="matrix-point-grid">

        ${
          [
            "X",
            "10",
            "9",
            "8",
            "7",
            "6",
            "5",
            "4",
            "3",
            "2",
            "1",
            "M"
          ]
            .map(
              v => `
              <label class="matrix-point">

                <input
                  type="checkbox"
                  value="${v}"
                  ${
                    v === "M"
                      ? "checked disabled"
                      : ""
                  }
                >

                <span>
                  ${v}
                </span>

              </label>
              `
            )
            .join("")
        }

      </div>


      <div class="row">

        <button
          class="btn green"
          onclick="
            saveMatrix()
          "
        >
          SAVE MATRIX
        </button>


        <button
          class="btn soft"
          onclick="
            setup()
          "
        >
          CANCEL
        </button>

      </div>

    </section>


    <section class="card">

      <div class="section">
        CUSTOM MATRICES
      </div>


      ${
        Object
          .keys(
            S.customMatrices
          )
          .length

          ? Object
              .keys(
                S.customMatrices
              )
              .map(
                name => `
                <div class="matrix-list-row">

                  <button
                    class="matrix-list-select"
                    onclick="
                      S.setup.matrix=
                      '${escAttr(name)}';
                      rerenderKeepScroll(setup)
                    "
                  >

                    <b>
                      ${esc(name)}
                    </b>

                    <small>
                      ${
                        S.customMatrices[
                          name
                        ].join(", ")
                      }
                    </small>

                  </button>


                  <button
                    class="matrix-delete" title="Delete matrix" aria-label="Delete matrix"
                    onclick="
                      deleteMatrix(
                        '${escAttr(name)}'
                      )
                    "
                  >🗑️</button>

                </div>
                `
              )
              .join("")

          : `
          <p class="help">
            No custom matrices yet.
          </p>
          `
      }

    </section>
    `,
    "matrixManager"
  );
}


function saveMatrix() {

  const name =
    document.getElementById(
      "matrixName"
    ).value.trim();


  let points = [
    ...document
      .querySelectorAll(
        ".matrix-point-grid input:checked"
      )
  ].map(
    x =>
      x.value
  );


  if (!name) {

    alert(
      "Enter matrix name."
    );

    return;
  }


  if (
    !points.includes(
      "M"
    )
  ) {

    points.push(
      "M"
    );
  }


  S.customMatrices[
    name
  ] =
    points;


  S.setup.matrix =
    name;


  save();


  setup();
}


function deleteMatrix(name) {

  if (
    !confirm(
      "Delete matrix?"
    )
  ) {

    return;
  }


  delete S.customMatrices[
    name
  ];


  if (
    S.setup.matrix ===
    name
  ) {

    S.setup.matrix =
      "10-1, X";
  }


  save();


  matrixManager();
}


/* =========================================================
   ARCHER MANAGER
   ========================================================= */

function archerManager() {

  page(
    `
    ${head("ARCHER LIST")}


    <section class="card">

      ${
        S.archers.length

          ? S.archers
              .map(
                n => `
                <label class="manage-archer-row">

                  <input
                    type="checkbox"
                    value="${esc(n)}"
                  >

                  <span>
                    ${esc(n)}
                  </span>

                </label>
                `
              )
              .join("")

          : `
          <p>
            No archers.
          </p>
          `
      }


      <div class="row">

        <button
          class="btn danger"
          onclick="
            deleteArchers()
          "
        >
          DELETE SELECTED
        </button>


        <button
          class="btn soft"
          onclick="
            setup()
          "
        >
          DONE
        </button>

      </div>


      <p class="help">
        Deleting an Archer List name does not
        delete Practice History.
      </p>

    </section>
    `,
    "archerManager"
  );
}


function deleteArchers() {

  const selected = [
    ...document
      .querySelectorAll(
        ".manage-archer-row input:checked"
      )
  ].map(
    x =>
      x.value
  );


  if (
    !selected.length
  ) {

    return;
  }


  if (
    !confirm(
      "Delete selected archer(s)?"
    )
  ) {

    return;
  }


  S.archers =
    S.archers.filter(
      n =>
        !selected.includes(n)
    );


  S.active =
    S.active.filter(
      n =>
        !selected.includes(n)
    );


  if (
    selected.includes(
      defaultArcher()
    )
  ) {

    localStorage.removeItem(
      "as_default_archer"
    );
  }


  save();


  archerManager();
}


/* =========================================================
   GPS
   ========================================================= */

function captureLocation(session) {

  session.location = "";


  if (
    !S.gps ||
    !navigator.geolocation
  ) {

    saveUnfinished();

    return;
  }


  navigator.geolocation
    .getCurrentPosition(

      async position => {

        const lat =
          position.coords.latitude;

        const lon =
          position.coords.longitude;


                  session.coords = {
          lat,
          lon
        };

        saveUnfinished();

      },

      () => {
        session.location = "";
        saveUnfinished();
      },

      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 300000
      }
    );
}


/* =========================================================
   SESSION CREATION
   ========================================================= */

function makeScoreArray() {

  return Array.from(
    {
      length: S.setup.rounds
    },
    (_,ri) =>
      Array.from(
        {
          length: endsForRound(ri+1)
        },
        () =>
          Array(
            S.setup.arrows
          ).fill("")
      )
  );
}


function makeLockArray() {

  return Array.from(
    {
      length: S.setup.rounds
    },
    (_,ri) =>
      Array(
        endsForRound(ri+1)
      ).fill(false)
  );
}


function startSession() {

  syncSetup();


  let names = [];


  if (
    S.setup.mode ===
    "personal"
  ) {

    const el =
      document.getElementById(
        "archerName"
      );

    const name =
      el?.value.trim();


    if (!name) {

      alert(
        "Enter archer name."
      );

      return;
    }


    registerArcher(name);


    names = [
      name
    ];


    if (
      S.setup.lane
    ) {

      S.lanes[name] =
        S.lanes[
          "__personal__"
        ] || "";
    }

  } else {

    names = [
      ...S.active
    ];


    if (
      !names.length
    ) {

      alert(
        "Select at least one active archer."
      );

      return;
    }
  }


  if (
    S.setup.rounds < 1 ||
    S.setup.ends < 1 ||
    S.setup.arrows < 1
  ) {

    alert(
      "Rounds, Ends and Arrows must be at least 1."
    );

    return;
  }


  if (S.setup.practiceType !== "target") {
    S.setup.checkPoints = Math.max(1, Number(S.setup.checkPoints) || 20);
    S.setup.ends = S.setup.checkPoints;
    S.setup.distanceMode = "single";
    S.setup.gameMinDistance = Math.max(1, Number(S.setup.gameMinDistance) || 5);
    S.setup.gameMaxDistance = Math.max(S.setup.gameMinDistance, Number(S.setup.gameMaxDistance) || 30);
  }

  if (S.setup.distanceMode === "multiple" && S.setup.practiceType === "target") {
    const m = ensureMultiSetup();
    S.setup.ends = multiTotalEnds();
    if (S.setup.timer && m.timeEnd) {
      S.timer.shoot = m.timeEnd;
      put("as_timer", S.timer);
    }
  }

  const now =
    new Date()
      .toISOString();


  S.session = {

    id:
      Date.now(),

    date:
      now,

    lastSaved:
      now,

    title:
      "Archery Detailed Results",

    idx:
      0,

    currentRound:
      1,

    currentEnd:
      1,

    roundReady:
      false,

    location:
      "",

    coords:
      null,

    setup: {
      ...S.setup
    },

    lanes: {
      ...S.lanes
    },

    groups: {
      ...S.groups
    },

    archers:
      names.map(
        name => ({

          name,

          r: 1,

          e: 1,

          scores:
            makeScoreArray(),

          locked:
            makeLockArray(),

          joinedAtRound:
            1,

          joinedAtEnd:
            1

        })
      )
  };


  editMode =
    false;

  editEnd =
    null;

  editDirty =
    false;

  selectedScoreCell =
    null;


  saveUnfinished();


  captureLocation(
    S.session

      );


  scoring();
}


/* =========================================================
   SESSION NORMALIZATION
   ========================================================= */

function normalizeSession() {

  if (
    !S.session
  ) {

    return;
  }


  if (
    !S.session.setup
  ) {

    S.session.setup = {
      ...S.setup
    };
  }


  S.setup = {
    ...DEFAULT_SETUP,
    ...S.session.setup,
    ...S.setup
  };


  if (
    !Array.isArray(
      S.session.archers
    )
  ) {

    S.session.archers = [];
  }


  if (
    typeof S.session.idx !==
    "number"
  ) {

    S.session.idx = 0;
  }


  if (
    !S.session.currentRound
  ) {

    S.session.currentRound =
      S.session.archers[
        S.session.idx
      ]?.r || 1;
  }


  if (
    !S.session.currentEnd
  ) {

    S.session.currentEnd =
      S.session.archers[
        S.session.idx
      ]?.e || 1;
  }


  if (
    typeof S.session.roundReady !==
    "boolean"
  ) {

    S.session.roundReady =
      false;
  }


  S.session.archers
    .forEach(a => {

      if (
        !Array.isArray(
          a.scores
        )
      ) {

        a.scores = [];
      }


      while (
        a.scores.length <
        S.setup.rounds
      ) {

        a.scores.push(
          Array.from(
            {
              length:
                endsForRound(a.scores.length+1)
            },
            () =>
              Array(
                S.setup.arrows
              ).fill("")
          )
        );
      }


      if (
        a.scores.length >
        S.setup.rounds
      ) {

        a.scores.length =
          S.setup.rounds;
      }


      a.scores =
        a.scores.map(
          (round,roundIndex) => {

            if (
              !Array.isArray(
                round
              )
            ) {

              round = [];
            }


            while (
              round.length <
              endsForRound(roundIndex+1)
            ) {

              round.push(
                Array(
                  S.setup.arrows
                ).fill("")
              );
            }


            if (
              round.length >
              endsForRound(roundIndex+1)
            ) {

              round.length =
                endsForRound(roundIndex+1);
            }


            return round.map(
              end => {

                if (
                  !Array.isArray(
                    end
                  )
                ) {

                  end = [];
                }


                while (
                  end.length <
                  S.setup.arrows
                ) {

                  end.push("");
                }


                if (
                  end.length >
                  S.setup.arrows
                ) {

                  end.length =
                    S.setup.arrows;
                }


                return end;
              }
            );
          }
        );


      if (
        !Array.isArray(
          a.locked
        )
      ) {

        a.locked = [];
      }


      while (
        a.locked.length <
        S.setup.rounds
      ) {

        a.locked.push(
          Array(
            endsForRound(a.locked.length+1)
          ).fill(false)
        );
      }


      if (
        a.locked.length >
        S.setup.rounds
      ) {

        a.locked.length =
          S.setup.rounds;
      }


      a.locked =
        a.locked.map(
          (round,roundIndex) => {

            if (
              !Array.isArray(
                round
              )
            ) {

              round = [];
            }


            while (
              round.length <
              endsForRound(roundIndex+1)
            ) {

              round.push(
                false
              );
            }


            if (
              round.length >
              endsForRound(roundIndex+1)
            ) {

              round.length =
                endsForRound(roundIndex+1);
            }


            return round;
          }
        );


      a.r =
        Math.max(
          1,
          Math.min(
            Number(a.r) || 1,
            S.setup.rounds
          )
        );


      a.e =
        Math.max(
          1,
          Math.min(
            Number(a.e) || 1,
            endsForRound(a.r)
          )
        );
    });


  if (
    S.session.idx >=
    S.session.archers.length
  ) {

    S.session.idx = 0;
  }
}


/* =========================================================
   SCORING HELPERS
   ========================================================= */

function activeArcher() {

  if (
    !S.session
  ) {

    return null;
  }


  return (
    S.session.archers[
      S.session.idx
    ] ||
    null
  );
}


function currentRoundNo() {

  return (
    S.session?.currentRound ||
    activeArcher()?.r ||
    1
  );
}


function currentEndNo() {

  return (
    S.session?.currentEnd ||
    activeArcher()?.e ||
    1
  );
}


function getEnd(
  archer,
  round,
  end
) {

  return (
    archer?.scores?.[
      round - 1
    ]?.[
      end - 1
    ] ||
    []
  );
}


function endLocked(
  archer,
  round,
  end
) {

  return !!(
    archer?.locked?.[
      round - 1
    ]?.[
      end - 1
    ]
  );
}


function endComplete(
  archer,
  round,
  end
) {

  const values =
    getEnd(
      archer,
      round,
      end
    );


  return (
    values.length ===
      S.setup.arrows &&
    values.every(
      v =>
        v !== ""
    )
  );
}


function endHasScore(
  archer,
  round,
  end
) {

  return getEnd(
    archer,
    round,
    end
  ).some(
    v =>
      v !== ""
  );
}


function endTotal(
  archer,
  round,
  end
) {

  return getEnd(
    archer,
    round,
    end
  ).reduce(
    (sum, v) =>
      sum +
      scoreValue(v),
    0
  );
}


function archerRoundComplete(
  archer,
  round
) {
  if (archer?.retired) return true;

  for (
    let e = 1;
    e <= endsForRound(round);
    e++
  ) {

    if (
      !endLocked(
        archer,
        round,
        e
      )
    ) {

      return false;
    }
  }


  return true;
}


function allArchersRoundComplete(
  round
) {

  return (
    S.session.archers.length >
      0 &&
    S.session.archers.every(
      a =>
        archerRoundComplete(
          a,
          round
        )
    )
  );
}


function allSessionComplete() {

  if (
    !S.session?.archers?.length
  ) {

    return false;
  }


  return S.session.archers
    .every(
      a => {

        for (
          let r = 1;
          r <= S.setup.rounds;
          r++
        ) {

          if (
            !archerRoundComplete(
              a,
              r
            )
          ) {

            return false;
          }
        }


        return true;
      }
    );
}


function nextEmptyArrowIndex(
  archer,
  round,
  end
) {

  return getEnd(
    archer,
    round,
    end
  ).findIndex(
    v =>
      v === ""
  );
}


function scoreMetrics(
  archer
) {

  let total = 0;

  let x = 0;

  let ten = 0;

  let arrowsShot = 0;

  const rounds = [];


  for (
    let r = 0;
    r < S.setup.rounds;
    r++
  ) {

    let rt = 0;


    for (
      let e = 0;
      e < endsForRound(r+1);
      e++
    ) {

      const end =
        archer.scores?.[
          r
        ]?.[
          e
        ] || [];


      end.forEach(
        v => {

          if (
            v === ""
          ) {

            return;
          }


          arrowsShot++;


          const pts =
            scoreValue(v);


          total += pts;

          rt += pts;


          if (
            v === "X"
          ) {

            x++;
          }


          if (
            v === "10"
          ) {

            ten++;
          }
        }
      );
    }


    rounds.push(rt);
  }


  const max =
    Array.from({length:S.setup.rounds},(_,i)=>endsForRound(i+1)).reduce((a,b)=>a+b,0) *
    S.setup.arrows *
    maxPointForMatrix(
      S.setup.matrix
    );


  const avg =
    arrowsShot
      ? total /
        arrowsShot
      : 0;


  const score =
    max
      ? total /
        max *
        100
      : 0;


  return {
    total,
    x,
    ten,
    arrowsShot,
    rounds,
    max,
    avg,
    score
  };
}


function currentRanking() {

  if (
    !S.session
  ) {

    return [];
  }


  return S.session.archers
    .map(
      (
        archer,
        index
      ) => ({

        archer,

        index,

        metrics:
          scoreMetrics(
            archer
          )

      })
    )
    .sort(
      (a, b) =>

        Number(!!a.archer.retired)-Number(!!b.archer.retired) ||
        b.metrics.total -
          a.metrics.total ||

        b.metrics.x -
          a.metrics.x ||

        b.metrics.ten -
          a.metrics.ten ||

        a.archer.name
          .localeCompare(
            b.archer.name
          )
    );
}


/* =========================================================
   SCORING PAGE
   ========================================================= */

function scoring() {
  if (!S.session) {
    setup();
    return;
  }

  normalizeSession();
  ensureActiveRosterPosition();

  const a = activeArcher();
  if (!a) {
    setup();
    return;
  }

  const previousGrid = document.querySelector(".score-grid-scroll");
  const previousTabs = document.querySelector(".archer-tabs");
  const savedGridScroll = previousGrid ? previousGrid.scrollTop : 0;
  const savedTabScroll = previousTabs ? previousTabs.scrollLeft : 0;

  const round = currentRoundNo();
  const end = currentEndNo();

  a.r = round;
  a.e = end;

  const count = S.session.archers.length;
  const locked = endLocked(a, round, end);
  const complete = endComplete(a, round, end);
  const roundComplete = allArchersRoundComplete(round);
  // A previously finished round can become incomplete after adding Ends.
  if (!roundComplete) S.session.roundReady = false;
  const sessionComplete = allSessionComplete();

  const archerChanged = lastScoringArcherIndex !== S.session.idx;
  const endChanged = lastScoringEnd !== end;

  page(
    `
    <div class="scoring-page scoring-compact">
      <header class="score-header compact-score-header">
        <button
          class="score-header-action score-edit-top"
          onclick="beginEditEnd()"
          ${a.retired?"disabled":""}
        >
          <span class="score-action-icon">✎</span>
          <small>${editMode && editEnd ? "Update" : "Edit"}</small>
        </button>

        <div class="score-head-title">
          <b>${S.setup.practiceType !== "target" ? `${S.setup.practiceType.toUpperCase()} GAME${S.setup.group && (S.session.groups?.[a.name] || S.session.groups?.["__personal__"]) ? ` • GROUP ${esc(S.session.groups?.[a.name] || S.session.groups?.["__personal__"])}` : ""}` : `${currentPracticeDistance(round, end)}M • TF ${S.setup.target}CM`}</b>
          <small>${S.setup.practiceType !== "target" ? `CP ${completedCPCount(a, round)}/${S.setup.checkPoints || S.setup.ends}` : window.fixedRoundView?.() ? "" : (S.setup.distanceMode === "multiple" ? `END ${end - currentDistanceBlock(round,end).start + 1}/${currentDistanceBlock(round,end).ends}` : `END ${end}/${S.setup.ends}`)}${window.fixedRoundView?.() ? "" : " • "}ROUND ${round}/${S.setup.rounds}${S.setup.lane && S.session.lanes?.[a.name] ? ` • LANE ${esc(S.session.lanes[a.name])}` : ""}</small>
        </div>

        <button
          class="score-header-action score-undo-top"
          onclick="undoArrow()"
          ${a.retired || locked && !editMode ? "disabled" : ""}
        >
          <span class="score-action-icon">↶</span>
          <small>Undo</small>
        </button>
      </header>

      ${count > 1 ? archerTabs() : ""}

      <div class="score-name-row compact-name-row">
        <div class="score-current-name">${esc(a.name)}${a.retired?" · RET":""}</div>

        <div class="score-name-actions">
          ${
            S.session.roundReady && round < S.setup.rounds
              ? `<button class="round-next-btn" onclick="startNextRound()">ROUND ${round + 1}</button>`
              : ""
          }
          ${
            S.setup.timer
              ? `<button class="score-timer-btn" onclick="timerPage()" title="Timer">⏱</button>`
              : ""
          }
        </div>
      </div>

      <div class="score-grid-scroll compact-grid-scroll">
        ${scoreGrid(a)}
      </div>

      <div class="score-bottom-area compact-score-bottom">
        ${
          !a.retired && ((editMode && editEnd) || (!editMode && !S.session.roundReady && !sessionComplete))
            ? keypadHTML(a, round, end, locked)
            : ""
        }

        ${scoreActionHTML(
          a,
          round,
          end,
          complete,
          locked,
          roundComplete,
          sessionComplete
        )}

        ${bottomNavHTML()}
      </div>
    </div>
    `,
    "scoring"
  );

  requestAnimationFrame(() => {
    const grid = document.querySelector(".score-grid-scroll");
    const tabs = document.querySelector(".archer-tabs");

    if (grid) {
      if (endChanged) {
        document.querySelector(".score-end-row.current, .score-end-row.active")?.scrollIntoView({
          behavior: "auto",
          block: "nearest"
        });
      } else {
        grid.scrollTop = savedGridScroll;
      }
    }

    if (tabs) {
      if (archerChanged) {
        document.querySelector(".archer-tab.active")?.scrollIntoView({
          behavior: "auto",
          inline: "center",
          block: "nearest"
        });
      } else {
        tabs.scrollLeft = savedTabScroll;
      }
    }

    lastScoringArcherIndex = S.session.idx;
    lastScoringEnd = end;
  });
}


function archerTabs() {
  return `
    <div class="archer-tabs compact-archer-tabs">
      ${S.session.archers
        .map(
          (a, i) => `
            <button
              class="archer-tab ${i === S.session.idx ? "active" : ""}"
              onclick="selectArcher(${i})" ${a.retired?"disabled":""}
            >
              <span>${esc(a.name)}${a.retired?" · RET":""}</span>
            </button>
          `
        )
        .join("")}
    </div>
  `;
}


function selectArcher(i) {
  if (!S.session?.archers?.[i] || S.session.archers[i].retired) return;

  if (editMode && editDirty && !confirm("Discard unsaved edits?")) return;

  editMode = false;
  editDirty = false;
  editEnd = null;
  selectedScoreCell = null;

  S.session.idx = i;

  const a = S.session.archers[i];
  S.session.currentRound = a.r || 1;
  S.session.currentEnd = a.e || 1;

  saveUnfinished();
  scoring();
}


function cumulativeEndTotal(a, round, endNo) {
  let total = 0;

  for (let e = 1; e <= endNo; e++) {
    total += endTotal(a, round, e);
  }

  return total;
}


function completedCPCount(a, roundNo = currentRoundNo()) {
  if (!a || S.setup.practiceType === "target") return 0;
  const total = Math.max(1, Number(S.setup.checkPoints || S.setup.ends) || 1);
  let done = 0;
  for (let cp = 1; cp <= total; cp++) {
    if (endLocked(a, roundNo, cp)) done++;
  }
  return done;
}

function scoreGrid(a) {
  const round = currentRoundNo();
  const activeEnd = currentEndNo();
  const block = S.setup.distanceMode === "multiple" ? currentDistanceBlock(round, activeEnd) : null;
  const firstEnd = block ? block.start : 1;
  const lastEnd = block ? block.end : S.setup.ends;

  const isGame = S.setup.practiceType !== "target";
  const header = `<div class="score-grid-header"><div class="score-end-head">${isGame ? "CP" : ""}</div>${Array.from({ length: S.setup.arrows }, (_, i) => `<div>${i + 1}</div>`).join("")}<div>${isGame ? "CP TOTAL" : "END"}</div><div>TOTAL</div></div>`;
  const rows = Array.from({ length: lastEnd - firstEnd + 1 }, (_, ei) => {
    const endNo = firstEnd + ei;
    const displayEnd = block ? ei + 1 : endNo;
    const values = getEnd(a, round, endNo);
    const locked = endLocked(a, round, endNo);
    const isCurrent = endNo === activeEnd && a === activeArcher();
    const isEdit = editMode && editEnd === endNo;
    const nextEmpty = values.findIndex(v => v === "");
    return `<div class="score-end-row ${isCurrent ? "current" : ""} ${locked ? "locked" : ""} ${isEdit ? "editing" : ""}" onclick="selectEndRow(${endNo})">
      <div class="end-number">${displayEnd}</div>
      ${values.map((v, ai) => {
        const manuallySelected = selectedScoreCell && selectedScoreCell.end === endNo && selectedScoreCell.arrow === ai;
        const autoSelected = isCurrent && !locked && !selectedScoreCell && nextEmpty === ai;
        return `<button class="score-cell ${scoreClass(v)} ${(manuallySelected || autoSelected) ? "selected" : ""}" onclick="event.stopPropagation(); selectScoreCell(${endNo}, ${ai})">${v || ""}</button>`;
      }).join("")}
      <div class="end-total">${endHasScore(a, round, endNo) ? endTotal(a, round, endNo) : ""}</div>
      <div class="running-total">${endHasScore(a, round, endNo) ? cumulativeEndTotal(a, round, endNo) : ""}</div>
    </div>`;
  }).join("");
  return `<div class="score-grid" style="--arrow-count:${S.setup.arrows};">${header}${rows}</div>`;
}

function selectEndRow(endNo) {
  const a = activeArcher();
  if (!a || a.retired) return;

  const round = currentRoundNo();
  const current = currentEndNo();
  const locked = endLocked(a, round, endNo);

  // NORMAL SCORING MODE:
  // Only the current open End is available. Previous submitted Ends and
  // future Ends stay locked until the user deliberately presses Edit.
  if (!editMode) {
    if (endNo !== current || locked) return;
    selectedScoreCell = null;
    return;
  }

  // EDIT SELECTION MODE:
  // Only a previously submitted End may be selected for editing.
  if (!locked) return;

  if (editDirty && editEnd !== endNo && !confirm("Discard unsaved edits?")) return;

  S.session.currentEnd = endNo;
  a.r = round;
  a.e = endNo;
  editEnd = endNo;
  editDirty = false;
  selectedScoreCell = null;

  saveUnfinished();
  scoring();
}

function selectScoreCell(endNo, arrowIndex) {
  const a = activeArcher();
  if (!a || a.retired) return;

  const round = currentRoundNo();
  const current = currentEndNo();
  const locked = endLocked(a, round, endNo);

  // Normal mode: only cells in the current open End can receive scores.
  if (!editMode) {
    if (endNo !== current || locked) return;
  } else {
    // Edit mode: only submitted Ends can be selected/edited.
    if (!locked) return;

    if (editDirty && editEnd !== endNo && !confirm("Discard unsaved edits?")) return;

    if (editEnd !== endNo) {
      S.session.currentEnd = endNo;
      a.r = round;
      a.e = endNo;
      editEnd = endNo;
      editDirty = false;
    }
  }

  selectedScoreCell = {
    end: endNo,
    arrow: arrowIndex
  };

  saveUnfinished();
  scoring();
}


/* =========================================================
   KEYPAD
   ========================================================= */

function keypadHTML(a, round, end, locked) {
  if (locked && !editMode) return "";

  const points = matrices()[S.setup.matrix] || MATRIX_DEFAULTS["10-1, X"];

  return `
    <div class="score-keypad">
      ${points
        .map(
          v => `
            <button
              class="key-score ${scoreClass(v)}"
              onclick="enterScore('${escAttr(v)}')"
            >
              ${v}
            </button>
          `
        )
        .join("")}
    </div>
  `;
}


function enterScore(value) {
  const a = activeArcher();
  if (!a || a.retired) return;

  const round = currentRoundNo();
  const end = currentEndNo();
  const locked = endLocked(a, round, end);

  if (locked && !editMode) return;

  const values = getEnd(a, round, end);
  let index = -1;

  if (selectedScoreCell && selectedScoreCell.end === end) {
    index = selectedScoreCell.arrow;
  } else {
    index = values.findIndex(v => v === "");
  }

  if (index < 0 || index >= S.setup.arrows) return;

  values[index] = value;

  if (editMode) editDirty = true;

  const next = values.findIndex((v, i) => i > index && v === "");

  selectedScoreCell = next >= 0 ? { end, arrow: next } : null;

  saveUnfinished();
  scoring();
}


/* =========================================================
   SUBMIT / EDIT END
   ========================================================= */

function scoreActionHTML(
  a,
  round,
  end,
  complete,
  locked,
  roundComplete,
  sessionComplete
) {
  if (editMode && editEnd === end) {
    return `
      <button
        class="score-main-action update"
        onclick="updateEditedEnd()"
        ${complete ? "" : "disabled"}
      >
        UPDATE ${S.setup.practiceType !== "target" ? `CP ${end}` : `END ${end}`}
      </button>
    `;
  }

  if (editMode && !editEnd) {
    return `<div class="score-locked-message">SELECT A SUBMITTED END TO EDIT</div>`;
  }

  if (sessionComplete) {
    if (S.session?.savedToHistory) {
      return `
        <button class="score-main-action finish-session" onclick="detailedResult(0, 'scoring')">
          VIEW DETAILED RESULT
        </button>
      `;
    }

    return `
      <button class="score-main-action finish-session" onclick="finishSession()">
        FINISH PRACTICE SESSION 🏁
      </button>
    `;
  }

  if (S.session.roundReady) {
    return `<div class="round-ready-message">ROUND ${round} COMPLETED</div>`;
  }

  if (roundComplete) {
    return `
      <button class="score-main-action finish-round" onclick="finishRound()">
        FINISH ROUND ${round}
      </button>
    `;
  }

  if (locked) {
    return `<div class="score-locked-message">${S.setup.practiceType !== "target" ? `CP ${end}` : `END ${end}`} SUBMITTED</div>`;
  }

  return `
    <button
      class="score-main-action submit-end"
      onclick="submitCurrentEnd()"
      ${complete ? "" : "disabled"}
    >
      ${S.setup.practiceType !== "target" ? `SUBMIT CP${end}` : `SUBMIT END ${end}`} (${esc(a.name).toUpperCase()})
    </button>
  `;
}


function submitCurrentEnd() {
  const a = activeArcher();
  if (!a || a.retired) return;

  const round = currentRoundNo();
  const end = currentEndNo();

  if (endLocked(a, round, end)) return;

  if (!endComplete(a, round, end)) {
    alert(S.setup.practiceType !== "target" ? "Complete all arrows before submitting this CP." : "Complete all arrows before submitting this End.");
    return;
  }

  a.locked[round - 1][end - 1] = true;

  editMode = false;
  editEnd = null;
  editDirty = false;
  selectedScoreCell = null;

  saveUnfinished();
  moveAfterSubmit();
}


function nextSequentialEndForArcher(archer, round) {
  if (!archer || archer.retired) return null;

  // An archer may only advance in sequence. This is especially important
  // for late joiners: they start from End 1 while the other archers keep
  // their own progress and do not have to wait for them to catch up.
  for (let endNo = 1; endNo <= endsForRound(round); endNo++) {
    if (!endLocked(archer, round, endNo)) {
      const previousComplete =
        endNo === 1 || endLocked(archer, round, endNo - 1);

      if (previousComplete) return endNo;
      return null;
    }
  }

  return null;
}

function nextGameCPAfter(archer, round, afterCP) {
  if (!archer) return null;
  const total = Math.max(1, Number(S.setup.checkPoints || S.setup.ends) || 1);
  for (let cp = Math.max(1, Number(afterCP) + 1); cp <= total; cp++) {
    if (!endLocked(archer, round, cp)) return cp;
  }
  return null;
}

function moveAfterSubmit() {
  const round = currentRoundNo();
  const count = S.session.archers.length;
  const submittedIndex = S.session.idx;
  const submittedArcher = S.session.archers[submittedIndex];

  // 2D / 3D GAME: when a CP is selected manually (for example CP10),
  // continue forward to CP11, CP12, etc. Never jump back to CP1.
  if (S.setup.practiceType !== "target") {
    const submittedCP = currentEndNo();
    const nextCP = nextGameCPAfter(submittedArcher, round, submittedCP);
    submittedArcher.r = round;
    submittedArcher.e = nextCP || submittedCP;

    if (nextCP !== null) {
      S.session.currentRound = round;
      S.session.currentEnd = nextCP;
      saveUnfinished();
      scoring();
      return;
    }

    saveUnfinished();
    scoring();
    return;
  }

  // Keep each archer's End progression independent.
  // Example: Archer 1 can continue to End 4 even when a late Archer 2
  // is still completing End 1, End 2, etc.
  const submittedNextEnd = nextSequentialEndForArcher(submittedArcher, round);
  submittedArcher.r = round;
  submittedArcher.e = submittedNextEnd || endsForRound(round);

  // Continue normal team rotation, but send every archer to THEIR OWN
  // next sequential open End rather than forcing everyone onto one End.
  for (let offset = 1; offset <= count; offset++) {
    const i = (submittedIndex + offset) % count;
    const candidate = S.session.archers[i];
    const candidateEnd = nextSequentialEndForArcher(candidate, round);

    if (candidateEnd !== null) {
      S.session.idx = i;
      candidate.r = round;
      candidate.e = candidateEnd;
      S.session.currentRound = round;
      S.session.currentEnd = candidateEnd;

      saveUnfinished();
      scoring();
      return;
    }
  }

  // No open End remains in this round.
  S.session.idx = submittedIndex;
  S.session.currentRound = round;
  S.session.currentEnd = endsForRound(round);
  submittedArcher.r = round;
  submittedArcher.e = endsForRound(round);

  saveUnfinished();
  scoring();
}

function beginEditEnd() {
  const a = activeArcher();
  if (!a || a.retired) return;

  // If a submitted End has already been selected, the same top button
  // acts as Update. This keeps the button useful without unlocking Ends
  // during normal scoring.
  if (editMode && editEnd) {
    updateEditedEnd();
    return;
  }

  const round = currentRoundNo();
  const hasSubmittedEnd = Array.from({ length: endsForRound(round) }, (_, i) => i + 1)
    .some(endNo => endLocked(a, round, endNo));

  if (!hasSubmittedEnd) return;

  // Enter selection mode only. Do NOT jump to an End automatically.
  // The user must now tap the previous submitted End they want to edit.
  editMode = true;
  editEnd = null;
  editDirty = false;
  selectedScoreCell = null;

  saveUnfinished();
  scoring();
}

function findNextOpenScoringPosition(round) {
  for (let endNo = 1; endNo <= endsForRound(round); endNo++) {
    for (let i = 0; i < S.session.archers.length; i++) {
      const archer = S.session.archers[i];
      if (archer.retired) continue;

      if (!endLocked(archer, round, endNo)) {
        return {
          idx: i,
          end: endNo
        };
      }
    }
  }

  return null;
}


function updateEditedEnd() {
  const a = activeArcher();
  if (!a || a.retired) return;

  const round = currentRoundNo();
  const end = editEnd;

  if (!end) return;

  if (!endComplete(a, round, end)) {
    alert("Complete all arrows before updating this End.");
    return;
  }

  a.locked[round - 1][end - 1] = true;

  const savedIndex = S.session?.savedToHistory ? S.history.findIndex(h => h.id === S.session.id) : -1;
  if (savedIndex >= 0) {
    const synced = JSON.parse(JSON.stringify(S.session));
    delete synced.savedToHistory;
    synced.completedAt = S.history[savedIndex].completedAt || new Date().toISOString();
    synced.setup = { ...S.setup };
    synced.title = S.history[savedIndex].title || synced.title || "Archery Detailed Results";
    synced.note = S.history[savedIndex].note ?? synced.note ?? "";
    S.history[savedIndex] = synced;
    save();
  }

  editMode = false;
  editEnd = null;
  editDirty = false;
  selectedScoreCell = null;

  const next = findNextOpenScoringPosition(round);

  if (next) {
    S.session.idx = next.idx;
    S.session.currentRound = round;
    S.session.currentEnd = next.end;

    const nextArcher = S.session.archers[next.idx];
    nextArcher.r = round;
    nextArcher.e = next.end;
  } else {
    S.session.idx = 0;
    S.session.currentRound = round;
    S.session.currentEnd = endsForRound(round);
  }

  saveUnfinished();
  scoring();
}


/* =========================================================
   ROUND FLOW
   ========================================================= */

function finishRound() {
  const round = currentRoundNo();

  if (!allArchersRoundComplete(round)) {
    alert(`Round ${round} is not complete.`);
    return;
  }

  if (round >= S.setup.rounds) {
    if (allSessionComplete()) scoring();
    return;
  }

  S.session.roundReady = true;
  S.session.idx = Math.max(0,S.session.archers.findIndex(a=>!a.retired));

  saveUnfinished();
  scoring();
}


function startNextRound() {
  if (!S.session?.roundReady) return;

  const current = currentRoundNo();
  const next = current + 1;

  if (next > S.setup.rounds) return;

  S.session.currentRound = next;
  S.session.currentEnd = 1;
  S.session.idx = Math.max(0,S.session.archers.findIndex(a=>!a.retired));
  S.session.roundReady = false;

  S.session.archers.forEach(a => {
    if(a.retired)return;
    a.r = next;
    a.e = 1;
  });

  editMode = false;
  editEnd = null;
  editDirty = false;
  selectedScoreCell = null;

  saveUnfinished();
  scoring();
}



function undoArrow() {
  if (!S.session) return;

  const a = activeArcher();
  if (!a || a.retired) return;

  const round = currentRoundNo();
  const end = currentEndNo();
  const locked = endLocked(a, round, end);

  if (locked && !editMode) return;

  const row = getEnd(a, round, end);
  if (!row) return;

  let index = -1;

  // If the user selected a cell, undo from that cell backwards.
  // Keep the cursor on the cell whose value was removed so the
  // replacement score can be entered immediately.
  if (
    selectedScoreCell &&
    selectedScoreCell.end === end &&
    Number.isInteger(selectedScoreCell.arrow)
  ) {
    for (let i = Math.min(selectedScoreCell.arrow, row.length - 1); i >= 0; i--) {
      if (row[i] !== "" && row[i] != null) {
        index = i;
        break;
      }
    }
  }

  if (index < 0) {
    for (let i = row.length - 1; i >= 0; i--) {
      if (row[i] !== "" && row[i] != null) {
        index = i;
        break;
      }
    }
  }

  if (index < 0) return;

  row[index] = "";
  selectedScoreCell = {
    end,
    arrow: index
  };

  if (editMode) editDirty = true;

  saveUnfinished();
  scoring();
}



/* =========================================================
   BOTTOM NAVIGATION
   ========================================================= */

function bottomNavHTML() {
  const multi = S.setup.distanceMode === "multiple";
  return `<nav class="score-bottom-nav compact-bottom-nav ${multi && S.setup.multi?.roundMode !== "one" ? "six-items" : ""}">
    <button onclick="showExitDialog()"><span class="nav-icon nav-back">‹</span><small>Back</small></button>
    ${multi && S.setup.multi?.roundMode!=='one' ? `<button onclick="manageDistances()"><span class="nav-icon nav-distance">⇆</span><small>Distance</small></button>` : ""}
    <button onclick="manageRounds()"><span class="nav-icon nav-emoji">🔄</span><small>Round</small></button>
    <button onclick="manageEnds()"><span class="nav-icon nav-emoji">🎯</span><small>${S.setup.practiceType !== "target" ? "CP" : "End"}</small></button>
    <button onclick="summary()"><span class="nav-icon nav-emoji">📊</span><small>Summary</small></button>
    <button onclick="manageSessionArchers()" ${S.session?.savedToHistory?"disabled":""}><span class="nav-icon nav-archer">♙</span><small>Archer</small></button>
  </nav>`;
}

function manageDistances() {
  if (!S.session || S.setup.distanceMode !== "multiple" || document.getElementById("manageDistancesDialog")) return;
  const round = currentRoundNo();
  const current = currentDistanceBlock(round, currentEndNo());
  const blocks = multiBlocks(round);
  const overlay = document.createElement("div");
  overlay.id = "manageDistancesDialog";
  overlay.className = "modal-overlay";
  overlay.innerHTML = `<div class="modal-card"><h3>SELECT DISTANCE</h3><div class="round-select-grid distance-select-grid">
    ${blocks.map(b => `<button class="round-select-btn ${current?.distance === b.distance ? "active" : ""}" onclick="selectDistanceBlock(${b.start})">${b.distance}M<br><small>${b.ends} Ends</small></button>`).join("")}
  </div><div class="modal-actions"><button class="btn soft" onclick="closeModal('manageDistancesDialog')">CLOSE</button></div></div>`;
  document.body.appendChild(overlay);
}

function selectDistanceBlock(startEnd) {
  const a = activeArcher();
  if (!a) return;
  const round = currentRoundNo();
  const block = multiBlocks(round).find(b => b.start === Number(startEnd));
  if (!block) return;
  let target = block.start;
  for (let e = block.start; e <= block.end; e++) { if (!endLocked(a, round, e)) { target = e; break; } target = e; }
  S.session.currentEnd = target; a.r = round; a.e = target;
  editMode = false; editEnd = null; editDirty = false; selectedScoreCell = null;
  saveUnfinished(); closeModal("manageDistancesDialog"); scoring();
}

function showExitDialog() {

  if (
    document.getElementById(
      "exitDialog"
    )
  ) {

    return;
  }


  const overlay =
    document.createElement(
      "div"
    );


  overlay.id =
    "exitDialog";


  overlay.className =
    "modal-overlay";


  overlay.innerHTML = `
    <div class="modal-card">

      <h3>
        Leave Scoring?
      </h3>


      <p>
        Do you want to save current scores
        before leaving?
      </p>


      <div class="modal-actions">

        <button
          class="btn green"
          onclick="
            saveAndExit()
          "
        >
          SAVE & EXIT
        </button>


        <button
          class="btn danger"
          onclick="
            discardAndExit()
          "
        >
          DISCARD & EXIT
        </button>


        <button
          class="btn soft"
          onclick="
            closeExitDialog()
          "
        >
          CANCEL
        </button>

      </div>

    </div>
  `;


  document.body.appendChild(
    overlay
  );
}


function closeExitDialog() {

  document.getElementById(
    "exitDialog"
  )?.remove();
}


function saveAndExit() {
  const completed =
    !!S.session &&
    S.session.savedToHistory;

  if (completed) {
    clearUnfinished();
  } else {
    saveUnfinished();
  }

  closeExitDialog();

  S.session = null;
  editMode = false;
  editEnd = null;
  editDirty = false;
  selectedScoreCell = null;

  setup();
}


function discardAndExit() {
  if (document.getElementById("discardSessionDialog")) return;

  const overlay = document.createElement("div");
  overlay.id = "discardSessionDialog";
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <div class="modal-card">
      <h3>Discard Session?</h3>
      <p>Discard this unfinished session and all current scores?</p>
      <div class="modal-actions">
        <button class="btn danger" onclick="confirmDiscardAndExit()">
          DISCARD
        </button>
        <button class="btn soft" onclick="closeModal('discardSessionDialog')">
          CANCEL
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
}

function confirmDiscardAndExit() {
  clearUnfinished();
  closeModal("discardSessionDialog");
  closeExitDialog();

  S.session = null;
  editMode = false;
  editEnd = null;
  editDirty = false;
  selectedScoreCell = null;

  setup();
}


/* =========================================================
   MANAGE ${S.setup.practiceType !== "target" ? "CHECK POINTS" : "ENDS"}
   ========================================================= */

function manageEnds() {

  if (
    document.getElementById(
      "manageEndsDialog"
    )
  ) {

    return;
  }


  const overlay =
    document.createElement(
      "div"
    );


  overlay.id =
    "manageEndsDialog";


  overlay.className =
    "modal-overlay";


  overlay.innerHTML = `
    <div class="modal-card">

      <h3>
        MANAGE ${S.setup.practiceType !== "target" ? "CHECK POINTS" : "ENDS"}
      </h3>


      <div class="stepper">

        <button
          onclick="
            stepModalValue(
              'manageEndValue',
              -1
            )
          "
        >
          −
        </button>


        <strong
          id="manageEndValue"
        >
          ${S.setup.distanceMode==='multiple' && S.setup.multi?.roundMode==='all' ? S.setup.multi.endsByDistance[0] : S.setup.multi?.roundMode==='one' && S.setup.distanceMode==='multiple' ? endsForRound(currentRoundNo()) : S.setup.ends}
        </strong>


        <button
          onclick="
            stepModalValue(
              'manageEndValue',
              1
            )
          "
        >
          +
        </button>

      </div>


      <div class="modal-actions">

        <button
          class="btn primary"
          onclick="
            applyEnds()
          "
        >
          APPLY ${S.setup.practiceType !== "target" ? "CP" : "END"}
        </button>

      </div>

      ${S.setup.practiceType !== "target" ? gameCPSelectorHTML() : ""}

      <div class="modal-actions">
        <button
          class="btn soft"
          onclick="
            closeModal(
              'manageEndsDialog'
            )
          "
        >
          CLOSE
        </button>
      </div>

    </div>
  `;


  bindResizeModalStepper(overlay, "manageEndValue");
  document.body.appendChild(
    overlay
  );
}

function bindResizeModalStepper(overlay, id) {
  const buttons = overlay.querySelectorAll(".stepper button");
  buttons.forEach((button, index) => {
    button.type = "button";
    button.style.touchAction = "manipulation";
    button.removeAttribute("onclick");
    button.addEventListener("click", () => stepModalValue(id, index === 0 ? -1 : 1));
  });
}

function gameCPSelectorHTML() {
  if (!S.session || S.setup.practiceType === "target") return "";

  const a = activeArcher();
  const round = currentRoundNo();
  const current = currentEndNo();
  const total = Math.max(1, Number(S.setup.checkPoints || S.setup.ends) || 1);

  return `
    <div class="cp-select-block">
      <div class="round-select-title">SELECT CP</div>
      <div class="cp-select-grid">
        ${Array.from({ length: total }, (_, i) => {
          const cp = i + 1;
          const complete = !!a && endLocked(a, round, cp);
          const active = cp === current;
          return `<button
            class="cp-select-btn ${complete ? "complete" : ""} ${active ? "active" : ""}"
            onclick="selectGameCP(${cp})"
            aria-label="Select CP ${cp}${complete ? ', complete' : ''}"
          >CP${cp}</button>`;
        }).join("")}
      </div>
      <div class="cp-select-note"><span class="cp-green-dot"></span> Green = Completed</div>
    </div>
  `;
}

function selectGameCP(cpNo) {
  if (!S.session || S.setup.practiceType === "target") return;

  const a = activeArcher();
  if (!a) return;

  const total = Math.max(1, Number(S.setup.checkPoints || S.setup.ends) || 1);
  const cp = Math.max(1, Math.min(Number(cpNo) || 1, total));
  const round = currentRoundNo();

  if (editMode && editDirty && !confirm("Discard unsaved edits?")) return;

  editMode = false;
  editEnd = null;
  editDirty = false;
  selectedScoreCell = null;

  S.session.currentEnd = cp;
  a.r = round;
  a.e = cp;

  saveUnfinished();
  closeModal("manageEndsDialog");
  scoring();
}

function stepModalValue(
  id,
  delta
) {

  const el =
    document.getElementById(
      id
    );


  if (!el) {
    return;
  }


  const current =
    Number(
      el.textContent
    ) || 1;


  el.textContent =
    Math.max(
      1,
      current + delta
    );
}


function applyEnds() {

  const el =
    document.getElementById(
      "manageEndValue"
    );


  const newEnds =
    Math.max(
      1,
      Number(
        el?.textContent
      ) || endsForRound(currentRoundNo())
    );


  const multiAll = S.setup.practiceType==="target" && S.setup.distanceMode==="multiple" && S.setup.multi?.roundMode==="all";
  const oldEnds = multiAll ? Math.max(1,Number(S.setup.multi.endsByDistance?.[0])||1) : S.setup.multi?.roundMode==='one' && S.setup.distanceMode==='multiple' ? endsForRound(currentRoundNo()) : S.setup.ends;


  if (
    newEnds ===
    oldEnds
  ) {

    closeModal(
      "manageEndsDialog"
    );

    return;
  }


  if(multiAll){
    const previous=ensureMultiSetup().endsByDistance.slice();
    const nextTotal=newEnds*previous.length;
    if(newEnds<oldEnds){
      for(let r=1;r<=S.setup.rounds;r++){
        const blocks=multiBlocks(r);
        for(const block of blocks){
          for(let e=block.start+newEnds;e<=block.end;e++){
            for(const archer of S.session.archers){if(endHasScore(archer,r,e)){alert("Cannot reduce Ends: existing scores would be removed.");return;}}
          }
        }
      }
    }
    for(const archer of S.session.archers){
      for(let ri=0;ri<S.setup.rounds;ri++){
        const oldBlocks=multiBlocks(ri+1);
        const scoreRows=archer.scores[ri]||[];
        const lockRows=archer.locked[ri]||[];
        archer.scores[ri]=oldBlocks.flatMap(block=>Array.from({length:newEnds},(_,j)=>scoreRows[block.start-1+j]||Array(S.setup.arrows).fill("")));
        archer.locked[ri]=oldBlocks.flatMap(block=>Array.from({length:newEnds},(_,j)=>!!lockRows[block.start-1+j]));
      }
      archer.e=Math.min(archer.e,nextTotal);
    }
    S.setup.multi.endsByDistance=previous.map(()=>newEnds);
    S.setup.multi.endsPerDistance=newEnds;
    S.setup.ends=nextTotal;
    S.session.setup.ends=nextTotal;
    S.session.setup.multi.endsByDistance=[...S.setup.multi.endsByDistance];
    S.session.setup.multi.endsPerDistance=newEnds;
    S.session.currentEnd=Math.min(S.session.currentEnd,nextTotal);
    if(S.session.savedToHistory){S.history=S.history.filter(h=>h.id!==S.session.id);delete S.session.savedToHistory;save();}
    saveUnfinished();closeModal("manageEndsDialog");scoring();return;
  }
  if (
    newEnds <
    oldEnds
  ) {

    for (
      let r = 1;
      r <= S.setup.rounds;
      r++
    ) {

      for (
        let e =
          newEnds + 1;
        e <= oldEnds;
        e++
      ) {

        for (
          const a of
          S.session.archers
        ) {

          if (
            endHasScore(
              a,
              r,
              e
            )
          ) {

            alert(
              `Cannot reduce Ends. End ${e} already contains scores.`
            );

            return;
          }
        }
      }
    }
  }


  S.session.archers
    .forEach(
      a => {

        a.scores =
          a.scores.map(
            round => {

              while (
                round.length <
                newEnds
              ) {

                round.push(
                  Array(
                    S.setup.arrows
                  ).fill("")
                );
              }


              if (
                round.length >
                newEnds
              ) {

                round.length =
                  newEnds;
              }


              return round;
            }
          );


        a.locked =
          a.locked.map(
            round => {

              while (
                round.length <
                newEnds
              ) {

                round.push(
                  false
                );
              }


              if (
                round.length >
                newEnds
              ) {

                round.length =
                  newEnds;
              }


              return round;
            }
          );


        a.e =
          Math.min(
            a.e,
            newEnds
          );
      }
    );


  if(S.setup.distanceMode==='multiple' && S.setup.multi?.roundMode==='one'){
    S.setup.multi.roundEnds=Array.from({length:S.setup.rounds},()=>newEnds);
    S.session.setup.multi.roundEnds=[...S.setup.multi.roundEnds];
  }
  S.setup.ends =
    newEnds;


  S.session.setup.ends =
    newEnds;


  // For 3D / 2D, Check Points is the session End count.
  // Keep every result surface in sync when CP is changed from Scoring.
  if (S.setup.practiceType !== "target") {
    S.setup.checkPoints = newEnds;
    S.session.setup.checkPoints = newEnds;
  }


  // If more Ends are added after the session had already been completed,
  // reopen the session and move scoring to the newly-created open End.
  if (newEnds > oldEnds) {
    if (S.session.savedToHistory) {
      S.history = S.history.filter(h => h.id !== S.session.id);
      delete S.session.savedToHistory;
      save();
    }

    const round = currentRoundNo();
    const active = activeArcher();
    let nextEnd = active ? nextSequentialEndForArcher(active, round) : null;

    if (nextEnd !== null && active) {
      active.r = round;
      active.e = nextEnd;
      S.session.currentRound = round;
      S.session.currentEnd = nextEnd;
    } else {
      const next = findNextOpenScoringPosition(round);
      if (next) {
        S.session.idx = next.idx;
        S.session.currentRound = round;
        S.session.currentEnd = next.end;
        S.session.archers[next.idx].r = round;
        S.session.archers[next.idx].e = next.end;
      }
    }
  } else {
    S.session.currentEnd =
      Math.min(
        S.session.currentEnd,
        newEnds
      );
  }


  // If this session already has a history record, keep its format metadata synced too.
  if (S.setup.practiceType !== "target" && S.session?.savedToHistory) {
    const hi = S.history.findIndex(h => h.id === S.session.id);
    if (hi >= 0) {
      S.history[hi].setup = {
        ...(S.history[hi].setup || {}),
        ends: newEnds,
        checkPoints: newEnds
      };
      save();
    }
  }


  saveUnfinished();


  closeModal(
    "manageEndsDialog"
  );


  scoring();
}


/* =========================================================
   MANAGE ROUNDS
   ========================================================= */

function manageRounds() {
  if (document.getElementById("manageRoundsDialog")) return;

  const overlay = document.createElement("div");
  overlay.id = "manageRoundsDialog";
  overlay.className = "modal-overlay";

  const current = currentRoundNo();

  overlay.innerHTML = `
    <div class="modal-card">
      <h3>MANAGE ROUNDS</h3>

      <div class="stepper">
        <button onclick="stepModalValue('manageRoundValue', -1)">−</button>
        <strong id="manageRoundValue">${S.setup.rounds}</strong>
        <button onclick="stepModalValue('manageRoundValue', 1)">+</button>
      </div>

      <div class="modal-actions">
        <button class="btn primary" onclick="applyRounds()">APPLY ROUND</button>
      </div>

      <div class="round-select-block round-mini-select-block">
        <div class="round-select-title">SELECT ROUND</div>
        <div class="round-select-grid round-mini-select-grid">
          ${Array.from(
            { length: S.setup.rounds },
            (_, i) => {
              const roundNo = i + 1;
              const completed = allArchersRoundComplete(roundNo);
              const active = roundNo === current;
              return `
                <button
                  class="round-select-btn round-mini-select-btn ${completed ? "complete" : ""} ${active ? "active" : ""}"
                  onclick="selectRound(${roundNo})"
                  aria-label="Select Round ${roundNo}${completed ? ', completed' : ''}"
                >
                  ROUND ${roundNo}${S.setup.distanceMode==='multiple'&&S.setup.multi?.roundMode==='one'?`<small class="r155-round-distance">${S.setup.multi.roundDistances?.[roundNo-1]||30}m</small>`:'' }
                </button>
              `;
            }
          ).join("")}
        </div>
        <div class="round-select-note"><span class="round-green-dot"></span> Green = Completed</div>
      </div>

      <div class="modal-actions">
        <button class="btn soft" onclick="closeModal('manageRoundsDialog')">CLOSE</button>
      </div>
    </div>
  `;

  bindResizeModalStepper(overlay, "manageRoundValue");
  document.body.appendChild(overlay);
}


function selectRound(roundNo) {
  if (!S.session) return;

  const r = Math.max(1, Math.min(Number(roundNo) || 1, S.setup.rounds));
  const a = activeArcher();
  if (!a) return;

  if (editMode && editDirty && !confirm("Discard unsaved edits?")) return;

  editMode = false;
  editDirty = false;
  editEnd = null;
  selectedScoreCell = null;

  let targetEnd = 1;
  for (let e = 1; e <= endsForRound(r); e++) {
    if (!endLocked(a, r, e)) {
      targetEnd = e;
      break;
    }
  }

  S.session.currentRound = r;
  S.session.currentEnd = targetEnd;
  a.r = r;
  a.e = targetEnd;
  S.session.roundReady = allArchersRoundComplete(r);

  saveUnfinished();
  closeModal("manageRoundsDialog");
  scoring();
}


function applyRounds() {

  const el =
    document.getElementById(
      "manageRoundValue"
    );


  const newRounds =
    Math.max(
      1,
      Number(
        el?.textContent
      ) || S.setup.rounds
    );


  const oldRounds =
    S.setup.rounds;


  if (
    newRounds ===
    oldRounds
  ) {

    closeModal(
      "manageRoundsDialog"
    );

    return;
  }


  if (
    newRounds <
    oldRounds
  ) {

    for (
      let r =
        newRounds + 1;
      r <= oldRounds;
      r++
    ) {

      for (
        let e = 1;
        e <= endsForRound(r);
        e++
      ) {

        for (
          const a of
          S.session.archers
        ) {

          if (
            endHasScore(
              a,
              r,
              e
            )
          ) {

            alert(
              `Cannot reduce Rounds. Round ${r} already contains scores.`
            );

            return;
          }
        }
      }
    }


    if (
      currentRoundNo() >
      newRounds
    ) {

      alert(
        "Cannot remove the Round currently in use."
      );

      return;
    }
  }


  S.session.archers
    .forEach(
      a => {

        while (
          a.scores.length <
          newRounds
        ) {

          a.scores.push(
            Array.from(
              {
                length:
                  S.setup.ends
              },
              () =>
                Array(
                  S.setup.arrows
                ).fill("")
            )
          );
        }


        if (
          a.scores.length >
          newRounds
        ) {

          a.scores.length =
            newRounds;
        }


        while (
          a.locked.length <
          newRounds
        ) {

          a.locked.push(
            Array(
              S.setup.ends
            ).fill(false)
          );
        }


        if (
          a.locked.length >
          newRounds
        ) {

          a.locked.length =
            newRounds;
        }


        a.r =
          Math.min(
            a.r,
            newRounds
          );
      }
    );


  S.setup.rounds =
    newRounds;


  S.session.setup.rounds =
    newRounds;


  saveUnfinished();


  closeModal(
    "manageRoundsDialog"
  );


  scoring();
  // Keep the round selector open after resizing so new rounds are immediately available.
  manageRounds();
}


function closeModal(id) {

  document.getElementById(
    id
  )?.remove();
}


/* =========================================================
   ADD ARCHER DURING SESSION
   ========================================================= */

function archerRankLabel(a,index) { return a?.retired ? "RET" : index+1; }
function retiredRoundDisplay(a,round,value) {
  return a?.retired && !(a.scores?.[round-1]||[]).flat().some(v=>v!==""&&v!=null) ? "—" : value;
}
function retiredDistanceDisplay(a,setup,index,value) {
  if(!a?.retired)return value;
  for(let r=1;r<=Number(setup.rounds);r++){
    for(const b of resultMultiBlocks(setup,r))if(b.originalIndex===index&&(a.scores?.[r-1]||[]).slice(b.start-1,b.end).flat().some(v=>v!==""&&v!=null))return value;
  }
  return "—";
}
function rosterText(en,ms) { return String(window.getScoreboardLanguage?.()||localStorage.getItem("scoreboard_language_v11")).toLowerCase()==="bm"?ms:en; }
function rosterHasScore(a) {
  return (a.scores||[]).flat(2).some(v=>v!==""&&v!=null) || (a.locked||[]).flat().some(Boolean);
}
function ensureActiveRosterPosition() {
  if(!S.session?.archers?.length || !activeArcher()?.retired) return;
  const first=S.session.archers.findIndex(a=>!a.retired);
  if(first<0)return;
  const r=currentRoundNo(), next=findNextOpenScoringPosition(r);
  S.session.idx=next?.idx??first;
  S.session.currentEnd=next?.end??endsForRound(r);
  const a=activeArcher();a.r=r;a.e=S.session.currentEnd;
}
function rosterTargets() {
  const h=S.session;if(!h)return [];
  const f=S.setup.fixedArcher;
  if(!f)return h.archers.map((a,i)=>({index:i,name:a.name,archers:[a],retired:!!a.retired}));
  return Array.from({length:Math.floor(h.archers.length/3)},(_,i)=>{
    const archers=h.archers.slice(i*3,i*3+3);
    return {index:i,name:f.teamNames?.[i]||f.teamName||rosterText("Team ","Pasukan ")+(i+1),archers,retired:archers.some(a=>a.retired)};
  });
}
function rosterCanDelete(target,targets) {
  return targets.length>1 && !target.retired && target.archers.every(a=>!rosterHasScore(a));
}
function rosterModal(content) {
  let o=document.getElementById("sessionRosterDialog");
  if(!o){o=document.createElement("div");o.id="sessionRosterDialog";o.className="modal-overlay";document.body.appendChild(o);}
  o.innerHTML='<div class="modal-card" style="max-height:calc(100dvh - 32px);overflow:auto">'+content+'</div>';
}
function rosterCloseButton() {return '<button class="btn soft full" onclick="closeModal(\'sessionRosterDialog\')">'+rosterText("CANCEL","BATAL")+'</button>';}
function manageSessionArchers() {
  if(!S.session||S.session.savedToHistory)return;
  const team=!!S.setup.fixedArcher, targets=rosterTargets();
  const button=(action,label,cls,enabled)=>'<button class="btn '+cls+' full" '+(cls==='warning'?'style="background:#ca7511;color:#fff" ':'')+(enabled?'':'disabled')+' onclick="sessionRosterActionList(\''+action+'\')">'+label+'</button>';
  const add=team?'':'<button class="btn green full" onclick="openSessionRosterAdd()">'+rosterText("+ ADD ARCHER","+ TAMBAH PEMANAH")+'</button>';
  rosterModal('<h3>'+rosterText(team?"MANAGE TEAMS":"MANAGE ARCHERS",team?"URUS PASUKAN":"URUS PEMANAH")+'</h3><div class="modal-actions">'+add+
    button("retire",rosterText(team?"RETIRE TEAM":"RETIRE ARCHER",team?"TARIK DIRI PASUKAN":"TARIK DIRI PEMANAH"),"warning",targets.some(x=>!x.retired))+
    button("reinstate",rosterText(team?"REINSTATE TEAM":"REINSTATE ARCHER",team?"AKTIFKAN SEMULA PASUKAN":"AKTIFKAN SEMULA PEMANAH"),"green",targets.some(x=>x.retired))+
    button("delete",rosterText(team?"DELETE TEAM":"DELETE ARCHER",team?"PADAM PASUKAN":"PADAM PEMANAH"),"danger",targets.some(x=>rosterCanDelete(x,targets)))+rosterCloseButton()+'</div>');
}
function openSessionRosterAdd() {
  if(!S.session||S.session.savedToHistory||S.setup.fixedArcher)return;
  closeModal("sessionRosterDialog");
  if(S.session.kmtkGroup&&window.kmtkAddCurrentArcher)return window.kmtkAddCurrentArcher();
  addArcherDuringSession();
}
function sessionRosterActionList(action) {
  if(!S.session||S.session.savedToHistory||!["retire","reinstate","delete"].includes(action))return;
  const targets=rosterTargets(), team=!!S.setup.fixedArcher;
  const eligible=targets.filter(x=>action==="delete"?rosterCanDelete(x,targets):action==="retire"?!x.retired:x.retired);
  const title=action==="retire"?rosterText(team?"RETIRE TEAM":"RETIRE ARCHER",team?"TARIK DIRI PASUKAN":"TARIK DIRI PEMANAH"):action==="reinstate"?rosterText(team?"REINSTATE TEAM":"REINSTATE ARCHER","AKTIFKAN SEMULA"):rosterText(team?"DELETE TEAM":"DELETE ARCHER",team?"PADAM PASUKAN":"PADAM PEMANAH");
  const hint=action==="retire"?rosterText("Recorded scores are kept. Retired entries are skipped and shown as RET.","Markah dikekalkan. Entri tarik diri dilangkau dan ditanda RET."):action==="delete"?rosterText("Only entries with no scores can be removed. Keep at least one entry.","Hanya entri tanpa markah boleh dipadam. Kekalkan sekurang-kurangnya satu entri."):rosterText("Continue from the first incomplete round or end.","Sambung dari round atau end pertama yang belum lengkap.");
  rosterModal('<h3>'+title+'</h3><p>'+hint+'</p><div style="display:grid;gap:8px;margin:12px 0">'+eligible.map(x=>'<button class="btn soft full" onclick="applySessionRosterAction(\''+action+'\','+x.index+')">'+esc(x.name)+(team?' · '+esc(x.archers.map(a=>a.name).join(' / ')):'')+'</button>').join('')+'</div><div class="modal-actions"><button class="btn soft full" onclick="manageSessionArchers()">‹ '+rosterText("BACK","KEMBALI")+'</button>'+rosterCloseButton()+'</div>');
}
async function applySessionRosterAction(action,index) {
  const h=S.session,targets=rosterTargets(),target=targets.find(x=>x.index===Number(index));
  if(!h||h.savedToHistory||!target||!["retire","reinstate","delete"].includes(action))return;
  if(action==="delete"&&!rosterCanDelete(target,targets)||action==="retire"&&target.retired||action==="reinstate"&&!target.retired)return;
  if(editMode&&editDirty)return (typeof scoreboardAlert==="function"?scoreboardAlert:alert)(rosterText("Update the edited score first.","Kemas kini markah yang sedang diedit dahulu."));
  const message=(action==="retire"?rosterText("Retire ","Tarik diri "):action==="reinstate"?rosterText("Reinstate ","Aktifkan semula "):rosterText("Delete ","Padam "))+target.name+"?"+(action==="retire"?" "+rosterText("Recorded scores will be retained.","Markah akan dikekalkan."):"")+(window.scoreboardCategoryTimerActive?.()?" "+rosterText("The running timer will stop.","Pemasa yang sedang berjalan akan dihentikan."):"");
  if(!await (typeof scoreboardConfirm==="function"?scoreboardConfirm(message):Promise.resolve(confirm(message))))return;
  if(h!==S.session||h.savedToHistory||editMode&&editDirty||action==="delete"&&!rosterCanDelete(target,rosterTargets()))return;
  if(!target.archers.every(a=>h.archers.includes(a)))return;
  window.scoreboardStopCategoryTimer?.();
  const r=currentRoundNo();
  if(action==="retire"){target.archers.forEach(a=>{a.retired=true;a.retiredAt=new Date().toISOString();});}
  else if(action==="reinstate"){target.archers.forEach(a=>{delete a.retired;delete a.retiredAt;});}
  else {
    const names=target.archers.map(a=>a.name);
    h.archers=h.archers.filter(a=>!target.archers.includes(a));
    S.active=S.active.filter(n=>!names.includes(n));
    for(const n of names){if(h.lanes)delete h.lanes[n];if(h.groups)delete h.groups[n];if(S.lanes)delete S.lanes[n];if(S.groups)delete S.groups[n];}
    if(S.setup.fixedArcher){
      const f=S.setup.fixedArcher;f.teamNames=targets.filter(x=>x!==target).map(x=>x.name);f.teamCount=f.teamNames.length;f.teamName=f.teamNames[0];f.names=h.archers.map(a=>a.name);
      h.archers.forEach((a,i)=>a.fixedTeamIndex=Math.floor(i/3));
    }
  }
  editMode=false;editDirty=false;editEnd=null;selectedScoreCell=null;lastScoringArcherIndex=null;lastScoringEnd=null;
  h.roundReady=false;
  // Restore a reinstated participant at their first real unfinished row, or
  // choose the earliest still-open round for the remaining active entries.
  let next=null;
  for(let rr=1;rr<=S.setup.rounds&&!next;rr++){
    const slot=findNextOpenScoringPosition(rr);if(slot)next={...slot,round:rr};
  }
  if(next){h.idx=next.idx;h.currentRound=next.round;h.currentEnd=next.end;}
  else {h.idx=Math.max(0,h.archers.findIndex(a=>!a.retired));h.currentRound=Math.min(r,S.setup.rounds);h.currentEnd=endsForRound(h.currentRound);}
  const a=activeArcher();if(a&&!a.retired){a.r=h.currentRound;a.e=h.currentEnd;}
  h.setup=JSON.parse(JSON.stringify(S.setup));
  closeModal("sessionRosterDialog");saveUnfinished();scoring();
}


function addArcherDuringSession() {
  if (!S.session || document.getElementById("addArcherDialog")) return;

  const available = S.archers.filter(
    n => !S.session.archers.some(a => a.name.toLowerCase() === String(n).toLowerCase())
  );

  const overlay = document.createElement("div");
  overlay.id = "addArcherDialog";
  overlay.className = "modal-overlay";

  overlay.innerHTML = `
    <div class="modal-card">
      <h3>ADD ARCHER</h3>
      <p>New archers start from Round 1, End 1.</p>

      <label class="modal-field-label" for="sessionExistingArcher">Select Registered Archer</label>
      <select id="sessionExistingArcher">
        <option value="">-- Select Archer --</option>
        ${available.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("")}
      </select>

      <label class="modal-field-label" for="sessionNewArchers">Or Add New Archer(s)</label>
      <textarea
        id="sessionNewArchers"
        rows="3"
        placeholder="Example: Ali, Abu, Ahmad"
      ></textarea>
      <small class="help">Separate multiple names with commas.</small>

      <div class="modal-actions">
        <button class="btn green" onclick="confirmAddArcher()">ADD ARCHER</button>
        <button class="btn soft" onclick="closeModal('addArcherDialog')">CANCEL</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
}


function confirmAddArcher() {
  if (!S.session) return;

  const selected =
    document.getElementById("sessionExistingArcher")?.value.trim() || "";

  const typed =
    document.getElementById("sessionNewArchers")?.value || "";

  const names = [selected, ...typed.split(",")]
    .map(n => n.trim())
    .filter(Boolean)
    .filter(
      (name, index, arr) =>
        arr.findIndex(x => x.toLowerCase() === name.toLowerCase()) === index
    )
    .filter(
      name =>
        !S.session.archers.some(
          a => a.name.toLowerCase() === name.toLowerCase()
        )
    );

  if (!names.length) {
    alert("Select or enter at least one new archer.");
    return;
  }

  const joinedAtRound = currentRoundNo();
  const joinedAtEnd = currentEndNo();

  names.forEach(name => {
    registerArcher(name);

    S.session.archers.push({
      name,
      r: 1,
      e: 1,
      scores: makeScoreArray(),
      locked: makeLockArray(),
      joinedAtRound,
      joinedAtEnd
    });
  });

  S.session.idx = S.session.archers.length - names.length;
  S.session.currentRound = 1;
  S.session.currentEnd = 1;
  S.session.roundReady = false;

  saveUnfinished();
  closeModal("addArcherDialog");
  scoring();
}


function backFromDetailedResults() {
  if (history.length > 1) {
    history.back();
    return;
  }

  if (detailedResultOrigin === "profile") {
    navRestoring = true;
    try {
      profiles();
    } finally {
      navRestoring = false;
    }
    return;
  }

  if (detailedResultOrigin === "scoring" && S.session) {
    navRestoring = true;
    try {
      scoring();
    } finally {
      navRestoring = false;
    }
    return;
  }

  navRestoring = true;
  try {
    historyPage();
  } finally {
    navRestoring = false;
  }
}


function summary() {
  if (!S.session) return;
  const ranking = currentRanking();
  const pointsRange = (archer, roundNo, start, end) => {
    let total = 0; for (let e=start; e<=end; e++) total += (getEnd(archer, roundNo, e)||[]).reduce((sum,v)=>sum+scoreValue(v),0); return total;
  };
  let rankingHTML = "";
  if (S.setup.practiceType !== "target") {
    const cpTotal = Math.max(1, Number(S.setup.checkPoints || S.setup.ends) || 1);
    rankingHTML = Array.from({length:S.setup.rounds},(_,ri)=>{
      const roundNo = ri + 1;
      return `<div class="summary-round-block"><div class="summary-round-heading">ROUND ${roundNo}</div><div class="responsive-scroll"><table class="summary-table live-summary-table game-cp-summary-table"><thead><tr><th>Rank</th><th class="summary-archer">Archer</th><th class="game-total-col">Total</th>${Array.from({length:cpTotal},(_,i)=>`<th>CP${i+1}</th>`).join("")}</tr></thead><tbody>${ranking.map((item,rank)=>{ const vals=Array.from({length:cpTotal},(_,i)=>endTotal(item.archer,roundNo,i+1)); const total=vals.reduce((x,y)=>x+y,0); return `<tr><td>${archerRankLabel(item.archer,rank)}</td><td class="summary-archer summary-archer-name"><b>${esc(item.archer.name)}</b></td><td class="game-total-col"><b>${total}</b></td>${vals.map(v=>`<td>${v}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div></div>`;
    }).join("");
  } else if (S.setup.distanceMode === "multiple") {
    rankingHTML = Array.from({length:S.setup.rounds},(_,ri)=>{
      const roundNo=ri+1, blocks=multiBlocks(roundNo);
      return `<div class="summary-round-block"><div class="summary-round-heading">ROUND ${roundNo}${S.setup.multi?.roundMode==='one'?`: ${blocks[0]?.distance||0}m`:''}</div><div class="responsive-scroll"><table class="summary-table live-summary-table multi-summary-table"><colgroup><col class="summary-col-rank"><col class="summary-col-archer">${blocks.map(()=>`<col class="summary-col-round">`).join("")}${S.setup.multi?.roundMode==='one'?topMatrixLabels(S.setup.matrix).map(()=>`<col class="r157-matrix-col">`).join(""):'' }</colgroup><thead><tr><th>Rank</th><th class="summary-archer">Archer</th>${blocks.map(b=>`<th>${S.setup.multi?.roundMode==='one'?"Score":`${b.distance}m`}</th>`).join("")}${S.setup.multi?.roundMode==='one'?topMatrixLabels(S.setup.matrix).map(label=>`<th>${esc(label)}</th>`).join(""):'' }</tr></thead><tbody>${ranking.map((item,rank)=>{const vals=blocks.map(b=>pointsRange(item.archer,roundNo,b.start,b.end)); const total=vals.reduce((a,b)=>a+b,0); return `<tr><td>${archerRankLabel(item.archer,rank)}</td><td class="summary-archer summary-archer-name"><b>${esc(item.archer.name)}</b></td>${vals.map((v,i)=>`<td>${item.archer.retired&&!(item.archer.scores?.[ri]||[]).slice(blocks[i].start-1,blocks[i].end).flat().some(x=>x!==""&&x!=null)?"—":v}</td>`).join("")}${S.setup.multi?.roundMode==='one'?topMatrixLabels(S.setup.matrix).map(label=>`<td>${(item.archer.scores?.[ri]||[]).flat().filter(v=>String(v)===String(label)).length}</td>`).join(""):'' }</tr>`}).join("")}</tbody></table></div></div>`;
    }).join("");
  } else {
    const roundPoints=(archer,roundNo)=>pointsRange(archer,roundNo,1,endsForRound(roundNo));
    rankingHTML=`<div class="responsive-scroll"><table class="summary-table live-summary-table"><colgroup><col class="summary-col-rank"><col class="summary-col-archer">${Array.from({length:S.setup.rounds},()=>`<col class="summary-col-round">`).join("")}<col class="summary-col-points"></colgroup><thead><tr><th>Rank</th><th class="summary-archer">Archer</th>${Array.from({length:S.setup.rounds},(_,i)=>`<th>R${i+1}</th>`).join("")}<th>Points</th></tr></thead><tbody>${ranking.map((item,rank)=>`<tr><td>${archerRankLabel(item.archer,rank)}</td><td class="summary-archer summary-archer-name"><b>${esc(item.archer.name)}</b></td>${Array.from({length:S.setup.rounds},(_,i)=>`<td>${retiredRoundDisplay(item.archer,i+1,roundPoints(item.archer,i+1))}</td>`).join("")}<td><b>${item.metrics.total}</b></td></tr>`).join("")}</tbody></table></div>`;
  }
  const summaryFirstArcher = ranking[0]?.archer?.name || "";
  const summaryGroupNo = String(
    S.session?.groups?.[summaryFirstArcher] ||
    S.session?.groups?.["__personal__"] ||
    S.session?.setup?.groupNo ||
    S.setup.groupNo ||
    ""
  ).trim();
  const summaryGameTitle = S.setup.practiceType !== "target"
    ? `${S.setup.practiceType.toUpperCase()} GAME${S.setup.group && summaryGroupNo ? ` - GROUP ${esc(summaryGroupNo)}` : ""}`
    : `${S.setup.distanceMode === "multiple" ? `${(ensureMultiSetup().roundMode==='one'?ensureMultiSetup().roundDistances.slice(0,S.setup.rounds):ensureMultiSetup().distances).join("/")}M` : `${S.setup.distance}M`} • TF ${S.setup.target}CM`;

  page(`${head("LIVE SUMMARY")}<section class="card"><div class="summary-meta"><b>${summaryGameTitle}</b><span>${S.setup.practiceType !== "target" ? `${S.setup.arrows}A × ${S.setup.checkPoints || S.setup.ends}CP × ${S.setup.rounds}R` : `${S.setup.arrows}A × ${S.setup.multi?.roundMode==='one'&&S.setup.distanceMode==='multiple'?(new Set(S.setup.multi.roundEnds.slice(0,S.setup.rounds).map(Number)).size===1?S.setup.multi.roundEnds[0]:S.setup.multi.roundEnds.slice(0,S.setup.rounds).join('/')):S.setup.ends}E × ${S.setup.rounds}R`}</span></div></section><section class="card"><div class="section">${ranking.length===1?"CURRENT SCORE":"CURRENT RANKING"}</div>${rankingHTML}</section><button class="btn primary full" onclick="scoring()">BACK TO SCORING</button>`,"summary");
}

function finishSession() {

  if (
    !S.session
  ) {

    return;
  }


  if (
    !allSessionComplete()
  ) {

    alert(
      "The practice session is not complete."
    );

    return;
  }


  if (
    !confirm(
      "Finish this practice session?"
    )
  ) {

    return;
  }


  const finished =
    JSON.parse(
      JSON.stringify(
        S.session
      )
    );


  finished.completedAt =
    new Date()
      .toISOString();


  finished.setup = {
    ...S.setup
  };


  finished.title =
    finished.title ||
    "Archery Detailed Results";


  S.history.unshift(
    finished
  );


  save();


  clearUnfinished();

  // Keep the completed session in memory so Detailed Result can return
  // to the previous Scoring Page without creating a duplicate history entry.
  S.session.savedToHistory = true;


  editMode =
    false;

  editEnd =
    null;

  editDirty =

      false;

  selectedScoreCell =
    null;


  viewHistoryIndex =
    0;


  detailedResult(
    0,
    "scoring"
  );
}

/* =========================================================
   PRACTICE HISTORY
   ========================================================= */

function historyPage(
  resetFilters = false
) {

  if (
    resetFilters ||
    !historyFilters
  ) {

    historyFilters = {
      archer:
        defaultArcher() ||
        "ALL",
      period:
        "7",
      distance:
        "30"
    };
  }


  const names = [
    ...new Set(
      [
        ...S.archers,

        ...S.history.flatMap(
          h =>
            h.archers?.map(
              a => a.name
            ) || []
        )
      ]
    )
  ];


  page(
    `
    ${head("PRACTICE HISTORY")}
    ${typeof window.elHistoryEntryHTML === "function" ? window.elHistoryEntryHTML() : ""}

    <section class="card history-filter-card">

      <div class="history-filter-grid">

        <div>

          <div class="history-archer-label">
            <label class="field-label">Archer</label>
            <button type="button" class="history-clear" onclick="resetHistoryFilters()">Clear</button>
          </div>

          <select
            id="historyArcher"
            onchange="
              historyFilters.archer=
                this.value;
              historyPage()
            "
          >

            <option
              value="ALL"
              ${
                historyFilters.archer ===
                "ALL"
                  ? "selected"
                  : ""
              }
            >
              All Archers
            </option>

            ${
              names
                .map(
                  n => `
                  <option
                    value="${esc(n)}"
                    ${
                      historyFilters.archer ===
                        n
                        ? "selected"
                        : ""
                    }
                  >
                    ${esc(n)}
                  </option>
                  `
                )
                .join("")
            }

          </select>

        </div>


        <div>

          <label class="field-label">
            Period
          </label>

          <select
            id="historyPeriod"
            onchange="
              historyFilters.period=
                this.value;
              historyPage()
            "
          >

            <option
              value="7"
              ${
                historyFilters.period ===
                  "7"
                  ? "selected"
                  : ""
              }
            >
              Last 7 Days
            </option>

            <option
              value="30"
              ${
                historyFilters.period ===
                  "30"
                  ? "selected"
                  : ""
              }
            >
              Last 30 Days
            </option>

            <option
              value="90"
              ${
                historyFilters.period ===
                  "90"
                  ? "selected"
                  : ""
              }
            >
              Last 90 Days
            </option>

            <option
              value="365"
              ${
                historyFilters.period ===
                  "365"
                  ? "selected"
                  : ""
              }
            >
              Last 12 Months
            </option>

            <option
              value="ALL"
              ${
                historyFilters.period ===
                  "ALL"
                  ? "selected"
                  : ""
              }
            >
              All Time
            </option>

          </select>

        </div>


        <div>

          <label class="field-label">
            Distance
          </label>

          <select
            id="historyDistance"
            onchange="
              historyFilters.distance=
                this.value;
              historyPage()
            "
          >

            <option
              value="ALL"
              ${
                historyFilters.distance ===
                  "ALL"
                  ? "selected"
                  : ""
              }
            >
              All
            </option>

            ${
              historyDistances()
                .map(
                  d => `
                  <option
                    value="${d}"
                    ${
                      String(
                        historyFilters.distance
                      ) ===
                      String(d)
                        ? "selected"
                        : ""
                    }
                  >
                    ${d}m
                  </option>
                  `
                )
                .join("")
            }

          </select>

        </div>

      </div>

    </section>


    <div class="history-bulk-bar">
      <span id="historySelectedCount">${window.kmtkHistorySelectionCount?.() ?? historySelected.size} selected</span>
      <div class="history-bulk-actions">
        <button type="button" class="btn danger mini" onclick="deleteSelectedHistory()" ${historySelected.size ? "" : "disabled"}>DELETE SELECTED</button>
        <button type="button" class="btn danger mini history-delete-all" onclick="deleteAllHistory()" ${S.history.length ? "" : "disabled"}>DELETE ALL</button>
      </div>
    </div>

    <div class="history-list">

      ${historyListHTML()}

    </div>
    `,
    "history"
  );
}


function resetHistoryFilters() {
  historyFilters = { archer: defaultArcher() || "ALL", period: "7", distance: "30" };
  historySelected.clear();
  historyPage();
}

function toggleHistorySelection(index, checked) {
  if (checked) historySelected.add(index);
  else historySelected.delete(index);

  // Keep the user at the selected History card instead of re-rendering
  // the whole page and jumping back to the header.
  const input = document.activeElement?.matches?.('.history-select input')
    ? document.activeElement
    : null;
  const card = input?.closest?.('.history-item');
  if (card) card.classList.toggle('selected', checked);

  const count = document.getElementById('historySelectedCount');
  if (count) count.textContent = `${window.kmtkHistorySelectionCount?.() ?? historySelected.size} selected`;

  const deleteSelected = document.querySelector('.history-bulk-actions .btn:not(.history-delete-all)');
  if (deleteSelected) deleteSelected.disabled = historySelected.size === 0;
}

function deleteSelectedHistory() {
  const indexes = [...historySelected].filter(i => S.history[i]).sort((a,b) => b-a);
  if (!indexes.length) return;
  const selectedCount = window.kmtkHistorySelectionCount?.() ?? indexes.length;
  if (!confirm(`Delete ${selectedCount} selected practice session${selectedCount === 1 ? "" : "s"}?\n\nThis action cannot be undone.`)) return;
  indexes.forEach(i => S.history.splice(i, 1));
  historySelected.clear();
  save();
  historyPage();
}


function deleteAllHistory() {
  if (!S.history.length) return;
  if (!confirm(`Delete ALL ${S.history.length} practice sessions?\n\nThis action cannot be undone.`)) return;
  S.history = [];
  historySelected.clear();
  save();
  historyPage();
}


function historyDistances() {

  const values = [];

  S.history.forEach(h => {
    const setup = h?.setup || {};

    if (setup.fixedArcher?.version === 1) { values.push(...setup.fixedArcher.distances.map(Number)); return; }
    // Single-distance sessions.
    const single = Number(setup.distance);
    if (single) values.push(single);

    // Multiple-distance sessions: expose every distance ever used so
    // each one can be selected independently in Practice History.
    const multiDistances =
      (h.kmtkGroup && setup.distanceMode !== "multiple" ? [] : setup.multi?.distances) ||
      h.multi?.distances ||
      [];

    if (Array.isArray(multiDistances)) {
      multiDistances.forEach(d => {
        const n = Number(d);
        if (n) values.push(n);
      });
    }
  });

  values.push(30);

  return [...new Set(values)].sort((a, b) => a - b);
}


function filteredHistory() {

  const now =
    Date.now();


  return S.history
    .map(
      (
        h,
        index
      ) => ({
        h,
        index
      })
    )
    .filter(
      item => {

        const h =
          item.h;


        if (
          historyFilters.archer !==
            "ALL" &&
          !h.archers?.some(
            a =>
              a.name ===
              historyFilters.archer
          )
        ) {

          return false;
        }


        if (historyFilters.distance !== "ALL") {

          const wantedDistance = Number(historyFilters.distance);
          const setup = h.setup || {};
          const sessionDistances = [];

          if (setup.fixedArcher?.version === 1) { sessionDistances.push(...setup.fixedArcher.distances.map(Number)); }
          const singleDistance = Number(setup.distance);
          if (singleDistance) sessionDistances.push(singleDistance);

          const multiDistances =
            (setup.fixedArcher?.version === 1 || (h.kmtkGroup && setup.distanceMode !== "multiple") ? [] : setup.multi?.distances) ||
            h.multi?.distances ||
            [];

          if (Array.isArray(multiDistances)) {
            multiDistances.forEach(d => {
              const n = Number(d);
              if (n) sessionDistances.push(n);
            });
          }

          if (!sessionDistances.includes(wantedDistance)) {
            return false;
          }
        }


        if (
          historyFilters.period !==
          "ALL"
        ) {

          const days =
            Number(
              historyFilters.period
            );


          const date =
            new Date(
              h.completedAt ||
              h.date
            ).getTime();


          const diff =
            now - date;


          if (
            diff >
            days *
            86400000
          ) {

            return false;
          }
        }


        return true;
      }
    );
}


function historyListHTML() {

  const list =
    filteredHistory();


  if (
    !list.length
  ) {

    return `
      <section class="card">

        <div class="notice">
          No practice history found.
        </div>

      </section>
    `;
  }


  const seenKmtk = new Set();
  return list
    .map(
      item => {

        const h =
          item.h;


        const index =
          item.index;


        if (h.kmtkGroup?.version === 1 && window.kmtkHistoryCard) {
          if (seenKmtk.has(h.kmtkGroup.id)) return "";
          seenKmtk.add(h.kmtkGroup.id);
          return window.kmtkHistoryCard(h,index);
        }
        const dt =
          shortDateTime(
            h.completedAt ||
            h.date
          );


        const ranking =
          historyRanking(h);


        const leader =
          ranking.find(x=>!x.archer.retired);

        // Long multi-team titles need their own full-width row, not the date's column.
        const wideTitle = h.setup?.fixedArcher?.version === 1 && Number(h.setup.fixedArcher.teamCount) > 1;
        const {action: noteAction, row: noteRow} = historyNoteMarkup(h.note, `editHistoryNote(${index})`);

        return `
          <section class="card history-item ${wideTitle ? "history-wide-title " : ""}${historySelected.has(index) ? "selected" : ""}">
            <label class="history-select" onclick="event.stopPropagation()">
              <input type="checkbox" ${historySelected.has(index) ? "checked" : ""} onchange="toggleHistorySelection(${index}, this.checked)">
            </label>

            <div
              class="history-open"
              role="button"
              tabindex="0"
              onclick="detailedResult(${index}, 'history')"
              onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();detailedResult(${index}, 'history')}"
            >

              <div class="history-date">

                <b>
                  ${dt.date}
                </b>

                <span>
                  ${dt.day} •
                  ${dt.time}
                </span>

              </div>


              <div class="history-format">

                <b>
                  ${h.setup?.practiceType && h.setup.practiceType !== "target"
                    ? `${String(h.setup.practiceType).toUpperCase()} GAME`
                    : `${(h.setup?.fixedArcher?.version === 1 || h.setup?.distanceMode === "multiple") ? resultDistanceText(h.setup) : `${h.setup?.distance || "-"}M`} • TF ${h.setup?.target || "-"}CM`}
                </b>

                <span>
                  ${h.setup?.practiceType && h.setup.practiceType !== "target"
                    ? `${h.setup?.arrows || "-"}A × ${h.setup?.checkPoints || h.setup?.ends || "-"}CP × ${h.setup?.rounds || "-"}R`
                    : `${h.setup?.arrows || "-"}A × ${h.setup?.ends || "-"}E × ${h.setup?.rounds || "-"}R`}
                </span>

              </div>


              <div class="history-result">

                <b>
                  ${h.setup?.fixedArcher?.version === 1 ? `${esc(fixedTeamHistoryText(h))}` : leader ? `${leader.metrics.total} pts` : (ranking.length?"RET":"-")}
                </b>

                ${wideTitle ? "" : noteAction}

              </div>

              ${wideTitle ? noteAction : ""}

              ${noteRow}

            </div>


          </section>
        `;
      }
    )
    .join("");
}


function historyRanking(h) {

  const setup =
    h.setup ||
    DEFAULT_SETUP;


  return (
    h.archers || []
  )
    .map(
      (
        archer,
        index
      ) => {

        const m =
          historyMetrics(
            archer,
            setup
          );


        return {
          archer,
          index,
          metrics: m
        };
      }
    )
    .sort(
      (a, b) =>

        Number(!!a.archer.retired)-Number(!!b.archer.retired) ||
        b.metrics.total -
          a.metrics.total ||

        b.metrics.x -
          a.metrics.x ||

        b.metrics.ten -
          a.metrics.ten ||

        a.archer.name
          .localeCompare(
            b.archer.name
          )
    );
}


function historyMetrics(
  archer,
  setup
) {

  let total = 0;

  let x = 0;

  let ten = 0;

  let arrowsShot = 0;

  const rounds = [];


  const roundCount =
    Number(
      setup.rounds
    ) || 1;


  const endCount =
    Number(
      setup.ends
    ) || 1;


  const arrowCount =
    Number(
      setup.arrows
    ) || 1;


  for (
    let r = 0;
    r < roundCount;
    r++
  ) {

    let roundTotal = 0;


    for (
      let e = 0;
      e < endsForRound(r+1,setup);
      e++
    ) {

      const values =
        archer.scores?.[
          r
        ]?.[
          e
        ] || [];


      values.forEach(
        v => {

          if (
            v === ""
          ) {

            return;
          }


          arrowsShot++;


          const value =
            scoreValue(v);


          total += value;

          roundTotal += value;


          if (
            v === "X"
          ) {

            x++;
          }


          if (
            v === "10"
          ) {

            ten++;
          }
        }
      );


    }


    rounds.push(
      roundTotal
    );
  }


  const max =
    Array.from({length:roundCount},(_,i)=>endsForRound(i+1,setup)).reduce((a,b)=>a+b,0) *
    arrowCount *
    maxPointForMatrix(
      setup.matrix
    );


  return {

    total,

    x,

    ten,

    arrowsShot,

    rounds,

    max,

    avg:
      arrowsShot
        ? total /
          arrowsShot
        : 0,

    score:
      max
        ? total /
          max *
          100
        : 0
  };
}


/* =========================================================
   HISTORY NOTE / DELETE
   ========================================================= */

// Shared controls for practice records, grouped KMTK sessions and ER archives.
function historyNoteMarkup(note, editHandler) {
  const bm = String(window.getScoreboardLanguage?.() || localStorage.getItem("scoreboard_language_v11") || "eng").toLowerCase() === "bm";
  const label = bm ? "TAMBAH NOTA" : "ADD NOTE";
  const title = note ? (bm ? "Sunting nota" : "Edit note") : label;
  const edit = esc(editHandler);
  return {
    action: `<div class="history-note-actions"><button type="button" class="history-note-inline" title="${title}" onclick="event.stopPropagation(); ${edit}" onkeydown="event.stopPropagation()">📝 ${label}</button></div>`,
    row: note ? `<div class="history-note-row"><span class="history-note-text">${esc(note)}</span></div>` : ""
  };
}

function editHistoryNote(index) {

  const h =
    S.history[index];


  if (!h) {
    return;
  }


  if (
    document.getElementById(
      "historyNoteDialog"
    )
  ) {

    return;
  }


  const overlay =
    document.createElement(
      "div"
    );


  overlay.id =
    "historyNoteDialog";


  overlay.className =
    "modal-overlay";


  overlay.innerHTML = `
    <div class="modal-card">

      <h3>
        PRACTICE NOTE
      </h3>


      <textarea
        id="historyNoteText"
        rows="5"
        placeholder="Add note for this session..."
      >${esc(h.note || "")}</textarea>


      <div class="modal-actions">

        <button
          class="btn green"
          onclick="
            saveHistoryNote(
              ${index}
            )
          "
        >
          SAVE NOTE
        </button>


        <button
          class="btn soft"
          onclick="
            closeModal(
              'historyNoteDialog'
            )
          "
        >
          CANCEL
        </button>

      </div>

    </div>
  `;


  document.body.appendChild(
    overlay
  );
}


function saveHistoryNote(
  index
) {

  const h =
    S.history[index];


  if (!h) {
    return;
  }


  const text =
    document.getElementById(
      "historyNoteText"
    )?.value.trim() || "";


  h.note =
    text;
  if (S.session?.id === h.id) S.session.note = text;


  save();


  closeModal(
    "historyNoteDialog"
  );


  historyPage();
}


function deleteHistoryNote(index) {
  const h = S.history[index];
  if (!h || !h.note) return;
  if (!confirm("Delete this note?")) return;
  h.note = "";
  if (S.session?.id === h.id) S.session.note = "";
  save();
  historyPage();
}


function deleteHistory(
  index
) {

  const h =
    S.history[index];


  if (!h) {
    return;
  }


  if (
    !confirm(
      "Delete this practice session?\n\n" +
      "This action cannot be undone."
    )
  ) {

    return;
  }


  S.history.splice(
    index,
    1
  );


  save();


  historyPage();
}


function resultMultiConfig(setup) {
  const m = setup?.multi || {};
  const distances = Array.isArray(m.distances) ? m.distances.map(Number).filter(Boolean) : [];
  const count = Math.max(1, Number(m.count) || distances.length || 1);
  const ds = distances.slice(0, count);
  while (ds.length < count) ds.push(Number(setup.distance) || 30);
  const ends = Array.isArray(m.endsByDistance) ? m.endsByDistance.slice(0, count).map(v => Math.max(1, Number(v) || 1)) : [];
  while (ends.length < count) ends.push(Math.max(1, Number(m.endsPerDistance) || Number(setup.ends) || 1));
  const sequences = Array.isArray(m.roundSequences) ? m.roundSequences : [];
  return { ...m, count, distances: ds, endsByDistance: ends, roundSequences: sequences };
}

function resultMultiBlocks(setup, roundNo) {
  const m = resultMultiConfig(setup);
  if(m.roundMode==='one') {const ends=endsForRound(roundNo,setup);return [{distance:Math.max(1,Number(m.roundDistances?.[roundNo-1])||30),ends,start:1,end:ends,originalIndex:roundNo-1}];}
  let order = m.distances.map((_, i) => i);
  const mode = String(m.roundSequences?.[roundNo - 1] || (roundNo % 2 ? 'ascending' : 'descending')).toLowerCase();
  if (mode === 'descending') order = [...order].reverse();
  let cursor = 1;
  return order.map(originalIndex => {
    const ends = m.endsByDistance[originalIndex];
    const block = { distance: m.distances[originalIndex], ends, start: cursor, end: cursor + ends - 1, originalIndex };
    cursor += ends;
    return block;
  });
}

function resultFormatLines(setup) {
  if (setup?.distanceMode !== 'multiple') return [];
  return Array.from({length: Math.max(1, Number(setup.rounds) || 1)}, (_, ri) => {
    const parts = resultMultiBlocks(setup, ri + 1).map(b => `${b.distance}m × ${b.ends}E`);
    return `R${ri + 1}: ${parts.join(' - ')}`;
  });
}

function resultDistanceText(setup) {
  if (setup?.distanceMode !== 'multiple') return `${setup.distance}m`;
  const m=resultMultiConfig(setup);
  return (m.roundMode==='one'?m.roundDistances.slice(0,Number(setup.rounds)||2):m.distances).map(d=>`${d}m`).join('/');
}

function resultDistanceTotals(archer, setup) {
  if (setup?.distanceMode !== "multiple") return [];
  const config = resultMultiConfig(setup);
  const totals = (config.roundMode==='one'?config.roundDistances.slice(0,Number(setup.rounds)||2):config.distances).map(() => 0);
  for (let ri = 0; ri < Math.max(1, Number(setup.rounds) || 1); ri++) {
    for (const block of resultMultiBlocks(setup, ri + 1)) {
      for (let ei = block.start - 1; ei < block.end; ei++) {
        for (const value of (archer.scores?.[ri]?.[ei] || [])) {
          if (value !== "" && value !== null && value !== undefined) totals[block.originalIndex] += scoreValue(value);
        }
      }
    }
  }
  return totals;
}

function scoreCountFor(archer, label) {
  let n = 0;
  archer?.scores?.flat(2).forEach(v => { if (String(v) === String(label)) n++; });
  return n;
}

function resultStatLabels(setup) {
  return topMatrixLabels(setup?.matrix || '10-1, X');
}

/* =========================================================
   DETAILED RESULTS
   ========================================================= */

function detailedResult(
  index,
  origin = null
) {

  if (origin) {
    detailedResultOrigin = origin;
  }

  const h =
    S.history[index];


  if (!h) {

    historyPage();

    return;
  }


  viewHistoryIndex =
    index;


  const setup =
    h.setup ||
    DEFAULT_SETUP;


  const ranking =
    historyRanking(h);


  const dt =
    shortDateTime(
      h.completedAt ||
      h.date
    );


  const title =
    h.title ||
    "Archery Detailed Results";


  page(
    `
    <div class="result-page">

      <div class="top result-top">

        <h1>
          DETAILED RESULT
        </h1>


        <button
          class="btn soft"
          onclick="backFromDetailedResults()"
        >
          ‹ Back
        </button>

      </div>


      <section
        class="card result-header-card"
      >

        <div class="result-brand">
          SCOREBOARD
        </div>


        <h2 class="result-title">
          ${esc(title)}
        </h2>


        <div class="result-meta">

          <span>
            <b>Date</b>
            ${dt.date}
            • ${dt.day}
            • ${dt.time}
          </span>


          ${
            h.location
              ? `
              <span>
                <b>Location</b>
                ${esc(h.location)}
              </span>
              `
              : ""
          }


          ${
            setup.group
              ? (() => {
                  const vals = [...new Set(Object.values(h.groups || {}).filter(Boolean))];
                  return vals.length
                    ? `<span><b>Group No.</b>${esc(vals.join(", "))}</span>`
                    : "";
                })()
              : ""
          }


          <span>
            <b>Distance</b>
            ${setup.practiceType !== "target" ? `${setup.gameMinDistance || 5}~${setup.gameMaxDistance || 30}m` : resultDistanceText(setup)}
          </span>

          ${setup.practiceType === "target" ? `<span><b>Target Face</b>${setup.target}cm</span>` : ""}


          <span>
            <b>Matrix</b>
            ${esc(setup.matrix)}
          </span>


          <span class="result-format-meta">
            <b>Format</b>
            ${setup.practiceType !== "target"
              ? `${setup.arrows}A × ${setup.checkPoints || setup.ends}CP × ${setup.rounds}R`
              : setup.distanceMode === "multiple"
                ? `${resultFormatLines(setup).map(line => `<em>${esc(line)}</em>`).join("")}<em>${setup.arrows} Arrows/End</em>`
                : `${setup.arrows}A × ${setup.ends}E × ${setup.rounds}R`}
          </span>

        </div>

      </section>


      <section class="card">

        <div class="section result-section-title">
          RANKING SUMMARY
        </div>


        <div class="responsive-scroll">

          <table class="result-ranking-table">

            <thead>

              <tr>

                <th>
                  Rank
                </th>

                <th>
                  Archer
                </th>

                ${
                  setup.lane
                    ? `
                    <th>
                      Lane
                    </th>
                    `
                    : ""
                }

                ${
                  setup.group
                    ? `
                    <th>
                      Group
                    </th>
                    `
                    : ""
                }

                ${setup.distanceMode === "multiple" ? resultMultiConfig(setup).distances.map(d => `<th>${esc(d)}m</th>`).join("") : ""}

                <th>
                  Total
                </th>

                <th>${resultStatLabels(setup)[0]}</th>
                <th>${resultStatLabels(setup)[1]}</th>

                <th>
                  Avg
                </th>

                <th>
                  Score
                </th>

              </tr>

            </thead>


            <tbody>

              ${
                ranking
                  .map(
                    (
                      item,
                      rank
                    ) => {

                      const a =
                        item.archer;

                      const m =
                        item.metrics;


                      return `
                        <tr>

                          <td>
                            ${archerRankLabel(a,rank)}
                          </td>

                          <td>
                            <b>
                              ${esc(a.name)}
                            </b>
                          </td>

                          ${
                            setup.lane
                              ? `<td>${esc(h.lanes?.[a.name] || "-")}</td>`
                              : ""
                          }
                          ${
                            setup.group
                              ? `<td>${esc(h.groups?.[a.name] || h.groups?.["__personal__"] || "-")}</td>`
                              : ""
                          }

                          ${setup.distanceMode === "multiple" ? resultDistanceTotals(a, setup).map((v,i) => `<td><b>${retiredDistanceDisplay(a,setup,i,v)}</b></td>`).join("") : ""}

                          <td>
                            <b>
                              ${m.total}
                            </b>
                          </td>

                          <td>${scoreCountFor(a, resultStatLabels(setup)[0])}</td>
                          <td>${scoreCountFor(a, resultStatLabels(setup)[1])}</td>

                          <td>
                            ${m.avg.toFixed(2)}
                          </td>

                          <td>
                            ${m.score.toFixed(1)}%
                          </td>

                        </tr>
                      `;
                    }
                  )
                  .join("")
              }

            </tbody>

          </table>

        </div>

      </section>


      <section class="card">

        <div class="section result-section-title">
          DETAILED RESULTS
        </div>


        ${
          ranking
            .map(
              item =>
                detailedArcherHTML(
                  item.archer,
                  setup
                )
            )
            .join("")
        }

      </section>


      ${
        h.note
          ? `
          <section class="card result-note-card">

            <div class="section">
              PRACTICE NOTE
            </div>

            <p>
              ${esc(h.note)}
            </p>

          </section>
          `
          : ""
      }


      <div class="result-actions">

        <button
          class="btn soft"
          onclick="
            editResultTitle(
              ${index}
            )
          "
        >
          EDIT TITLE
        </button>


        <button
          class="btn green"
          onclick="
            shareSummary(
              ${index}
            )
          "
        >
          SHARE TO WHATSAPP
        </button>


        <button
          class="btn primary"
          onclick="
            window.print()
          "
        >
          PRINT / SAVE PDF
        </button>

      </div>


      <div class="footer result-footer">
        Developed by Abu Danial
      </div>

    </div>
    `,
    "detail"
  );
}


function detailedArcherHTML(archer, setup) {
  const m = historyMetrics(archer, setup);
  const statLabels = resultStatLabels(setup);
  const isMulti = setup.distanceMode === "multiple";

  const sections = [];
  for (let ri = 0; ri < Math.max(1, Number(setup.rounds) || 1); ri++) {
    const round = archer.scores?.[ri] || [];
    const blocks = isMulti
      ? resultMultiBlocks(setup, ri + 1)
      : [{ distance: Number(setup.distance) || 0, ends: Number(setup.ends) || 1, start: 1, end: Number(setup.ends) || 1 }];

    blocks.forEach(block => {
      let blockTotal = 0;
      const rows = Array.from({length: block.ends}, (_, localIndex) => {
        const globalEndIndex = block.start - 1 + localIndex;
        const values = round[globalEndIndex] || Array(Number(setup.arrows) || 1).fill("");
        const total = values.reduce((sum, v) => sum + scoreValue(v), 0);
        blockTotal += total;
        return `<tr><td>${localIndex + 1}</td>${[...values].sort((a,b)=>scoreValue(b)-scoreValue(a)).map(v=>`<td>${v || "-"}</td>`).join("")}<td><b>${archer.retired&&!values.some(v=>v!==""&&v!=null)?"—":total}</b></td></tr>`;
      }).join("");

      sections.push(`
        <div class="result-round">
          <h4>ROUND ${ri + 1}${isMulti ? ` - ${block.distance}m` : ""}</h4>
          <div class="responsive-scroll"><table class="detail-table">
            <thead><tr><th>${setup.practiceType !== "target" ? "CP" : "End"}</th>${Array.from({length:Number(setup.arrows)||1},(_,ai)=>`<th>${ai+1}</th>`).join("")}<th>Total</th></tr></thead>
            <tbody>${rows}</tbody>
            <tfoot><tr><td colspan="${(Number(setup.arrows)||1)+1}">${isMulti ? `${block.distance}m TOTAL` : `ROUND ${ri+1} TOTAL`}</td><td><b>${blockTotal}</b></td></tr></tfoot>
          </table></div>
        </div>`);
    });
  }

  return `<div class="result-archer">
    <h3>${esc(archer.name)}${archer.retired?" · RET":""}</h3>
    ${sections.join("")}
    <div class="result-archer-total">
      <span><b>TOTAL</b>${m.total}</span>
      <span><b>${statLabels[0]}</b>${scoreCountFor(archer, statLabels[0])}</span>
      <span><b>${statLabels[1]}</b>${scoreCountFor(archer, statLabels[1])}</span>
      <span><b>AVG</b>${m.avg.toFixed(2)}</span>
      <span><b>SCORE</b>${m.score.toFixed(1)}%</span>
    </div>
    <div class="session-breakdown-block"><div class="section session-breakdown-title">ACCURACY & POINT BREAKDOWN</div>${archerSessionBreakdownHTML(archer, setup.matrix)}</div>
  </div>`;
}

function archerSessionBreakdownHTML(archer, matrix) {
  const counts = {};
  let totalArrows = 0;

  archer.scores?.flat(2).forEach(v => {
    if (v === "") return;
    counts[v] = (counts[v] || 0) + 1;
    totalArrows++;
  });

  if (!totalArrows) return `<div class="notice">No scoring data yet.</div>`;

  const groups = [...matrixValues(matrix), "M"].map(value => ({ label: value, values: [value] }));

  return `<div class="breakdown-list">${groups.map(group => {
    const count = group.values.reduce((sum, value) => sum + (counts[value] || 0), 0);
    const pct = count / totalArrows * 100;
    return `
      <div class="breakdown-row">
        <div class="breakdown-label"><b>${esc(group.label)}:</b> <span>${count}</span></div>
        <div class="breakdown-track"><div class="breakdown-fill" style="width:${pct}%;"></div></div>
        <div class="breakdown-pct">${pct.toFixed(1)}%</div>
      </div>`;
  }).join("")}</div>`;
}


/* =========================================================
   EDIT RESULT TITLE
   ========================================================= */

function editResultTitle(
  index
) {

  const h =
    S.history[index];


  if (!h) {
    return;
  }


  if (
    document.getElementById(
      "resultTitleDialog"
    )
  ) {

    return;
  }


  const current =
    h.title ||
    "Archery Detailed Results";


  const overlay =
    document.createElement(
      "div"
    );


  overlay.id =
    "resultTitleDialog";


  overlay.className =
    "modal-overlay";


  overlay.innerHTML = `
    <div class="modal-card">

      <h3>
        EDIT TITLE
      </h3>


      <label class="field-label">
        Current Title
      </label>


      <div class="current-title-box">
        ${esc(current)}
      </div>


      <label class="field-label">
        New Title
      </label>


      <input
        id="newResultTitle"
        value=""
        placeholder="Enter new title"
      >


      <div class="modal-actions">

        <button
          class="btn green"
          onclick="
            saveResultTitle(
              ${index}
            )
          "
        >
          SAVE
        </button>


        <button
          class="btn soft"
          onclick="
            closeModal(
              'resultTitleDialog'
            )
          "
        >
          CANCEL
        </button>

      </div>

    </div>
  `;


  document.body.appendChild(
    overlay
  );
}


function saveResultTitle(
  index
) {

  const h =
    S.history[index];


  if (!h) {
    return;
  }


  const value =
    document.getElementById(
      "newResultTitle"
    )?.value.trim();


  if (!value) {

    alert(
      "Enter report title."
    );

    return;
  }


  h.title =
    value;

  // An edited Detailed Result title is also stored as the Practice History note.
  h.note =
    value;

  // Keep the active completed session in sync when the result was opened
  // directly from Scoring.
  if (S.session && S.session.id === h.id) {
    S.session.title = value;
    S.session.note = value;
  }


  save();


  closeModal(
    "resultTitleDialog"
  );


  detailedResult(
    index,
    detailedResultOrigin
  );
}


/* =========================================================
   WHATSAPP SUMMARY
   ========================================================= */

function shareSummary(
  index = viewHistoryIndex
) {

  const h =
    S.history[index];


  if (!h) {

    alert(
      "Practice result not found."
    );

    return;
  }


  const setup =
    h.setup ||
    DEFAULT_SETUP;


  const ranking =
    historyRanking(h);


  const dt =
    shortDateTime(
      h.completedAt ||
      h.date
    );


  const lines = [];


  const customShareTitle = String(h.title || "").trim();
  const defaultResultTitles = ["Archery Detailed Results", "Archery Practice Result", "Archery Practice Summary"];
  const shareTitle = customShareTitle && !defaultResultTitles.includes(customShareTitle)
    ? customShareTitle
    : "Archery Practice Result";

  lines.push(
    `🎯 *${shareTitle}*`
  );


  let dateLine =
    `${dt.date} | ` +
    `${dt.day} | ` +
    `${dt.time}`;


  if (
    setup.lane &&
    ranking.length === 1
  ) {

    const lane =
      h.lanes?.[
        ranking[0]
          .archer.name
      ];


    if (lane) {

      dateLine +=
        ` | Lane ${lane}`;
    }
  }

  if (setup.group && ranking.length === 1 && setup.practiceType === "target") {
    const groupNo =
      h.groups?.[ranking[0].archer.name] ||
      h.groups?.["__personal__"];
    if (groupNo) dateLine += ` | Group ${groupNo}`;
  }


  lines.push(
    dateLine
  );


  if (setup.practiceType !== "target") {
    let gameLine = `${setup.practiceType.toUpperCase()} GAME | ${setup.gameMinDistance || 5}~${setup.gameMaxDistance || 30}m | ${setup.matrix}`;
    if (setup.group) {
      const firstArcher = ranking[0]?.archer?.name;
      const groupNo = h.groups?.[firstArcher] || h.groups?.["__personal__"];
      if (groupNo) gameLine += ` | Group ${groupNo}`;
    }
    lines.push(gameLine);
    lines.push(`${setup.arrows}A x ${setup.checkPoints || setup.ends}CP x ${setup.rounds}R`);
  } else if (setup.distanceMode === "multiple") {
    lines.push(`${resultDistanceText(setup)} | ${setup.target}cm | ${setup.matrix}`);
    resultFormatLines(setup).forEach(line => lines.push(String(line).replace(/\s+-\s+/g, " → ")));
    lines.push(`${setup.arrows} Arrows/End`);
  } else {
    lines.push(`${setup.distance}m | ${setup.target}cm | ${setup.matrix} | ${setup.arrows}A x ${setup.ends}E x ${setup.rounds}R`);
  }


  lines.push(
    "--------------------------------------------------"
  );


  ranking.forEach(
    (
      item,
      rank
    ) => {

      const a =
        item.archer;


      const m =
        item.metrics;


      lines.push(
        `*${archerRankLabel(a,rank)}. ${a.name}*: ` +
        `${m.total}/${m.max} pts`
      );


      const roundText =
        m.rounds
          .map(
            (
              total,
              ri
            ) =>
              `R${ri + 1}:${total}`
          )
          .join(" | ");


      const statLabels = resultStatLabels(setup);
      // WhatsApp: aggregate each configured distance across all rounds,
      // matching the Detailed Results ranking and PDF columns.
      const distanceText = setup.distanceMode === "multiple"
        ? resultMultiConfig(setup).distances.map((distance, di) =>
            `${distance}m: ${resultDistanceTotals(a, setup)[di] || 0}`
          ).join(", ")
        : roundText;
      let detail =
        `     └ ${distanceText}` +
        ` | ${statLabels[0]}:${scoreCountFor(a, statLabels[0])}` +
        ` | ${statLabels[1]}:${scoreCountFor(a, statLabels[1])}` +
        ` | Avg:${m.avg.toFixed(2)}` +
        ` | Score: ${m.score.toFixed(1)}%`;


      if (
        setup.lane &&
        ranking.length > 1
      ) {

        const lane =
          h.lanes?.[
            a.name
          ];


        if (lane) {

          detail +=
            ` | Lane:${lane}`;
        }
      }

      if (setup.group && ranking.length > 1) {
        const groupNo =
          h.groups?.[a.name] ||
          h.groups?.["__personal__"];
        if (groupNo) detail += ` | Group:${groupNo}`;
      }


      lines.push(
        detail
      );


      lines.push("");
    }
  );


  lines.push(
    "--------------------------------------------------"
  );


  lines.push(
    "App: Scoreboard"
  );


  if (
    h.location
  ) {

    lines.push(
      `Loc: ${h.location}`
    );
  }


  const text =
    lines.join("\n");


  const url =
    "https://wa.me/?text=" +
    encodeURIComponent(
      text
    );


  window.open(
    url,
    "_blank"
  );
}


/* =========================================================
   LOCATION NAME
   ========================================================= */

async function resolveLocationName(
  lat,
  lon
) {

  /*
   * GPS coordinates are stored even when
   * reverse geocoding is unavailable.
   *
   * The application intentionally does not
   * force a default location such as Putatan.
   */

  try {

    const controller =
      new AbortController();


    const timeout =
      setTimeout(
        () =>
          controller.abort(),
        5000
      );


    const response =
      await fetch(
        "https://nominatim.openstreetmap.org/reverse" +
        `?format=jsonv2&lat=${encodeURIComponent(lat)}` +
        `&lon=${encodeURIComponent(lon)}`,
        {
          signal:
            controller.signal,
          headers: {
            "Accept":
              "application/json"
          }
        }
      );


    clearTimeout(
      timeout
    );


    if (
      !response.ok
    ) {

      return "";
    }


    const data =
      await response.json();


    const address =
      data.address ||
      {};


    const town =
      address.city ||
      address.town ||
      address.village ||
      address.municipality ||
      address.county ||
      "";


    const state =
      address.state ||
      "";


    if (
      town &&
      state &&
      town !== state
    ) {

      return `${town}, ${state}`;
    }


    return (
      town ||
      state ||
      data.display_name ||
      ""
    );

  } catch {

    return "";
  }
}


/* =========================================================
   UPDATE GPS LOCATION AFTER CAPTURE
   ========================================================= */

async function updateSessionLocation(
  session,
  lat,
  lon
) {

  if (
    !session ||
    !S.gps
  ) {

    return;
  }


  const name =
    await resolveLocationName(
      lat,
      lon
    );


  if (
    name
  ) {

    session.location =
      name;


    saveUnfinished();
  }
}


/* =========================================================
   PROFILE HELPERS
   ========================================================= */

function profileSessions(
  archerName
) {

  return S.history
    .filter(
      h =>
        h.archers?.some(
          a =>
            a.name ===
            archerName
        )
    )
    .sort(
      (a, b) =>
        new Date(
          a.completedAt ||
          a.date
        ) -
        new Date(
          b.completedAt ||
          b.date
        )
    );
}


function profileScoreForSession(
  h,
  archerName
) {

  const a =
    h.archers?.find(
      x =>
        x.name ===
        archerName
    );


  if (!a) {

    return null;
  }


  return historyMetrics(
    a,
    h.setup ||
    DEFAULT_SETUP
  );
}


/* =========================================================
   ARCHER PROFILE
   ========================================================= */

function profiles() {

  const names = [
    ...new Set(
      [
        ...S.archers,

        ...S.history.flatMap(
          h =>
            h.archers?.map(
              a => a.name
            ) || []
        )
      ]
    )
  ];


  if (
    !profileArcher ||
    !names.includes(
      profileArcher
    )
  ) {

    profileArcher =
      defaultArcher() ||
      names[0] ||
      "";
  }


  const sessions =
    profileArcher
      ? profileSessions(
          profileArcher
        )
      : [];

  const availableProfileMatrices = [...new Set([
    "10-1, X",
    ...sessions.map(h => h.setup?.matrix).filter(Boolean)
  ])];
  if (!availableProfileMatrices.includes(profileMatrix)) profileMatrix = "10-1, X";


  page(
    `
    ${head("ARCHER PROFILE")}


    <section class="card">

      <div class="profile-select-row">

        <div>

          <label class="field-label">
            Select Archer
          </label>


          <select
            id="profileArcher"
            onchange="
              profileArcher=
                this.value;
              profiles()
            "
          >

            ${
              names.length

                ? names
                    .map(
                      n => `
                      <option
                        value="${esc(n)}"
                        ${
                          n ===
                          profileArcher
                            ? "selected"
                            : ""
                        }
                      >
                        ${esc(n)}
                      </option>
                      `
                    )
                    .join("")

                : `
                <option value="">
                  No Archer
                </option>
                `
            }

          </select>

        </div>


        <button
          class="profile-delete"
          onclick="
            deleteProfileArcher()
          "
          title="Delete Archer"
          ${
            profileArcher
              ? ""
              : "disabled"
          }
        >
          🗑️
        </button>

      </div>

    </section>


    ${
      profileArcher

        ? `
        <section class="card">

          <div class="section-row">

            <div class="section">
              SCORE TREND (%)
            </div>

            <button class="profile-info-link" onclick="showScoreTrendInfo()">Info</button>

          </div>


          <div class="profile-period-tabs">

            <button
              class="${
                profilePeriod ===
                  "weekly"
                  ? "active"
                  : ""
              }"
              onclick="
                profilePeriod='weekly';
                profiles()
              "
            >
              WEEKLY
            </button>


            <button
              class="${
                profilePeriod ===
                  "monthly"
                  ? "active"
                  : ""
              }"
              onclick="
                profilePeriod='monthly';
                profiles()
              "
            >
              MONTHLY
            </button>


            <button
              class="${
                profilePeriod ===
                  "yearly"
                  ? "active"
                  : ""
              }"
              onclick="
                profilePeriod='yearly';
                profiles()
              "
            >
              YEARLY
            </button>

          </div>


          ${profileTrendHTML(
            sessions
          )}

        </section>


        <section class="card">

          <div class="section">
            PERSONAL BEST SCORES (per distance)
          </div>


          ${personalBestHTML(
            sessions
          )}

        </section>


        <section class="card">

          <div class="section">
            ACCURACY & POINT BREAKDOWN
          </div>


          <div class="matrix-buttons">

            ${
              [...new Set([
                "10-1, X",
                ...sessions.map(h => h.setup?.matrix).filter(m => m && m !== "10-1, X")
              ])]
                .map(
                  matrix => `
                  <button
                    class="
                      matrix-btn
                      ${
                        profileMatrix ===
                          matrix
                          ? "active"
                          : ""
                      }
                    "
                    onclick="
                      profileMatrix=
                        '${escAttr(matrix)}';
                      rerenderKeepScroll(profiles)
                    "
                  >
                    ${matrix}
                  </button>
                  `
                )
                .join("")
            }

          </div>


          ${profileBreakdownHTML(
            sessions
          )}

        </section>
        `

        : `
        <section class="card">

          <div class="notice">
            No Archer Profile available.
          </div>

        </section>
        `
    }
    `,
    "profiles"
  );
}


/* =========================================================
   DELETE PROFILE ARCHER
   ========================================================= */

function deleteProfileArcher() {

  if (
    !profileArcher
  ) {

    return;
  }


  if (
    !confirm(
      `Delete "${profileArcher}" from Archer List?\n\n` +
      "Practice History will not be deleted."
    )
  ) {

    return;
  }


  S.archers =
    S.archers.filter(
      n =>
        n !==
        profileArcher
    );


  S.active =
    S.active.filter(
      n =>
        n !==
        profileArcher
    );


  if (
    defaultArcher() ===
    profileArcher
  ) {

    localStorage.removeItem(
      "as_default_archer"
    );
  }


  save();


  profileArcher =
    "";


  profiles();
}


/* =========================================================
   PROFILE TREND
   ========================================================= */

function profileTrendHTML(
  sessions
) {

  const grouped =
    groupProfileSessions(
      sessions,
      profilePeriod
    );


  if (
    !grouped.length
  ) {

    return `
      <div class="notice">
        No practice data yet.
      </div>
    `;
  }


  const maxBars =
    12;


  const data =
    grouped.slice(
      -maxBars
    );


  return `
    <div class="trend-chart">

      ${
        data
          .map(
            item => {

              const value =
                Math.max(
                  0,
                  Math.min(
                    100,
                    item.score
                  )
                );


              return `
                <div class="trend-item">

                  <div class="trend-value">
                    ${value.toFixed(1)}%
                  </div>


                  <div class="trend-bar-wrap">

                    <div
                      class="trend-bar ${value < 50 ? "trend-average" : value < 80 ? "trend-good" : "trend-best"}"
                      style="
                        height:
                        ${Math.max(
                          3,
                          value
                        )}%;
                      "
                    >
                    </div>

                  </div>


                  <div class="trend-label">
                    ${esc(item.label)}
                  </div>

                </div>
              `;
            }
          )
          .join("")
      }

    </div>
    <div class="trend-legend">
      <span><i class="legend-dot legend-best"></i>80–100% Best</span>
      <span><i class="legend-dot legend-good"></i>50–79% Good</span>
      <span><i class="legend-dot legend-average"></i>1–49% Average</span>
    </div>
  `;
}

function showScoreTrendInfo() {
  if (document.getElementById("scoreTrendInfoDialog")) return;
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.id = "scoreTrendInfoDialog";
  overlay.innerHTML = `
    <div class="modal-card profile-info-modal">
      <div class="score-info-lang-row">
        <button class="score-info-lang active" data-lang="bm" onclick="setScoreTrendInfoLang('bm')">BM</button>
        <button class="score-info-lang" data-lang="eng" onclick="setScoreTrendInfoLang('eng')">ENG</button>
      </div>

      <div class="score-info-copy" data-copy-lang="bm">
        <div class="score-info-section-title">SCORE %</div>
        <div class="score-info-body">
          <p>Peratus markah sebenar yang diperoleh berbanding markah maksimum yang boleh dicapai berdasarkan format latihan dan scoring matrix. Contoh:</p>
          <div class="score-info-example">
            Format: 6A × 6E × 1R • 10-1, X<br>
            Markah Maksimum: 6 × 6 × 10 = 360<br>
            Markah Akhir: 280<br>
            Formula: (280 ÷ 360) × 100<br>
            <strong>Score: 77.8%</strong>
          </div>
        </div>

        <div class="score-info-section-title">AVERAGE PER ARROW (AVG)</div>
        <div class="score-info-body">
          <p>Purata mata yang diperoleh bagi setiap anak panah yang telah direkodkan. Contoh:</p>
          <div class="score-info-example">
            Jumlah Markah: 280<br>
            Jumlah Arrow: 6 × 6 = 36<br>
            Formula: 280 ÷ 36 = 7.78<br>
            <strong>Average per Arrow: 7.78</strong>
          </div>
        </div>
      </div>

      <div class="score-info-copy" data-copy-lang="eng" hidden>
        <div class="score-info-section-title">SCORE %</div>
        <div class="score-info-body">
          <p>The percentage of the actual score achieved compared with the maximum possible score based on the practice format and scoring matrix. Example:</p>
          <div class="score-info-example">
            Format: 6A × 6E × 1R • 10-1, X<br>
            Maximum Score: 6 × 6 × 10 = 360<br>
            Final Score: 280<br>
            Formula: (280 ÷ 360) × 100<br>
            <strong>Score: 77.8%</strong>
          </div>
        </div>

        <div class="score-info-section-title">AVERAGE PER ARROW (AVG)</div>
        <div class="score-info-body">
          <p>The average points obtained for each arrow that has been recorded. Example:</p>
          <div class="score-info-example">
            Total Score: 280<br>
            Total Arrows: 6 × 6 = 36<br>
            Formula: 280 ÷ 36 = 7.78<br>
            <strong>Average per Arrow: 7.78</strong>
          </div>
        </div>
      </div>

      <button class="btn blue" onclick="closeModal('scoreTrendInfoDialog')">CLOSE</button>
    </div>`;
  document.body.appendChild(overlay);
}

function setScoreTrendInfoLang(lang) {
  const modal = document.getElementById("scoreTrendInfoDialog");
  if (!modal) return;
  modal.querySelectorAll("[data-copy-lang]").forEach(el => {
    el.hidden = el.dataset.copyLang !== lang;
  });
  modal.querySelectorAll(".score-info-lang").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.lang === lang);
  });
}


function groupProfileSessions(
  sessions,
  period
) {

  const map =
    new Map();


  sessions.forEach(
    h => {

      const d =
        new Date(
          h.completedAt ||
          h.date
        );


      const metric =
        profileScoreForSession(
          h,
          profileArcher
        );


      if (!metric) {
        return;
      }


      let key = "";

      let label = "";


      if (
        period ===
        "weekly"
      ) {

        key =
          `${d.getFullYear()}-` +
          `${pad2(
            d.getMonth() + 1
          )}-` +
          `${pad2(
            d.getDate()
          )}`;

        label =
          `${pad2(
            d.getDate()
          )}/` +
          `${pad2(
            d.getMonth() + 1
          )}`;

      } else if (
        period ===
        "monthly"
      ) {

        const first =
          new Date(
            d.getFullYear(),
            d.getMonth(),
            d.getDate() -
              d.getDay()
          );


        key =
          first.toISOString()
            .slice(
              0,
              10
            );


        label =
          `${pad2(
            first.getDate()
          )}/` +
          `${pad2(
            first.getMonth() + 1
          )}`;

      } else {

        key =
          `${d.getFullYear()}-` +
          `${pad2(
            d.getMonth() + 1
          )}`;

        label =
          d.toLocaleDateString(
            "en-US",
            {
              month: "short",
              year: "2-digit"
            }
          );
      }


      if (
        !map.has(key)
      ) {

        map.set(
          key,
          {
            label,
            total:
              0,
            count:
              0
          }
        );
      }


      const item =
        map.get(key);


      item.total +=
        metric.score;

      item.count++;
    }
  );


  return [
    ...map.values()
  ].map(
    item => ({
      label:
        item.label,
      score:
        item.count
          ? item.total /
            item.count
          : 0
    })
  );
}


/* =========================================================
   PERSONAL BEST
   ========================================================= */

function personalBestHTML(
  sessions
) {

  const best = new Map();

  sessions.forEach(h => {
    const setup = h.setup || DEFAULT_SETUP;
    const archer = h.archers?.find(x => x.name === profileArcher);
    if (!archer) return;

    const historyIndex = S.history.indexOf(h);
    const date = h.completedAt || h.date;

    if (setup.distanceMode === "multiple") {
      const distances = [...new Set((setup.multi?.distances || []).map(Number).filter(Boolean))];

      distances.forEach(distance => {
        let total = 0;
        let arrowsShot = 0;
        const rounds = Math.max(1, Number(setup.rounds) || 1);

        for (let r = 1; r <= rounds; r++) {
          resultMultiBlocks(setup, r)
            .filter(b => Number(b.distance) === distance)
            .forEach(b => {
              for (let e = b.start - 1; e < b.end; e++) {
                (archer.scores?.[r - 1]?.[e] || []).forEach(v => {
                  if (v === "") return;
                  total += scoreValue(v);
                  arrowsShot++;
                });
              }
            });
        }

        if (!arrowsShot) return;
        const maxPoint = maxPointForMatrix(setup.matrix);
        const score = maxPoint > 0 ? (total / (arrowsShot * maxPoint)) * 100 : 0;
        const current = best.get(distance);

        if (!current || total > current.total) {
          best.set(distance, { total, score, date, historyIndex });
        }
      });

      return;
    }

    const metric = profileScoreForSession(h, profileArcher);
    if (!metric) return;

    const distance = Number(setup.fixedArcher?.version === 1 ? (archer.fixedDistance || setup.fixedArcher.distances[h.archers.indexOf(archer)%3]) : setup.distance) || 0;
    if (!distance) return;

    const current = best.get(distance);
    if (!current || metric.total > current.total) {
      best.set(distance, {
        total: metric.total,
        score: metric.score,
        date,
        historyIndex
      });
    }
  });


  if (
    !best.size
  ) {

    return `
      <div class="notice">
        No Personal Best recorded yet.
      </div>
    `;
  }


  return `
    <div class="pb-list">

      ${
        [
          ...best.entries()
        ]
          .sort(
            (
              a,
              b
            ) =>
              a[0] -
              b[0]
          )
          .map(
            (
              [
                distance,
                data
              ]
            ) => {

              const dt =
                shortDateTime(
                  data.date
                );


              return `
                <div class="pb-row pb-row-clickable" role="button" tabindex="0"
                  onclick="openPersonalBestResult(${data.historyIndex})"
                  onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openPersonalBestResult(${data.historyIndex})}">

                  <div>
                    <b>
                      ${distance}M
                    </b>

                    <small>
                      ${dt.date}
                    </small>
                  </div>


                  <div>
                    <b>
                      ${data.total} pts
                    </b>

                    <small>
                      ${data.score.toFixed(1)}%
                    </small>
                  </div>

                </div>
              `;
            }
          )
          .join("")
      }

    </div>
  `;
}


function openPersonalBestResult(index) {
  if (index < 0 || !S.history[index]) return;
  detailedResult(index, "profile");
}


/* =========================================================
   PROFILE POINT BREAKDOWN
   ========================================================= */

function profileBreakdownHTML(
  sessions
) {

  const counts = {};

  let totalArrows = 0;


  sessions.forEach(
    h => {

      if (
        h.setup?.matrix !==
        profileMatrix
      ) {

        return;
      }


      const a =
        h.archers?.find(
          x =>
            x.name ===
            profileArcher
        );


      if (!a) {
        return;
      }


      a.scores
        ?.flat(2)
        .forEach(
          v => {

            if (
              v === ""
            ) {

              return;
            }


            counts[v] =
              (
                counts[v] ||
                0
              ) + 1;


            totalArrows++;
          }
        );
    }
  );


  if (
    !totalArrows
  ) {

    return `
      <div class="notice">
        No ${esc(profileMatrix)}
        practice data yet.
      </div>
    `;
  }


  const groups = [...matrixValues(profileMatrix), "M"].map(value => ({ label: value, values: [value] }));

  return `
    <div class="breakdown-list">

      ${
        groups
          .map(
            group => {

              const count =
                group.values
                  .reduce(
                    (
                      sum,
                      value
                    ) =>
                      sum +
                      (
                        counts[
                          value
                        ] || 0
                      ),
                    0
                  );


              const pct =
                count /
                totalArrows *
                100;


              return `
                <div class="breakdown-row">

                  <div class="breakdown-label">

                    <b>
                      ${group.label}
                    </b>

                    <span>
                      ${count}
                    </span>

                  </div>


                  <div class="breakdown-track">

                    <div
                      class="breakdown-fill"
                      style="
                        width:
                        ${pct}%;
                      "
                    >
                    </div>

                  </div>


                  <div class="breakdown-pct">
                    ${pct.toFixed(1)}%
                  </div>

                </div>
              `;
            }
          )
          .join("")
      }

    </div>
  `;
}

/* =========================================================
   SETTINGS
   ========================================================= */

function settings() {

  if (!timerDraft) timerDraft = { ...S.timer };

  page(
    `
    ${head("SETTINGS")}


    <section class="card">

      <div class="section">
        DISPLAY
      </div>


      <label class="field-label">
        Font Size
      </label>


      <div class="setting-choice">

        ${
          [
            ["small", "Small"],
            ["normal", "Normal"],
            ["large", "Large"]
          ]
            .map(
              ([value, label]) => `
              <button
                class="
                  ${
                    S.font === value
                      ? "active"
                      : ""
                  }
                "
                onclick="
                  setFont(
                    '${value}'
                  )
                "
              >
                ${label}
              </button>
              `
            )
            .join("")
        }

      </div>

    </section>


    <section class="card">

      <div class="section">
        LOCATION
      </div>


      <label class="setting-toggle">

        <div>

          <b>
            Auto Detect GPS
          </b>

          <small>
            Add location to new practice sessions
            when permission is available.
          </small>

        </div>


        <input
          type="checkbox"
          ${
            S.gps
              ? "checked"
              : ""
          }
          onchange="
            setGPS(
              this.checked
            )
          "
        >

      </label>


      <p class="help">
        If OFF, permission is denied or location
        cannot be resolved, Loc is omitted from
        WhatsApp and Detailed Results.
      </p>

    </section>


    <section class="card">

      <div class="section">
        TIMER
      </div>


      <div class="settings-grid">

        <label>

          <span>
            Preparation
          </span>

          <div class="input-unit">

            <input
              id="timerPrepSetting"
              type="number"
              min="1"
              value="${timerDraft.prep}"
              oninput="timerSettingChanged()"
            >

            <span>
              sec
            </span>

          </div>

        </label>


        <label>

          <span>
            Shooting
          </span>

          <div class="input-unit">

            <input
              id="timerShootSetting"
              type="number"
              min="1"
              value="${timerDraft.shoot}"
              oninput="timerSettingChanged()"
            >

            <span>
              sec
            </span>

          </div>

        </label>


        <label>

          <span>
            Warning
          </span>

          <div class="input-unit">

            <input
              id="timerWarnSetting"
              type="number"
              min="1"
              value="${timerDraft.warn}"
              oninput="timerSettingChanged()"
            >

            <span>
              sec
            </span>

          </div>

        </label>

      </div>


      <label class="field-label">Whistle Sound</label>
      <div class="setting-choice" id="whistleSoundChoices">
        <button type="button" class="${(timerDraft.whistleSound||'classic')==='classic'?'active':''}" onclick="selectWhistleSound('classic')">Classic Whistle</button>
        <button type="button" class="${timerDraft.whistleSound==='modern'?'active':''}" onclick="selectWhistleSound('modern')">Modern Whistle</button>
      </div>
      <div class="row">
        <button class="btn soft" type="button" onclick="testWhistle()">PREVIEW SELECTED SOUND</button>
      </div>

      <label class="field-label">
        Whistle Volume
      </label>


      <div class="volume-row">

        <input
          id="whistleVolume"
          type="range"
          min="0"
          max="100"
          value="${timerDraft.volume ?? 100}"
          oninput="
            whistleVolumeValue.textContent=this.value + '%';
            timerSettingChanged()
          "
        >


        <b
          id="whistleVolumeValue"
        >
          ${timerDraft.volume ?? 100}%
        </b>

      </div>


      <div class="row">

        <button
          class="btn primary"
          onclick="
            testWhistle()
          "
        >
          TEST WHISTLE
        </button>

      </div>


      <div id="timerSaveActions" class="timer-save-actions ${timerDirty ? "show" : ""}">
        <button class="btn green" onclick="saveTimerDraft()">SAVE</button>
        <button class="btn soft" onclick="cancelTimerDraft()">CANCEL</button>
      </div>

      <p class="help">
        Whistle volume is limited by your
        phone/tablet system volume.
      </p>

    </section>


    <section class="card">

      <div class="section">
        DATA
      </div>


      <div class="settings-actions">

        <button
          class="btn primary"
          onclick="
            exportExcelDialog()
          "
        >
          EXPORT EXCEL
        </button>


        <button
          class="btn soft"
          onclick="
            exportBackup()
          "
        >
          BACKUP DATA
        </button>


        <label class="btn soft file-import-btn">

          RESTORE DATA

          <input
            type="file"
            accept=".json,application/json"
            onchange="
              restoreBackup(
                this
              )
            "
          >

        </label>

      </div>

    </section>


    <section class="card danger-zone">

      <div class="section">
        FACTORY RESET
      </div>


      <p>
        Delete all Archer Lists, Practice History,
        Presets, Settings, unfinished sessions and Elimination Round records
        stored on this device.
      </p>


      <button
        class="btn danger full"
        onclick="
          factoryReset()
        "
      >
        FACTORY RESET
      </button>

    </section>
    `,
    "settings"
  );
}


function setFont(value) {

  S.font = value;
  document.documentElement.classList.remove("font-small", "font-normal", "font-large");
  document.documentElement.classList.add(`font-${value}`);
  save();
  settings();
}


function setGPS(value) {

  S.gps =
    !!value;


  save();
}


function readTimerDraftFromForm() {
  const prep = document.getElementById("timerPrepSetting");
  const shoot = document.getElementById("timerShootSetting");
  const warn = document.getElementById("timerWarnSetting");
  const volume = document.getElementById("whistleVolume");
  timerDraft = {
    ...S.timer,
    whistleSound: timerDraft?.whistleSound || S.timer.whistleSound || 'classic',
    prep: Math.max(1, Number(prep?.value) || 10),
    shoot: Math.max(1, Number(shoot?.value) || 120),
    warn: Math.max(1, Number(warn?.value) || 10),
    volume: Math.max(0, Math.min(100, Number(volume?.value) || 0))
  };
}

function selectWhistleSound(sound) {
  if (!timerDraft) timerDraft={...S.timer};
  timerDraft.whistleSound=sound==='modern'?'modern':'classic';
  timerDirty=true;
  document.querySelectorAll('#whistleSoundChoices button').forEach((b,i)=>b.classList.toggle('active',i===(timerDraft.whistleSound==='modern'?1:0)));
  document.getElementById('timerSaveActions')?.classList.add('show');
}

function timerSettingChanged() {
  readTimerDraftFromForm();
  timerDirty = true;
  document.getElementById("timerSaveActions")?.classList.add("show");
}

function saveTimerSettings() { saveTimerDraft(); }

function saveTimerDraft() {
  readTimerDraftFromForm();
  S.timer = { ...timerDraft };
  timerDirty = false;
  save();
  settings();
}

function cancelTimerDraft() {
  timerDraft = { ...S.timer };
  timerDirty = false;
  settings();
}


/* =========================================================
   WHISTLE
   ========================================================= */

// R164: Unlock Web Audio during the user's START gesture, then reuse decoded
// whistle samples for timer-triggered transitions (iOS Safari/PWA).
const iosWhistleBuffers = Object.create(null);
const iosWhistleLoading = Object.create(null);
const timerAudioDiagnostics = [];
function timerAudioLog(message) {
  const entry = new Date().toLocaleTimeString() + ' ' + message;
  timerAudioDiagnostics.push(entry);
  if (timerAudioDiagnostics.length > 16) timerAudioDiagnostics.shift();
  const el = document.getElementById('timerAudioDiagnostics');
  if (el) el.textContent = timerAudioDiagnostics.join('\\n');
}
function copyTimerAudioDiagnostics() {
  const report = 'SCOREBOARD iOS Timer Audio Diagnostics\\n' +
    'User agent: ' + navigator.userAgent + '\\n' +
    timerAudioDiagnostics.join('\\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(report).then(() => alert('Audio diagnostics copied.')).catch(() => prompt('Copy audio diagnostics:', report));
  } else prompt('Copy audio diagnostics:', report);
}

let iosTimerKeepAlive = null;
function keepTimerAudioActive() {
  try {
    if (!audioCtx || audioCtx.state === 'closed') return;
    if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
    if (iosTimerKeepAlive) return;
    // A silent active graph helps WebKit keep the user-unlocked context
    // available for subsequent timer transitions without new gestures.
    const oscillator = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    gain.gain.value = 0;
    oscillator.connect(gain);
    gain.connect(audioCtx.destination);
    oscillator.start();
    iosTimerKeepAlive = {oscillator,gain};
  } catch (error) { console.warn('Timer audio activation:',error); }
}
function stopTimerAudioKeepAlive() {
  if (!iosTimerKeepAlive) return;
  try { iosTimerKeepAlive.oscillator.stop(); } catch {}
  try { iosTimerKeepAlive.oscillator.disconnect(); iosTimerKeepAlive.gain.disconnect(); } catch {}
  iosTimerKeepAlive = null;
}


function prepareTimerWhistleAudio() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) { timerAudioLog('AudioContext unavailable'); return; }
    audioCtx = audioCtx || new AudioContextClass();
    timerAudioLog('Prepare: context=' + audioCtx.state);
    if (audioCtx.state === "suspended") audioCtx.resume().then(() => timerAudioLog('Context resumed: ' + audioCtx.state)).catch(e => timerAudioLog('Resume failed: ' + e.name));
    keepTimerAudioActive();
    for (const source of [whistleAsset(), 'assets/modern-whistle.mp3?v=151', timerWarningAsset()]) {
      if (iosWhistleBuffers[source] || iosWhistleLoading[source]) continue;
      iosWhistleLoading[source] = fetch(source)
        .then(response => {
          if (!response.ok) throw new Error("Whistle audio unavailable");
          return response.arrayBuffer();
        })
        .then(data => audioCtx.decodeAudioData(data))
        .then(buffer => { iosWhistleBuffers[source] = buffer; timerAudioLog('Decoded: ' + source.split('/').pop()); })
        .catch(e => { timerAudioLog('Decode failed: ' + source.split('/').pop() + ' ' + e.message); })
        .finally(() => { delete iosWhistleLoading[source]; });
    }
  } catch {}
}

function playPreparedTimerWhistle(source, volume, maxDurationMs) {
  const buffer = iosWhistleBuffers[source];
  if (!buffer || !audioCtx) { timerAudioLog('Buffer unavailable: ' + source.split('/').pop()); return false; }
  if (audioCtx.state !== 'running') { timerAudioLog('Playback blocked: context=' + audioCtx.state); audioCtx.resume().catch(e => timerAudioLog('Resume failed: ' + e.name)); return false; }
  try {
    const node = audioCtx.createBufferSource();
    const gain = audioCtx.createGain();
    node.buffer = buffer;
    gain.gain.value = volume;
    node.connect(gain);
    gain.connect(audioCtx.destination);
    node.start(0);
    timerAudioLog('WebAudio started: ' + source.split('/').pop());
    if (Number.isFinite(maxDurationMs) && maxDurationMs > 0)
      node.stop(audioCtx.currentTime + Math.min(buffer.duration, maxDurationMs / 1000));
    node.onended = () => { try { node.disconnect(); gain.disconnect(); } catch {} };
    return true;
  } catch (e) { timerAudioLog('WebAudio error: ' + e.message); return false; }
}

function whistleAsset() {

  return "assets/referee-whistle.mp3?v=32";
}


// Two short beeps cut from the supplied warning-alarm recording. Reuse
// the context unlocked by START (especially Safari / installed PWAs).
function timerWarningAsset() {
  return 'assets/timer-warning-double-beep.mp3?v=1';
}
function fallbackTimerWarning(volume) {
  try {
    if (!audioCtx || audioCtx.state !== 'running' || volume <= 0) return;
    const start = audioCtx.currentTime;
    for (const offset of [0, 0.5]) {
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = 'triangle'; osc.frequency.value = 1050;
      gain.gain.value = volume * 0.35;
      osc.connect(gain); gain.connect(audioCtx.destination);
      gain.gain.setValueAtTime(volume * 0.35, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, start + offset + 0.29);
      osc.start(start + offset); osc.stop(start + offset + 0.3);
      osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch {} };
    }
  } catch {}
}
function playTimerWarning() {
  const volume = Math.max(0, Math.min(1, (S.timer.volume ?? 100) / 100));
  if (volume === 0) return;
  const source = timerWarningAsset();
  if (playPreparedTimerWhistle(source, volume, null)) return;
  try {
    const audio = new Audio(source);
    audio.volume = volume;
    Promise.resolve(audio.play()).catch(() => fallbackTimerWarning(volume));
  } catch { fallbackTimerWarning(volume); }
}


function playWhistleOnce(
  maxDurationMs = null
) {

  const volume =
    Math.max(
      0,
      Math.min(
        1,
        (
          (timerDirty && timerDraft ? timerDraft.volume : S.timer.volume) ??
          100
        ) / 100
      )
    );


  /*
   * Use real whistle audio when
   * assets/referee-whistle.mp3 is available.
   */

  const selectedSound = (timerDirty && timerDraft ? timerDraft.whistleSound : S.timer.whistleSound) || 'classic';
  // Both options use their actual uploaded audio files.
  const audioSource = selectedSound === 'modern' || selectedSound === 'sharp'
    ? 'assets/modern-whistle.mp3?v=151'
    : whistleAsset();

  // Timer transitions have no user gesture; use the unlocked Web Audio buffer.
  if (playPreparedTimerWhistle(audioSource, volume, maxDurationMs)) return;

  timerAudioLog('HTMLAudio fallback: ' + audioSource.split('/').pop());
  const audio =
    new Audio(
      audioSource
    );


  audio.volume =
    volume;


  audio
    .play()
    .then(
      () => {
        if (
          Number.isFinite(maxDurationMs) &&
          maxDurationMs > 0
        ) {
          setTimeout(
            () => {
              try {
                audio.pause();
                audio.currentTime = 0;
              } catch {}
            },
            maxDurationMs
          );
        }
      }
    )
    .catch(
      (error) => {
        timerAudioLog('HTMLAudio failed: ' + (error && error.name));

        /*
         * Fallback tone only when the
         * whistle asset is unavailable
         * or cannot be played.
         */

        fallbackWhistleTone(
          volume
        );
      }
    );
}


function fallbackWhistleTone(
  volume = 1
) {

  try {

    audioCtx =
      audioCtx ||
      new (
        window.AudioContext ||
        window.webkitAudioContext
      )();


    const osc =
      audioCtx.createOscillator();


    const gain =
      audioCtx.createGain();


    osc.type =
      "sine";


    osc.frequency.value =
      1850;


    gain.gain.value =
      Math.min(
        0.25,
        volume * 0.25
      );


    osc.connect(
      gain
    );


    gain.connect(
      audioCtx.destination
    );


    osc.start();


    gain.gain
      .exponentialRampToValueAtTime(
        0.001,
        audioCtx.currentTime +
        0.22
      );


    osc.stop(
      audioCtx.currentTime +
      0.23
    );

  } catch {
    /* no audio */
  }
}


function whistle(
  count = 1,
  maxDurationMs = null,
  gapMs = 500
) {

  for (
    let i = 0;
    i < count;
    i++
  ) {

    setTimeout(
      () =>
        playWhistleOnce(maxDurationMs),
      i * gapMs
    );
  }
}


function testWhistle() {

  // Short preview only; timer whistles keep their configured duration.
  whistle(1, 650);
}


/* =========================================================
   TIMER
   ========================================================= */

function timerPage() {

  if (
    !S.session
  ) {

    setup();

    return;
  }


  clearInterval(
    timerInt
  );


  timerInt =
    null;


  timerPaused =
    false;


  page(
    `
    <div class="timer-page">

      <div class="top">

        <h1>
          ARCHERY TIMER
        </h1>


        <button
          class="btn soft"
          onclick="
            scoring()
          "
        >
          ‹ Scoring
        </button>

      </div>


      <section
        id="timerDisplay"
        class="
          timer-display
          timer-idle
        "
      >

        <div
          id="timerStage"
          class="timer-stage"
        >
          READY
        </div>


        <div
          id="timerClock"
          class="timer-clock"
        >
          ${
            formatTimer(
              S.timer.prep
            )
          }
        </div>


        <div
          id="timerHint"
          class="timer-hint"
        >
          Press START
        </div>

      </section>


      <div class="timer-actions">

        <button
          class="btn green"
          onclick="
            startArcheryTimer()
          "
        >
          START
        </button>


        <button
          class="btn soft timer-pause-btn"
          onclick="
            pauseArcheryTimer()
          "
        >
          PAUSE / RESUME
        </button>


        <button
          class="btn danger"
          onclick="
            resetArcheryTimer()
          "
        >
          RESET
        </button>

      </div>


      <details class="card" style="margin-top:12px">
        <summary>iPhone Audio Diagnostics (R168)</summary>
        <pre id="timerAudioDiagnostics" style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;max-height:240px;overflow:auto"></pre>
        <button class="btn soft" onclick="copyTimerAudioDiagnostics()">COPY DIAGNOSTICS</button>
      </details>

      <section class="card">

        <div class="timer-legend">

          <span>
            🔴 Preparation
          </span>

          <span>
            🟢 Shooting
          </span>

          <span>
            🟠 Warning
          </span>

          <span>
            🔴 Stop
          </span>

        </div>

      </section>

    </div>
    `,
    "timer"
  );
}


function formatTimer(
  seconds
) {

  seconds =
    Math.max(
      0,
      Math.ceil(seconds)
    );


  const min =
    Math.floor(
      seconds / 60
    );


  const sec =
    seconds % 60;


  return (
    `${pad2(min)}:` +
    `${pad2(sec)}`
  );
}


function timerRender(
  stage,
  seconds,
  className,
  hint = ""
) {

  const display =
    document.getElementById(
      "timerDisplay"
    );


  const stageEl =
    document.getElementById(
      "timerStage"
    );


  const clock =
    document.getElementById(
      "timerClock"
    );


  const hintEl =
    document.getElementById(
      "timerHint"
    );


  if (display) {

    display.className =
      `timer-display ${className}`;
  }


  if (stageEl) {

    stageEl.textContent =
      stage;
  }


  if (clock) {

    clock.textContent =
      formatTimer(
        seconds
      );
  }


  if (hintEl) {

    hintEl.textContent =
      hint;
  }
}


function startArcheryTimer() {

  timerAudioLog('START pressed');
  prepareTimerWhistleAudio();

  clearInterval(
    timerInt
  );


  timerPaused =
    false;


  const prep =
    Math.max(
      1,
      Number(
        S.timer.prep
      ) || 10
    );


  const shoot =
    Math.max(
      1,
      Number(
        S.timer.shoot
      ) || 120
    );


  const warning = Math.min(Math.max(0, shoot - 1), Math.max(1, Number(S.timer.warn) || 10));
  let warned = false;


  let stage =
    "prep";


  let remaining =
    prep;


  whistle(2);


  timerRender(
    "PREPARATION",
    remaining,
    "timer-prep",
    "Get ready"
  );


  timerInt =
    setInterval(
      () => {

        if (
          timerPaused
        ) {

          return;
        }


        remaining--;


        if (
          stage ===
            "prep" &&
          remaining <= 0
        ) {

          timerAudioLog("Transition: SHOOTING");
          stage =
            "shoot";


          remaining =
            shoot;


          whistle(1);


          timerRender(
            "SHOOTING",
            remaining,
            "timer-shoot",
            "Start shooting"
          );


          return;
        }


        if (
          stage ===
            "shoot"
        ) {

          if (!warned && remaining > 0 && remaining <= warning) {
            warned = true;
            playTimerWarning();

            timerRender(
              "WARNING",
              remaining,
              "timer-warning",
              "Time running out"
            );

          } else {

            timerRender(
              remaining <=
                warning
                ? "WARNING"
                : "SHOOTING",

              remaining,

              remaining <=
                warning
                ? "timer-warning"
                : "timer-shoot",

              remaining <=
                warning
                ? "Time running out"
                : "Shooting"
            );
          }


          if (
            remaining <= 0
          ) {

            clearInterval(
              timerInt
            );


            timerInt =
              null;


            timerAudioLog("Transition: STOP");
            whistle(
              2,
              null,
              1250
            );


            if (
              navigator.vibrate &&
              S.timer.vibration
            ) {

              navigator.vibrate(
                [
                  200,
                  100,
                  200,
                  100,
                  200
                ]
              );
            }


            timerRender(
              "STOP",
              0,
              "timer-stop",
              "End complete"
            );
          }

        } else {

          timerRender(
            "PREPARATION",
            remaining,
            "timer-prep",
            "Get ready"
          );
        }

      },
      1000
    );
}


function pauseArcheryTimer() {

  if (
    !timerInt
  ) {

    return;
  }


  timerPaused =
    !timerPaused;


  const hint =
    document.getElementById(
      "timerHint"
    );


  if (hint) {

    hint.textContent =
      timerPaused
        ? "PAUSED"
        : "RESUMED";
  }
}


function resetArcheryTimer() {

  clearInterval(
    timerInt
  );


  timerInt =
    null;


  timerPaused =
    false;


  stopTimerAudioKeepAlive();

  timerRender(
    "READY",
    S.timer.prep,
    "timer-idle",
    "Press START"
  );
}


/* =========================================================
   CSV EXPORT
   ========================================================= */

function exportExcelDialog() {

  if (
    !S.history.length
  ) {

    alert(
      "No Practice History to export as Excel (.xlsx)."
    );

    return;
  }


  if (
    document.getElementById(
      "csvDialog"
    )
  ) {

    return;
  }


  const overlay =
    document.createElement(
      "div"
    );


  overlay.id =
    "csvDialog";


  overlay.className =
    "modal-overlay";


  overlay.innerHTML = `
    <div class="modal-card csv-modal">

      <h3>
        EXPORT EXCEL
      </h3>


      <p>
        Select the practice session(s)
        to export.
      </p>


      <div class="csv-select-all">

        <label>

          <input
            id="csvAll"
            type="checkbox"
            onchange="
              toggleAllCSV(
                this.checked
              )
            "
          >

          Select All

        </label>

      </div>


      <div class="csv-session-list">

        ${
          S.history
            .map(
              (
                h,
                index
              ) => {

                const dt =
                  shortDateTime(
                    h.completedAt ||
                    h.date
                  );


                return `
                  <label class="csv-session-row">

                    <input
                      class="csv-session-check"
                      type="checkbox"
                      value="${index}"
                    >


                    <span>

                      <b>
                        ${dt.date}
                      </b>

                      <small>
                        ${
                          h.setup?.distance ||
                          "-"
                        }M •
                        ${
                          h.setup?.arrows ||
                          "-"
                        }A ×
                        ${
                          h.setup?.ends ||
                          "-"
                        }E ×
                        ${
                          h.setup?.rounds ||
                          "-"
                        }R
                      </small>

                    </span>

                  </label>
                `;
              }
            )
            .join("")
        }

      </div>


      <div class="modal-actions">

        <button
          class="btn green"
          onclick="
            exportSelectedExcel()
          "
        >
          EXPORT
        </button>


        <button
          class="btn soft"
          onclick="
            closeModal(
              'csvDialog'
            )
          "
        >
          CANCEL
        </button>

      </div>

    </div>
  `;


  document.body.appendChild(
    overlay
  );
}


function toggleAllCSV(
  checked
) {

  document
    .querySelectorAll(
      ".csv-session-check"
    )
    .forEach(
      el => {

        el.checked =
          checked;
      }
    );
}


function csvEscape(value) {

  const s =
    String(
      value ?? ""
    );


  if (
    /[",\n]/.test(s)
  ) {

    return (
      '"' +
      s.replace(
        /"/g,
        '""'
      ) +
      '"'
    );
  }


  return s;
}



function currentPracticeDistanceForSetup(setup, round, end) {
  if (!setup || setup.distanceMode !== "multiple") return Number(setup?.distance) || 30;
  const m = setup.multi || {};
  if(m.roundMode==='one')return Math.max(1,Number(m.roundDistances?.[round-1])||30);
  const distances = Array.isArray(m.distances) && m.distances.length ? m.distances.map(Number) : [30,40,50];
  const ends = Array.isArray(m.endsByDistance) && m.endsByDistance.length ? m.endsByDistance.map(Number) : distances.map(()=>Math.max(1, Number(m.endsPerDistance)||5));
  const order = Array.isArray(m.orders) ? (m.orders[Math.max(0, round-1)] || "asc") : "asc";
  const seq = order === "desc" ? [...distances].reverse() : [...distances];
  let cursor = 1;
  for (const d of seq) {
    const idx = distances.indexOf(Number(d));
    const count = Math.max(1, Number(ends[idx]) || 1);
    if (end >= cursor && end < cursor + count) return Number(d);
    cursor += count;
  }
  return Number(seq[seq.length-1] || distances[0] || 30);
}


function exportSelectedExcel() {
  const indexes = [...document.querySelectorAll(".csv-session-check:checked")].map(el => Number(el.value));
  if (!indexes.length) {
    alert("Select at least one session.");
    return;
  }

  const rows = [];
  indexes.forEach((index, sessionPos) => {
    const h = S.history[index];
    if (!h) return;
    const setup = h.setup || DEFAULT_SETUP;
    const dt = shortDateTime(h.completedAt || h.date);
    const statLabels = resultStatLabels(setup);
    const isGame = setup.practiceType && setup.practiceType !== "target";
    const isMulti = !isGame && setup.distanceMode === "multiple";
    const sessionTitle = String(h.title || "").trim() || "Archery Practice Result";
    const fixedTeams = setup.fixedArcher?.version === 1 ? fixedTeamResults(h) : [];
    const groupValues = [...new Set(Object.values(h.groups || {}).filter(Boolean))];
    const laneValues = [...new Set(Object.values(h.lanes || {}).filter(Boolean))];

    if (sessionPos) rows.push([]);
    rows.push([sessionTitle]);
    rows.push(["Date", dt.date, "Day", dt.day, "Time", dt.time]);
    if (isGame) {
      rows.push(["Format", `${String(setup.practiceType).toUpperCase()} GAME`, "Distance", `${setup.gameMinDistance || 5}~${setup.gameMaxDistance || 30}m`]);
      rows.push(["Matrix", setup.matrix, "Rounds", setup.rounds, "Check Points", setup.checkPoints || setup.ends, "Arrows / CP", setup.arrows]);
    } else if (isMulti) {
      rows.push(["Distance", resultDistanceText(setup), "Target Face", `${setup.target}cm`, "Matrix", setup.matrix]);
      resultFormatLines(setup).forEach((line, i) => rows.push([`Round ${i + 1}`, String(line).replace(/\s+-\s+/g, " → ")]));
      rows.push(["Arrows / End", setup.arrows]);
    } else {
      rows.push(["Distance", resultDistanceText(setup), "Target Face", `${setup.target}cm`, "Matrix", setup.matrix]);
      fixedTeams.forEach(team => rows.push(["Team", team.name, "Team Score", team.total, "Rank", team.rank]));
      rows.push(["Format", `${setup.arrows}A × ${setup.ends}E × ${setup.rounds}R`]);
    }
    if (setup.lane && laneValues.length) rows.push(["Lane", laneValues.join(", ")]);
    if (setup.group && groupValues.length) rows.push(["Group", groupValues.join(", ")]);
    if (h.location) rows.push(["Location", h.location]);
    rows.push([]);

    (h.archers || []).forEach((archer, archerIndex) => {
      const metrics = historyMetrics(archer, setup);
      if (fixedTeams.length && archerIndex % 3 === 0) rows.push(["Team", fixedTeams[Math.floor(archerIndex/3)]?.name || ""]);
      rows.push([`${archerIndex + 1}. ${archer.name}`, `${metrics.total} pts`]);
      if (setup.lane && h.lanes?.[archer.name]) rows.push(["Lane", h.lanes[archer.name]]);
      if (setup.group && (h.groups?.[archer.name] || h.groups?.["__personal__"])) rows.push(["Group", h.groups?.[archer.name] || h.groups?.["__personal__"]]);

      const maxArrows = Math.max(1, Number(setup.arrows) || 1);
      const tableHeader = ["Round", isGame ? "CP" : "Distance", isGame ? "CP No." : "End", ...Array.from({length:maxArrows}, (_,i)=>`A${i+1}`), isGame ? "CP Total" : "End Total", "Cumulative"];
      rows.push(tableHeader);
      let cumulative = 0;
      for (let r=0; r<Math.max(1, Number(setup.rounds)||1); r++) {
        const endCount = endsForRound(r+1,setup);
        for (let e=0; e<endCount; e++) {
          const vals = archer.scores?.[r]?.[e] || [];
          const endTotal = vals.reduce((sum,v)=>sum+scoreValue(v),0);
          cumulative += endTotal;
          let distanceLabel = "";
          if (isGame) distanceLabel = `${setup.gameMinDistance || 5}~${setup.gameMaxDistance || 30}m`;
          else if (isMulti) distanceLabel = `${currentPracticeDistanceForSetup(setup, r+1, e+1)}m`;
          else distanceLabel = setup.fixedArcher?.version === 1 ? `${archer.fixedDistance || setup.fixedArcher.distances[archerIndex%3]}m` : `${setup.distance}m`;
          rows.push([r+1, distanceLabel, e+1, ...Array.from({length:maxArrows},(_,i)=>vals[i] || ""), endTotal, cumulative]);
        }
      }
      rows.push(["TOTAL", metrics.total, statLabels[0], scoreCountFor(archer, statLabels[0]), statLabels[1], scoreCountFor(archer, statLabels[1]), "AVG", metrics.avg.toFixed(2), "SCORE %", metrics.score.toFixed(1)]);
      rows.push([]);
    });
  });

  const xlsxBlob = buildCenteredXLSX(rows);
  downloadBlobFile(`scoreboard-${Date.now()}.xlsx`, xlsxBlob);
  closeModal("csvDialog");
}


/* =========================================================
   EXCEL XLSX EXPORT
   All worksheet cells use a centered alignment style.
   ========================================================= */

function xmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function excelColumnName(index) {
  let name = "";
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function u16(n) {
  return new Uint8Array([n & 255, (n >>> 8) & 255]);
}

function u32(n) {
  return new Uint8Array([
    n & 255,
    (n >>> 8) & 255,
    (n >>> 16) & 255,
    (n >>> 24) & 255
  ]);
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  parts.forEach(part => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

function zipStore(files) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  files.forEach(file => {
    const name = enc.encode(file.name);
    const data = typeof file.data === "string" ? enc.encode(file.data) : file.data;
    const crc = crc32(data);

    const local = concatBytes([
      u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(crc), u32(data.length), u32(data.length),
      u16(name.length), u16(0), name, data
    ]);
    localParts.push(local);

    const central = concatBytes([
      u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0),
      u32(crc), u32(data.length), u32(data.length),
      u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name
    ]);
    centralParts.push(central);
    offset += local.length;
  });

  const localData = concatBytes(localParts);
  const centralData = concatBytes(centralParts);
  const end = concatBytes([
    u32(0x06054b50), u16(0), u16(0),
    u16(files.length), u16(files.length),
    u32(centralData.length), u32(localData.length), u16(0)
  ]);

  return concatBytes([localData, centralData, end]);
}

function buildCenteredXLSX(rows) {
  const sheetRows = rows.map((row, r) => {
    const cells = row.map((value, c) => {
      const ref = `${excelColumnName(c)}${r + 1}`;
      if (typeof value === "number" && Number.isFinite(value)) {
        return `<c r="${ref}" s="1"><v>${value}</v></c>`;
      }
      return `<c r="${ref}" s="1" t="inlineStr"><is><t>${xmlEscape(value)}</t></is></c>`;
    }).join("");
    return `<row r="${r + 1}">${cells}</row>`;
  }).join("");

  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Scoreboard" sheetId="1" r:id="rId1"/></sheets></workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const bytes = zipStore([
    { name: "[Content_Types].xml", data: contentTypes },
    { name: "_rels/.rels", data: rootRels },
    { name: "xl/workbook.xml", data: workbook },
    { name: "xl/_rels/workbook.xml.rels", data: workbookRels },
    { name: "xl/worksheets/sheet1.xml", data: sheet },
    { name: "xl/styles.xml", data: styles }
  ]);

  return new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
}

function downloadBlobFile(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* =========================================================
   BACKUP / RESTORE
   ========================================================= */

function downloadTextFile(
  filename,
  text,
  type
) {

  const blob =
    new Blob(
      [text],
      {
        type
      }
    );


  const url =
    URL.createObjectURL(
      blob
    );


  const a =
    document.createElement(
      "a"
    );


  a.href =
    url;


  a.download =
    filename;


  document.body.appendChild(
    a
  );


  a.click();


  a.remove();


  setTimeout(
    () =>
      URL.revokeObjectURL(
        url
      ),
    1000
  );
}


function exportBackup() {

  const data = {

    version:
      2,

    exportedAt:
      new Date()
        .toISOString(),

    archers:
      S.archers,

    history:
      S.history,

    presets:
      S.presets,

    customMatrices:
      S.customMatrices,

    gps:
      S.gps,

    font:
      S.font,

    timer:
      S.timer,

    defaultArcher:
      localStorage.getItem(
        "as_default_archer"
      ),

    unfinished:
      getUnfinished(),

    elimination:
      typeof window.elGetBackup === 'function' ? window.elGetBackup() : LS('as_elimination_session', null),
    eliminationHistory: typeof window.elGetHistoryBackup === 'function' ? window.elGetHistoryBackup() : LS('as_elimination_history', [])
  };


  downloadTextFile(
    `scoreboard-backup-${Date.now()}.json`,
    JSON.stringify(
      data,
      null,
      2
    ),
    "application/json"
  );
}


function restoreBackup(
  input
) {

  const file =
    input.files?.[0];


  if (!file) {
    return;
  }


  const reader =
    new FileReader();


  reader.onload =
    () => {

      try {

        const data =
          JSON.parse(
            reader.result
          );


        if (
          !confirm(
            "Restore this backup?\n\n" +
            "Current local app data will be replaced."
          )
        ) {

          input.value =
            "";

          return;
        }


        // Older backups have no elimination field: preserve any active tournament.
        if (Object.prototype.hasOwnProperty.call(data, 'elimination') && typeof window.elValidateBackup === 'function') window.elValidateBackup(data.elimination);

        if (Object.prototype.hasOwnProperty.call(data, 'eliminationHistory') && typeof window.elValidateHistoryBackup === 'function') window.elValidateHistoryBackup(data.eliminationHistory);
        S.archers =
          Array.isArray(
            data.archers
          )
            ? data.archers
            : [];


        S.history =
          Array.isArray(
            data.history
          )
            ? data.history
            : [];


        S.presets =
          Array.isArray(
            data.presets
          )
            ? data.presets
            : [];


        S.customMatrices =
          data.customMatrices &&
          typeof data.customMatrices ===
            "object"
            ? data.customMatrices
            : {};


        S.gps =
          !!data.gps;


        S.font =
          data.font ||
          "normal";


        S.timer = {
          ...S.timer,
          ...(
            data.timer ||
            {}
          )
        };


        if (
          data.defaultArcher
        ) {

          localStorage.setItem(
            "as_default_archer",
            data.defaultArcher
          );

        } else {

          localStorage.removeItem(
            "as_default_archer"
          );
        }


        if (
          data.unfinished
        ) {

          put(
            "as_unfinished_session",
            data.unfinished
          );

        } else {

          clearUnfinished();
        }


        if (Object.prototype.hasOwnProperty.call(data, 'elimination') && typeof window.elRestoreBackup === 'function') window.elRestoreBackup(data.elimination);

        if (Object.prototype.hasOwnProperty.call(data, 'eliminationHistory') && typeof window.elRestoreHistoryBackup === 'function') window.elRestoreHistoryBackup(data.eliminationHistory);
        save();


        alert(
          "Backup restored successfully."
        );


        settings();

      } catch {

        alert(
          "Unable to restore backup. Invalid backup file."
        );
      }


      input.value =
        "";
    };


  reader.readAsText(
    file
  );
}


/* =========================================================
   FACTORY RESET
   ========================================================= */

function factoryReset() {

  const first =
    confirm(
      "FACTORY RESET\n\n" +
      "This will delete ALL local SCOREBOARD data " +
      "on this device.\n\nContinue?"
    );


  if (!first) {
    return;
  }


  const second =
    confirm(
      "FINAL CONFIRMATION\n\n" +
      "Practice History, Archer Lists, Presets, Settings " +
      "unfinished scores and Elimination Round records will be permanently deleted.\n\n" +
      "Factory Reset now?"
    );


  if (!second) {
    return;
  }


  [
    "as_archers",
    "as_history",
    "as_presets",
    "as_matrices",
    "as_gps",
    "as_font",
    "as_timer",
    "as_default_archer",
    "as_unfinished_session",
    "as_elimination_session",
    "as_elimination_history",
    "el_last_gps_location"
  ].forEach(
    key =>
      localStorage.removeItem(
        key
      )
  );


  location.reload();
}


/* =========================================================
   APPLICATION INFO
   ========================================================= */

let infoTab = "";
let infoLang = "ENG";
const feedbackRatings = [0,0,0,0,0,0,0];

function setInfoLang(lang) {
  infoLang = lang === "ENG" ? "ENG" : "BM";
  info();
}

function info(tab = null) {
  if (tab === "manual" || tab === "feedback") infoTab = infoTab === tab ? "" : tab;
  const bm = infoLang === "BM";
  const manualActive = infoTab === "manual";
  const feedbackActive = infoTab === "feedback";
  page(`
    ${head("APPLICATION INFO")}
    <section class="card app-info-card scoreboard-info-head">
      <div class="info-brand-row">
        <div class="info-brand"><h2>SCOREBOARD</h2></div>
        <div class="info-lang-toggle">
          <button class="${infoLang==='ENG'?'active':''}" onclick="setInfoLang('ENG')">ENG</button>
          <button class="${infoLang==='BM'?'active':''}" onclick="setInfoLang('BM')">BM</button>
        </div>
      </div>
      <div class="info-meta">
        <span><b>${bm?'Versi Aplikasi':'App Version'}:</b> ${SCOREBOARD_BUILD_INFO.version}</span>
        <span><b>${bm?'Kemas Kini Terakhir':'Last Updated'}:</b> ${SCOREBOARD_BUILD_INFO.date}</span>
      </div>
      <div class="info-tab-row">
        <button class="btn ${manualActive ? "blue" : "soft"}" onclick="info('manual')">${bm?'MANUAL PENGGUNA':'USER MANUAL'}</button>
        <button class="btn ${feedbackActive ? "blue" : "soft"}" onclick="info('feedback')">${bm?'HUBUNGI & MAKLUM BALAS':'CONTACT & FEEDBACK'}</button>
      </div>
    </section>
    ${manualActive ? userManualHTML() : ""}
    ${feedbackActive ? feedbackHTML() : ""}
    <section class="card info-legal-card">
      <button class="btn el-entry" style="width:100%;text-align:center" onclick="eliminationGuide()">${bm?'PANDUAN PUSINGAN PENYINGKIRAN':'ELIMINATION ROUND GUIDE'}</button>
      <p style="margin:8px 0 0;font-size:13px">${bm?'Kalkulator Bye • Senarai Perlawanan • Carta Penuh':'Bye Calculator • Match List • Full Bracket'}</p>
    </section>
    <section class="card info-legal-card">
      <div class="section">${bm?'PENAFIAN & KEBENARAN':'DISCLAIMER & PERMISSION'}</div>
      <p>${bm?'Aplikasi ini disediakan secara percuma. Penjualan, pengedaran semula atau pengubahsuaian tanpa kebenaran pemilik adalah dilarang.':'This application is provided free of charge. Unauthorized sale, redistribution, or modification is prohibited without permission from the owner.'}</p>
    </section>
    <section class="card info-legal-card info-prayer">
      <div class="section">${bm?'DOA':'PRAYER'}</div>
      <p>${bm?'Semoga Allah mengampuni pembangun, para pengguna, ibu bapa dan keluarga mereka serta seluruh umat Islam.':'May Allah forgive the developer, the users, their parents, families, and all Muslims.'}</p>
    </section>
    <div class="footer info-footer">© 2026 SCOREBOARD. All rights reserved.</div>
  `,"info");
}

function toggleManual(open){document.querySelectorAll('.user-manual-card details.manual-accordion').forEach(x=>x.open=open);}
function filterManual(q){const s=q.trim().toLowerCase();document.querySelectorAll('.user-manual-card details.manual-accordion').forEach(x=>{const match=x.textContent.toLowerCase().includes(s);x.hidden=!match;if(s&&match)x.open=true;});}
function userManualHTML() {
  const bm = infoLang === "BM";
  if (!bm) return `
    <section class="card user-manual-card">
      <div class="section">USER MANUAL</div>
      <p><b>SCOREBOARD</b> is a practical archery score-tracking application for recording practice, monitoring progress and reviewing performance over time.</p>
      <div class="manual-tools"><input type="search" placeholder="Search manual / Cari manual" oninput="filterManual(this.value)"><button type="button" onclick="toggleManual(true)">Expand All</button><button type="button" onclick="toggleManual(false)">Collapse All</button></div><div class="quick-guide"><b>Quick Guide:</b><br>Setup → Score → Submit End → Summary → Finish → Detailed Results → Share</div>
      <details class="manual-accordion"><summary>1. Installing the Application</summary><div class="manual-accordion-body"><h4>Installation</h4><ul><li><b>Android (Chrome):</b> Open the browser menu and select Add to Home screen / Install App (or Install and create shortcut).</li><li><b>iPhone (Safari):</b> Tap Share, then Add to Home Screen.</li></ul><h4>Automatic App Updates</h4><p>Scoreboard updates automatically when a new version is available and the device is connected to the internet. Reinstallation is not required.</p><p>If the new version is not shown, close and reopen the app or refresh the browser. Check App Version and Last Updated in Application Info.</p><p class="manual-tip"><b>Important:</b> Do not clear app or browser data to update. Back up your data regularly.</p></div></details>
      <details class="manual-accordion"><summary>2. Start Practice</summary><div class="manual-accordion-body"><h4>Practice Mode</h4><p>Select Personal or Team, then select the archer(s).</p><h4>Practice Format</h4><ul><li><b>Static:</b> Default format. Select Single Distance for one shooting distance or Multiple Distances for several distances.</li><li><b>3D / 2D:</b> Set Check Points (CP), Arrows/CP, Rounds and Min/Max distance instead of Ends and Target Face.</li></ul><h4>Multiple Distances</h4><ul><li><b>1 Distance per Round:</b> One configured distance and number of Ends for each Round.</li><li><b>Multiple Distances per Round:</b> Several distances and Ends within each Round. Choose Ascending or Descending for each Round.</li></ul><h4>Before Scoring</h4><p>Set the applicable distances, Ends, Target Face, Arrows/End, Time/End and Rounds. Choose a scoring matrix and enable Timer, Lane or Group if required.</p></div></details>
      <details class="manual-accordion"><summary>3. Scoring</summary><div class="manual-accordion-body"><h4>Record Scores</h4><ol><li>Tap score values in Arrow order.</li><li>Tap <b>Submit End</b> once all arrows have been entered.</li></ol><h4>Late-Joining Archers</h4><p>A late-joining archer starts from their own End 1 and can complete the remaining Ends independently.</p><h4>Distance Navigation</h4><ul><li>For 1 Distance per Round, use Round navigation to change distance.</li><li>For Multiple Distances per Round, use Distance and Round navigation to follow the configured sequence.</li></ul></div></details>
      <details class="manual-accordion"><summary>4. Practice History</summary><div class="manual-accordion-body"><p>Practice History stores completed sessions for later review.</p><h4>Review and Manage Records</h4><ul><li>Filter records by archer, period and distance.</li><li>Open a session to view Detailed Results.</li><li>Use ADD NOTE to record a note on any practice history card, including a grouped KMTK session (one note for the entire group) or a saved Elimination Round. Tap the same ADD NOTE button again to edit a saved note. To remove a note, clear the text and save. Delete selected records only when required.</li></ul></div></details>
      <details class="manual-accordion"><summary>5. Archer Profile</summary><div class="manual-accordion-body"><p>Archer Profile provides longer-term performance information.</p><h4>Performance Analysis</h4><ul><li><b>Score Trend:</b> Review progress over time.</li><li><b>Personal Best Scores:</b> Review best scores by distance.</li><li><b>Accuracy &amp; Point Breakdown:</b> Review the distribution of points for the selected scoring matrix.</li></ul><p>Point Breakdown follows the selected matrix and reports its two highest scoring values, for example X &amp; 10 for 10-1, X, or 5 &amp; 4 for 5-1.</p></div></details>
      <details class="manual-accordion"><summary>6. Settings & Archery Timer</summary><div class="manual-accordion-body"><h4>Application Settings</h4><p>Settings provides application preferences, data backup/export and Archery Timer controls.</p><h4>Archery Timer</h4><ul><li>Preparation</li><li>Shooting</li><li>Warning</li><li>Stop</li></ul><p>The timer uses whistle signals for preparation, shooting and stop. Two warning beeps play once when the configured Warning time is reached; volume follows the timer volume setting. Saved timer settings remain available for later sessions.</p></div></details>
      <details class="manual-accordion"><summary>7. Detailed Results</summary><div class="manual-accordion-body"><h4>Session Information</h4><p>Review session details and score tables by Round or Distance.</p><h4>Performance Summary</h4><ul><li>Total score and the two highest scoring values for the active matrix.</li><li>Avg/Arrow and Score %.</li><li>Session-specific Accuracy &amp; Point Breakdown.</li></ul><h4>Share or Print</h4><p>Share results through WhatsApp or print/save as PDF. An edited result title is used for sharing and the Practice History note.</p></div></details>
      <details class="manual-accordion"><summary>8. Pause, Resume & Saved Sessions</summary><div class="manual-accordion-body"><h4>Unfinished Sessions</h4><ol><li>Use Pause Session during scoring to keep an unfinished session.</li><li>On Home, select Resume Session to continue.</li></ol><h4>Already Saved Sessions</h4><p>Choose Saved &amp; Exit to Home or Continue Scoring without discarding the result.</p></div></details>
      <details class="manual-accordion"><summary>9. Multiple Distances & Round Sequence</summary><div class="manual-accordion-body"><h4>1 Distance per Round</h4><p>Assign one distance and its Ends to each Round, for example Round 1: 30m and Round 2: 40m.</p><h4>Multiple Distances per Round</h4><p>Configure several distances and Ends within every Round. Choose Ascending or Descending for each Round.</p><h4>Review and Navigate</h4><ol><li>Use the available up/down controls to adjust distances or Rounds.</li><li>Check Format Preview before scoring.</li><li>Use Manage Rounds to select a Round during scoring.</li></ol></div></details>
      <details class="manual-accordion"><summary>10. Corrections & Review</summary><div class="manual-accordion-body"><h4>Correct Scores</h4><p>Use the available Undo and score-editing controls to correct entries.</p><h4>Review Results</h4><ol><li>Review Summary before finishing.</li><li>Open completed sessions from Practice History to inspect Detailed Results and share them.</li></ol></div></details>
      <details class="manual-accordion"><summary>11. Language, Location & Backups</summary><div class="manual-accordion-body"><h4>Language</h4><p>Select ENG or BM on Home to change language.</p><h4>Archer List</h4><p>In Team mode, register names first as a reusable master Archer List. Select the archers for the current session. Delete names through Manage (Archer List) when needed.</p><h4>Location</h4><p>Automatic location detection requires browser permission and can be deselected when offered.</p><h4>Data Backup</h4><p class="manual-tip">Back up or export records in Settings before changing devices or clearing browser data.</p></div></details>
      <details class="manual-accordion"><summary>12. Quick Presets</summary><div class="manual-accordion-body"><p>Quick Presets let you reuse frequently used practice settings.</p><h4>Use a Preset</h4><p>Tap a saved preset to load its configuration.</p><h4>Create a Preset</h4><ol><li>Configure the practice format and settings.</li><li>Enable Save as Quick Preset.</li><li>Enter a preset name and save.</li></ol><h4>Manage Presets</h4><p>Use the edit icon to modify a preset or the dustbin icon to delete it.</p><p class="manual-tip"><b>Tip:</b> Review the loaded settings before starting.</p></div></details>
      <details class="manual-accordion"><summary>KMTK 2027 — Multi-Category Scoring</summary><div class="manual-accordion-body"><ol><li>In Personal mode, select Adult Individual or the U17, U15 or U12 individual preset directly (no gender selection). In Team mode, select one of the four KMTK presets and tick one or more categories (Men/Women/Mixed or Boys/Girls/Mixed for each of U17, U15 and U12).</li><li>In Team mode, set the number of archers or teams for each category. Choose registered names from the list or type names manually.</li><li>Start scoring. In a multi-category Team session, use the category and archer tabs to switch. Tap Archer in the footer to add new archers directly to the selected individual category. Mixed combines men and women in one practice ranking; each category retains its own distance, scores and progress. A running timer must be stopped before switching.</li><li>Open Live Summary to view separate category rankings. Finish when every category is complete.</li><li>Practice History groups the categories together. Open a category for Detailed Results or choose Share/Print Selected Categories for a combined report.</li></ol><p>Save &amp; Exit keeps the whole unfinished session so it can be resumed. KMTK category formats and trio rosters are fixed after scoring starts. In individual categories, Archer also allows late entries from Round 1, End 1. Manage Archers supports Retire, Reinstate and Delete (only before scoring). Retired entries keep their scores, are skipped and are shown as RET without a rank. In trio events these actions apply to the whole team.</p></div></details>
      <details class="manual-accordion"><summary>13. Manage Scoring Matrix</summary><div class="manual-accordion-body"><h4>Select a Matrix</h4><p>Open Manage Scoring Matrix to review and select the scoring values used for a session.</p><h4>Manage Matrices</h4><p>Use the available management controls to configure scoring options. Use the dustbin icon to delete a custom matrix.</p><p class="manual-tip"><b>Important:</b> Check the selected matrix before starting. It determines the score buttons, totals and point breakdown.</p></div></details>
      <details class="manual-accordion"><summary>14. Scoring Page Controls & Current Ranking</summary><div class="manual-accordion-body"><h4>Scoring Page Controls</h4><p>The available controls depend on the active format and session.</p><ul><li>Round, End and Arrows/End.</li><li>Check Points (CP).</li><li>Lane, Group and Timer.</li></ul><p>Use the relevant control to review or adjust an available setting.</p><h4>Current Ranking</h4><p>Select Summary to view scores and ranking during the session. Rankings reflect scores recorded so far and may change as scoring continues.</p></div></details>
      <details class="manual-accordion"><summary>15. Contact & Feedback</summary><div class="manual-accordion-body"><h4>Send Feedback</h4><ol><li>Open Application Info → Contact &amp; Feedback.</li><li>Rate the app, including usability, speed, scoring accuracy, timer and sharing.</li><li>Add comments or report an issue in the available fields.</li><li>Use the provided submission or sharing option.</li></ol></div></details>
      <details class="manual-accordion"><summary>16. Elimination Round Guide</summary><div class="manual-accordion-body"><h4>A. Set Up Categories</h4><ol><li>Open Application Info → Elimination Round Guide.</li><li>Use + or − to set Number of Categories (1–12). New tournaments start with one category.</li><li>Enter each category name and set its participant/team count (4–40; default: 16).</li><li>Switch categories using the shortcuts at the bottom. Each category keeps its own count, names and winners.</li></ol><h4>B. Bye Calculator &amp; Match List</h4><p>Review Byes, Preliminary matches, Total Matches and the main bracket. Match List displays seeded pairings.</p><h4>C. Full Bracket &amp; Match Results</h4><ol><li>Open Full Bracket and scroll sideways to view the chart.</li><li>Use Enter Names to enter participant names if required.</li><li>Select match winners, then tap UPDATE to confirm each round. The button changes to COMPLETED. If a result is edited, tap UPDATE again.</li><li>Use GRAPH to return to the bracket. Final Results displays 1st to 4th positions.</li></ol><h4>D. Auto Save &amp; Resume</h4><p>Changes, including winner selections not yet applied, are auto-saved on this device. Reopen Elimination Round Guide to resume automatically.</p><h4>E. Save to History</h4><p>In Full Bracket, tap SAVE TO HISTORY and enter a tournament title. All categories are saved together. Repeated saves update the same record.</p><p>Open ELIMINATION ROUND HISTORY from Practice History or the guide to view or print a saved bracket, edit its title or delete the record. Saved records are separate from current scoring and practice statistics.</p><h4>F. Save as PDF</h4><ol><li>Choose A4 or A3 Landscape.</li><li>Choose whether to include names or add a custom PDF title.</li><li>Select PDF Category to export one category at a time.</li><li>Tap SAVE AS PDF.</li></ol><p class="manual-tip"><b>Tip:</b> For a blank bracket, leave winner fields unselected.</p><h4>G. New Elimination Round &amp; Backup</h4><p>NEW ELIMINATION ROUND replaces the current tournament after confirmation. Previously saved history remains available.</p><p>Backup Data includes the current tournament and saved history. Restore Data can recover them. Factory Reset deletes both along with other app data.</p></div></details>
    </section>`;
  return `
    <section class="card user-manual-card">
      <div class="section">MANUAL PENGGUNA</div>
      <p><b>SCOREBOARD</b> ialah aplikasi penjejakan skor memanah untuk merekod latihan, memantau kemajuan dan menyemak prestasi dari semasa ke semasa.</p>
      <div class="manual-tools"><input type="search" placeholder="Search manual / Cari manual" oninput="filterManual(this.value)"><button type="button" onclick="toggleManual(true)">Expand All</button><button type="button" onclick="toggleManual(false)">Collapse All</button></div><div class="quick-guide"><b>Panduan Ringkas:</b><br>Setup → Score → Submit End → Summary → Finish → Detailed Results → Share</div>
      <details class="manual-accordion"><summary>1. Memasang Aplikasi</summary><div class="manual-accordion-body"><h4>Pemasangan</h4><ul><li><b>Android (Chrome):</b> Buka menu pelayar dan pilih Add to Home screen / Install App (atau Install and create shortcut).</li><li><b>iPhone (Safari):</b> Tekan Share, kemudian Add to Home Screen.</li></ul><h4>Kemas Kini Automatik</h4><p>Scoreboard dikemas kini secara automatik apabila versi baharu tersedia dan peranti mempunyai sambungan internet. Pemasangan semula tidak diperlukan.</p><p>Jika versi baharu belum dipaparkan, tutup dan buka semula aplikasi atau muat semula halaman pelayar. Semak versi dan tarikh kemas kini dalam Info Aplikasi.</p><p class="manual-tip"><b>Penting:</b> Jangan padam data aplikasi atau pelayar untuk mendapatkan kemas kini. Sandarkan data secara berkala.</p></div></details>
      <details class="manual-accordion"><summary>2. Memulakan Latihan</summary><div class="manual-accordion-body"><h4>Mod Latihan</h4><p>Pilih Peribadi atau Pasukan, kemudian pilih pemanah.</p><h4>Format Latihan</h4><ul><li><b>Static:</b> Tetapan asal. Pilih Single Distance untuk satu jarak atau Multiple Distances untuk beberapa jarak.</li><li><b>3D / 2D:</b> Tetapkan Check Points (CP), Arrows/CP, Pusingan serta jarak Min/Max menggantikan End dan Target Face.</li></ul><h4>Multiple Distances</h4><ul><li><b>1 Distance per Round:</b> Satu jarak dan bilangan End bagi setiap pusingan.</li><li><b>Multiple Distances per Round:</b> Beberapa jarak dan End dalam setiap pusingan. Pilih Ascending atau Descending bagi setiap pusingan.</li></ul><h4>Sebelum Pemarkahan</h4><p>Tetapkan jarak, End, Target Face, Arrows/End, Time/End dan Pusingan yang berkaitan. Pilih matriks pemarkahan serta aktifkan Timer, Lane atau Group jika perlu.</p></div></details>
      <details class="manual-accordion"><summary>3. Pemarkahan</summary><div class="manual-accordion-body"><h4>Merekod Markah</h4><ol><li>Tekan nilai markah mengikut turutan anak panah.</li><li>Tekan Submit End selepas semua markah anak panah diisi.</li></ol><h4>Pemanah yang Menyertai Lewat</h4><p>Pemanah bermula dari End 1 sendiri dan boleh menghabiskan baki End secara berasingan.</p><h4>Navigasi Jarak</h4><ul><li>Bagi 1 Distance per Round, gunakan navigasi Round untuk menukar jarak.</li><li>Bagi Multiple Distances per Round, gunakan navigasi Distance dan Round mengikut susunan yang ditetapkan.</li></ul></div></details>
      <details class="manual-accordion"><summary>4. Sejarah Latihan</summary><div class="manual-accordion-body"><p>Sejarah Latihan menyimpan sesi yang telah selesai untuk semakan kemudian.</p><h4>Semak dan Urus Rekod</h4><ul><li>Tapis rekod mengikut pemanah, tempoh dan jarak.</li><li>Buka sesi untuk melihat Keputusan Terperinci.</li><li>Gunakan TAMBAH NOTA pada semua kad sejarah, termasuk sesi KMTK berkumpulan (satu nota bagi seluruh kumpulan) atau Pusingan Penyingkiran yang disimpan. Tekan butang TAMBAH NOTA yang sama untuk menyunting nota. Untuk membuang nota, kosongkan teks dan simpan. Padam rekod yang dipilih hanya apabila diperlukan.</li></ul></div></details>
      <details class="manual-accordion"><summary>5. Profil Pemanah</summary><div class="manual-accordion-body"><p>Profil Pemanah memaparkan maklumat prestasi jangka panjang.</p><h4>Analisis Prestasi</h4><ul><li><b>Score Trend:</b> Semak perkembangan prestasi.</li><li><b>Personal Best Scores:</b> Semak markah terbaik mengikut jarak.</li><li><b>Accuracy &amp; Point Breakdown:</b> Semak taburan markah bagi matriks yang dipilih.</li></ul><p>Point Breakdown mengikut matriks yang digunakan dan memaparkan dua nilai markah tertinggi, contohnya X &amp; 10 bagi 10-1, X atau 5 &amp; 4 bagi 5-1.</p></div></details>
      <details class="manual-accordion"><summary>6. Tetapan & Pemasa Memanah</summary><div class="manual-accordion-body"><h4>Tetapan Aplikasi</h4><p>Tetapan menyediakan pilihan aplikasi, sandaran/eksport data dan kawalan Archery Timer.</p><h4>Fasa Pemasa Memanah</h4><ul><li>Preparation – Persediaan</li><li>Shooting – Panahan</li><li>Warning – Amaran</li><li>Stop – Berhenti</li></ul><p>Wisel digunakan bagi persediaan, panahan dan tamat. Dua bunyi beep amaran dimainkan sekali apabila masa Warning yang ditetapkan dicapai; kelantangan mengikut tetapan pemasa. Tetapan pemasa yang disimpan boleh digunakan semula pada sesi berikutnya.</p></div></details>
      <details class="manual-accordion"><summary>7. Keputusan Terperinci</summary><div class="manual-accordion-body"><h4>Maklumat Sesi</h4><p>Semak maklumat latihan serta jadual markah mengikut Pusingan atau Jarak.</p><h4>Ringkasan Prestasi</h4><ul><li>Jumlah markah dan dua nilai markah tertinggi bagi matriks aktif.</li><li>Purata setiap anak panah (Avg/Arrow) dan peratus markah (Score %).</li><li>Accuracy &amp; Point Breakdown khusus untuk sesi tersebut.</li></ul><h4>Kongsi atau Cetak</h4><p>Kongsi keputusan melalui WhatsApp atau cetak/simpan sebagai PDF. Tajuk keputusan yang disunting digunakan untuk perkongsian dan nota dalam Sejarah Latihan.</p></div></details>
      <details class="manual-accordion"><summary>8. Jeda, Sambung & Sesi Disimpan</summary><div class="manual-accordion-body"><h4>Sesi Belum Selesai</h4><ol><li>Gunakan Jeda Sesi semasa pemarkahan untuk menyimpan sesi yang belum selesai.</li><li>Pada skrin utama, pilih Sambung Sesi untuk meneruskan.</li></ol><h4>Sesi yang Sudah Disimpan</h4><p>Pilih Simpan &amp; Keluar ke skrin utama atau Teruskan Scoring tanpa membuang keputusan.</p></div></details>
      <details class="manual-accordion"><summary>9. Multiple Distances & Round Sequence</summary><div class="manual-accordion-body"><h4>1 Distance per Round</h4><p>Tetapkan satu jarak dan bilangan End bagi setiap pusingan, contohnya Pusingan 1: 30m dan Pusingan 2: 40m.</p><h4>Multiple Distances per Round</h4><p>Tetapkan beberapa jarak dan End dalam setiap pusingan. Pilih turutan Ascending atau Descending bagi setiap pusingan.</p><h4>Semakan dan Navigasi</h4><ol><li>Gunakan kawalan atas/bawah yang tersedia untuk melaras jarak atau bilangan pusingan.</li><li>Semak Format Preview sebelum bermula.</li><li>Gunakan Manage Rounds untuk memilih pusingan semasa pemarkahan.</li></ol></div></details>
      <details class="manual-accordion"><summary>10. Pembetulan & Semakan Markah</summary><div class="manual-accordion-body"><h4>Betulkan Markah</h4><p>Gunakan fungsi Undo dan sunting markah yang tersedia untuk membuat pembetulan.</p><h4>Semak Keputusan</h4><ol><li>Semak Summary sebelum tamat sesi.</li><li>Buka sesi lengkap dalam Sejarah Latihan untuk melihat dan berkongsi Keputusan Terperinci.</li></ol></div></details>
      <details class="manual-accordion"><summary>11. Bahasa, Lokasi & Sandaran</summary><div class="manual-accordion-body"><h4>Bahasa</h4><p>Pilih ENG atau BM pada skrin utama untuk menukar bahasa.</p><h4>Senarai Pemanah</h4><p>Dalam mod Pasukan, daftar nama pemanah sebagai senarai utama yang boleh digunakan semula. Pilih pemanah untuk sesi semasa. Padam nama melalui Manage (Archer List) apabila perlu.</p><h4>Lokasi</h4><p>Pengesanan lokasi automatik memerlukan kebenaran pelayar dan boleh dinyahpilih apabila tersedia.</p><h4>Sandaran Data</h4><p class="manual-tip">Buat sandaran atau eksport rekod dalam Tetapan sebelum bertukar peranti atau memadam data pelayar.</p></div></details>
      <details class="manual-accordion"><summary>12. Quick Presets</summary><div class="manual-accordion-body"><p>Quick Presets membolehkan tetapan latihan yang kerap digunakan dipilih semula.</p><h4>Gunakan Preset</h4><p>Tekan preset yang disimpan untuk memuatkan tetapan.</p><h4>Cipta Preset</h4><ol><li>Lengkapkan format dan tetapan latihan.</li><li>Aktifkan Save as Quick Preset.</li><li>Masukkan nama preset dan simpan.</li></ol><h4>Urus Preset</h4><p>Gunakan ikon sunting untuk mengubah preset atau ikon tong sampah untuk memadamnya.</p><p class="manual-tip"><b>Tip:</b> Semak tetapan sebelum memulakan sesi.</p></div></details>
      <details class="manual-accordion"><summary>KMTK 2027 — Pemarkahan Pelbagai Kategori</summary><div class="manual-accordion-body"><ol><li>Dalam mod Peribadi, pilih Individu Dewasa atau Individu Remaja B17, B15 atau Cilik B12 secara terus (tanpa pilihan jantina). Dalam mod Pasukan, pilih salah satu daripada empat preset KMTK dan tandakan satu atau lebih kategori (Lelaki/Wanita/Campuran atau Lelaki/Perempuan/Campuran bagi setiap B17, B15 dan B12).</li><li>Dalam mod Pasukan, tetapkan bilangan pemanah atau pasukan bagi setiap kategori. Pilih nama berdaftar daripada senarai atau taip nama secara manual.</li><li>Mulakan pemarkahan. Dalam sesi Pasukan pelbagai kategori, gunakan tab kategori dan pemanah untuk bertukar. Tekan Pemanah di footer untuk terus menambah pemanah baharu ke kategori individu yang dipilih. Campuran menghimpunkan lelaki dan wanita dalam satu ranking latihan; jarak, markah dan kemajuan setiap kategori kekal berasingan. Hentikan pemasa yang berjalan sebelum bertukar.</li><li>Buka Live Summary untuk melihat kedudukan setiap kategori. Tamatkan sesi apabila semua kategori selesai.</li><li>Sejarah Latihan mengumpulkan kategori bersama. Buka kategori untuk Keputusan Terperinci atau pilih Kongsi/Cetak Kategori Dipilih untuk laporan gabungan.</li></ol><p>Simpan &amp; Keluar menyimpan keseluruhan sesi yang belum selesai untuk disambung. Format dan senarai trio KMTK dikekalkan selepas sesi bermula. Bagi kategori individu, butang Pemanah juga membolehkan penambahan pemanah bermula pada Round 1, End 1. Urus Pemanah menyediakan Tarik Diri, Aktifkan Semula dan Padam (hanya sebelum markah dimasukkan). Entri RET mengekalkan markah tetapi dilangkau dan tidak diberikan kedudukan. Bagi trio, tindakan ini terpakai kepada seluruh pasukan.</p></div></details>
      <details class="manual-accordion"><summary>13. Manage Scoring Matrix</summary><div class="manual-accordion-body"><h4>Pilih Matriks</h4><p>Buka Manage Scoring Matrix untuk menyemak dan memilih nilai markah bagi sesi.</p><h4>Urus Matriks</h4><p>Gunakan kawalan pengurusan matriks untuk menetapkan pilihan pemarkahan. Gunakan ikon tong sampah untuk memadam matriks tersuai.</p><p class="manual-tip"><b>Penting:</b> Semak matriks sebelum bermula kerana ia menentukan butang markah, jumlah skor dan pecahan mata.</p></div></details>
      <details class="manual-accordion"><summary>14. Kawalan Scoring Page & Kedudukan Semasa</summary><div class="manual-accordion-body"><h4>Kawalan Scoring Page</h4><p>Kawalan yang tersedia bergantung pada format serta sesi aktif.</p><ul><li>Round, End dan Arrows/End.</li><li>Check Points (CP).</li><li>Lane, Group dan Timer.</li></ul><p>Gunakan kawalan berkaitan untuk menyemak atau mengubah tetapan yang dibenarkan.</p><h4>Kedudukan Semasa</h4><p>Pilih Summary untuk melihat markah dan kedudukan semasa. Kedudukan berdasarkan markah yang sudah direkod dan boleh berubah sepanjang sesi.</p></div></details>
      <details class="manual-accordion"><summary>15. Contact & Feedback</summary><div class="manual-accordion-body"><h4>Hantar Maklum Balas</h4><ol><li>Buka Info Aplikasi → Contact &amp; Feedback.</li><li>Berikan penilaian terhadap kemudahan penggunaan, kelajuan, ketepatan markah, pemasa dan perkongsian.</li><li>Tambah komen atau laporkan masalah dalam ruangan yang tersedia.</li><li>Gunakan pilihan penghantaran atau perkongsian yang disediakan.</li></ol></div></details>
      <details class="manual-accordion"><summary>16. Panduan Elimination Round</summary><div class="manual-accordion-body"><h4>A. Tetapkan Kategori</h4><ol><li>Buka Info Aplikasi → Elimination Round Guide.</li><li>Gunakan + atau − untuk menetapkan Bilangan Kategori (1–12). Pertandingan baharu bermula dengan satu kategori.</li><li>Masukkan nama kategori dan bilangan peserta/pasukan (4–40; asal: 16).</li><li>Gunakan pintasan kategori di bahagian bawah untuk bertukar kategori. Setiap kategori mempunyai bilangan peserta, nama dan pemenang tersendiri.</li></ol><h4>B. Bye Calculator &amp; Match List</h4><p>Semak Bye, perlawanan Preliminary, jumlah perlawanan dan carta utama. Match List menunjukkan pasangan mengikut seed.</p><h4>C. Full Bracket &amp; Keputusan Perlawanan</h4><ol><li>Buka Carta Penuh dan skrol ke kiri atau kanan untuk melihat carta.</li><li>Gunakan Enter Names untuk memasukkan nama peserta jika perlu.</li><li>Pilih pemenang, kemudian tekan UPDATE untuk mengesahkan setiap pusingan. Butang bertukar menjadi COMPLETED. Jika keputusan diubah, tekan UPDATE sekali lagi.</li><li>Gunakan GRAPH untuk kembali ke carta. Final Results memaparkan tempat pertama hingga keempat.</li></ol><h4>D. Simpan Automatik &amp; Sambung</h4><p>Perubahan, termasuk pilihan pemenang yang belum disahkan, disimpan secara automatik pada peranti ini. Buka semula panduan untuk menyambung pertandingan secara automatik.</p><h4>E. Simpan ke Sejarah</h4><p>Dalam Carta Penuh, tekan SIMPAN KE SEJARAH dan masukkan tajuk pertandingan. Semua kategori disimpan bersama. Simpan semula untuk mengemas kini rekod yang sama.</p><p>Buka SEJARAH PUSINGAN PENYINGKIRAN melalui Sejarah Latihan atau panduan untuk melihat atau mencetak carta, menyunting tajuk atau memadam rekod. Rekod ini berasingan daripada statistik latihan dan pemarkahan semasa.</p><h4>F. Simpan sebagai PDF</h4><ol><li>Pilih A4 atau A3 Landscape.</li><li>Tentukan sama ada nama disertakan atau tajuk PDF ditambah.</li><li>Pilih Kategori PDF untuk mencetak satu kategori pada satu masa.</li><li>Tekan SAVE AS PDF.</li></ol><p class="manual-tip"><b>Tip:</b> Untuk carta kosong, jangan pilih pemenang.</p><h4>G. Pertandingan Baharu &amp; Sandaran</h4><p>PUSINGAN PENYINGKIRAN BAHARU menggantikan pertandingan semasa selepas pengesahan. Rekod yang telah disimpan ke sejarah masih boleh dirujuk.</p><p>Backup Data menyertakan pertandingan semasa dan rekod sejarah. Restore Data boleh memulihkannya. Factory Reset memadam kedua-duanya bersama data aplikasi yang lain.</p></div></details>
    </section>`;
}

function feedbackHTML() {
  const bm = infoLang === "BM";
  const labels = bm ? [
    "Kekemasan Antaramuka (Interface)", "Kelajuan & Prestasi Sistem", "Kemudahan Penggunaan",
    "Ketepatan Pengiraan Markah", "Fungsi Pemasa (Timer)", "Perkongsian WhatsApp", "Kepuasan Keseluruhan Aplikasi"
  ] : [
    "Interface Appearance", "System Speed & Performance", "Ease of Use", "Scoring Accuracy",
    "Timer Function", "WhatsApp Sharing", "Overall Application Satisfaction"
  ];
  return `
    <section class="card feedback-card">
      <div class="feedback-heading-row">
        <div class="section feedback-title">${bm?'CONTACT & FEEDBACK':'CONTACT & FEEDBACK'}</div>
        <p class="help feedback-intro">${bm?'Sila berikan pendapat anda tentang aplikasi ini':'Please share your feedback about this application'}</p>
        <button class="btn soft feedback-reset" onclick="resetFeedback()">RESET</button>
      </div>
      <div class="feedback-list">
        ${labels.map((label,i)=>`<div class="feedback-item"><b>${i+1}. ${label}</b><div class="feedback-stars" data-rating-row="${i}">${[1,2,3,4,5].map(n=>`<button type="button" class="${n<=feedbackRatings[i]?'active':''}" onclick="setFeedbackCategory(${i},${n})">${n<=feedbackRatings[i]?'★':'☆'}</button>`).join('')}</div></div>`).join('')}
      </div>
      <label class="field-label" for="feedbackComment">${bm?'Tulis cadangan atau pendapat tambahan di sini (jika ada)':'Write any additional suggestions or comments here (if any)'}</label>
      <textarea id="feedbackComment" rows="5"></textarea>
      <p class="feedback-thanks">${bm?'Terima kasih atas sokongan anda!':'Thank you for your support!'}</p>
      <button class="btn green full" onclick="sendFeedback()">SEND VIA WHATSAPP</button>
    </section>`;
}

function setFeedbackCategory(index, rating) {
  feedbackRatings[index] = Math.max(1, Math.min(5, Number(rating)||1));
  const row = document.querySelector(`[data-rating-row="${index}"]`);
  if (!row) return;
  [...row.querySelectorAll("button")].forEach((button, i) => {
    const active = i < feedbackRatings[index];
    button.classList.toggle("active", active);
    button.textContent = active ? "★" : "☆";
  });
}

function resetFeedback() {
  feedbackRatings.fill(0);
  document.querySelectorAll(".feedback-stars").forEach(row => row.querySelectorAll("button").forEach(button => { button.classList.remove("active"); button.textContent = "☆"; }));
  const comment = document.getElementById("feedbackComment");
  if (comment) comment.value = "";
}

function sendFeedback() {
  const comment = document.getElementById("feedbackComment")?.value.trim() || "";
  const labels = infoLang === "BM"
    ? ["Kekemasan Antaramuka", "Kelajuan & Prestasi Sistem", "Kemudahan Penggunaan", "Ketepatan Pengiraan Markah", "Fungsi Pemasa", "Perkongsian WhatsApp", "Kepuasan Keseluruhan Aplikasi"]
    : ["Interface Neatness", "System Speed & Performance", "Ease of Use", "Score Calculation Accuracy", "Timer Function", "WhatsApp Sharing", "Overall Application Satisfaction"];
  if (!feedbackRatings.some(Boolean) && !comment) { alert("Please select a rating or write a comment."); return; }
  const line = "--------------------------------------------------";
  const rows = labels.flatMap((label, i) => { const rating=feedbackRatings[i]; const stars=rating?"⭐".repeat(rating)+` (${rating}/5)`:"-"; return [`${i+1}. ${label}:`, `   ${stars}`, ""]; });
  const message = ["*SCOREBOARD FEEDBACK*", line, ...rows, "*Cadangan / Komen:*", comment || "-"].join("\n");
  window.open("https://wa.me/60192841910?text=" + encodeURIComponent(message), "_blank");
}


/* =========================================================
   INSTALL / PWA
   ========================================================= */

let deferredInstallPrompt =
  null;


window.addEventListener(
  "beforeinstallprompt",
  event => {

    event.preventDefault();


    deferredInstallPrompt =
      event;
  }
);


async function installApp() {

  if (
    !deferredInstallPrompt
  ) {

    alert(
      "Use your browser menu and select " +
      '"Install app" or "Add to Home screen".'
    );

    return;
  }


  deferredInstallPrompt
    .prompt();


  try {

    await deferredInstallPrompt
      .userChoice;

  } catch {
    /* ignored */
  }


  deferredInstallPrompt =
    null;
}


/* =========================================================
   KEYBOARD / SAFETY
   ========================================================= */

document.addEventListener(
  "keydown",
  event => {

    if (
      event.key ===
      "Escape"
    ) {

      [
        "exitDialog",
        "manageEndsDialog",
        "manageRoundsDialog",
        "addArcherDialog",
        "historyNoteDialog",
        "resultTitleDialog",
        "csvDialog"
      ].forEach(
        id =>
          closeModal(id)
      );
    }
  }
);


/* =========================================================
   APP START
   ========================================================= */

function initialiseApp() {

  if (localStorage.getItem("as_gps") === null) {
    S.gps = true;
    put("as_gps", true);
  }

  document.documentElement
    .classList.remove(
      "font-small",
      "font-normal",
      "font-large"
    );


  document.documentElement
    .classList.add(
      `font-${S.font}`
    );


  /*
   * Upgrade older timer data.
   */

  S.timer = {
    prep: 10,
    shoot: 120,
    warn: 10,
    whistle: true,
    vibration: true,
    volume: 100,
    ...S.timer
  };


  /*
   * Upgrade older presets.
   */

  S.presets =
    S.presets.map(
      p => ({
        ...DEFAULT_SETUP,
        ...p
      })
    );


  save();


  home();
}


/* =========================================================
   SERVICE WORKER
   ========================================================= */

if (
  "serviceWorker" in
  navigator
) {

  window.addEventListener(
    "load",
    () => {

      navigator.serviceWorker
        .register(
          "service-worker.js"
        )
        .catch(
          error => {

            console.warn(
              "Service Worker registration failed:",
              error
            );
          }
        );
    }
  );
}


/* =========================================================
   START SCOREBOARD
   ========================================================= */

initialiseApp();
/* R157: preserve the native per-distance End resize handler before legacy overrides. */
window.r157NativeApplyEnds = applyEnds;
