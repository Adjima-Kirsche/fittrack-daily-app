/**
 * FitTrack Daily - Weight / Meal / Workout / Health-lab Tracker
 */

const STORAGE_KEY = 'fittrack_daily_records_v1';

const EMPTY_RECORD = {
  morning: null,
  walk: null,
  postMeal: null,
  cardioDone: false,
  weightDone: false,
  cardio: '',
  weightTraining: '',
  water: 0,
  breakfast: '',
  lunch: '',
  dinner: '',
  snack: '',
  note: '',
  // ค่าสุขภาพ / ผลเลือด
  glucoseFasting: null, // mg/dL
  glucosePost: null,    // mg/dL (2 ชม. หลังอาหาร)
  insulinDose: null,    // ยูนิตที่ฉีด
  insulinFasting: null, // µIU/mL (ผลเลือดขณะอดอาหาร)
  tsh: null,            // µIU/mL (= mIU/L)
  ft4: null,            // ng/dL
  t3Total: null,        // ng/dL (Total T3)
  ft3: null             // pg/mL (Free T3)
};

const INITIAL_RECORDS = {
  '2026-11-29': { morning: 76.50, water: 5, note: 'ก่อนออกกำลังกาย' },
  '2026-11-30': { morning: 75.30, water: 6 },
  '2026-12-01': { morning: 73.30, water: 6 },
  '2026-12-02': { morning: 75.30, water: 2 }
};

/**
 * ช่องค่าสุขภาพ — classify คืนค่า [ระดับ, ข้อความ]
 * ช่วงอ้างอิงเป็นค่าทั่วไปสำหรับผู้ใหญ่ แต่ละแล็บอาจต่างกันเล็กน้อย
 */
const LAB_FIELDS = [
  {
    id: 'lab-fbs', key: 'glucoseFasting', name: 'น้ำตาลก่อนอาหาร (FBS)', unit: 'mg/dL', decimals: 0,
    classify: v => v < 70 ? ['low', 'ต่ำ'] : v < 100 ? ['ok', 'ปกติ'] : v < 126 ? ['warn', 'สูงกว่าปกติ'] : ['high', 'สูง']
  },
  {
    id: 'lab-pp', key: 'glucosePost', name: 'น้ำตาลหลังอาหาร 2 ชม.', unit: 'mg/dL', decimals: 0,
    classify: v => v < 70 ? ['low', 'ต่ำ'] : v < 140 ? ['ok', 'ปกติ'] : v < 200 ? ['warn', 'สูงกว่าปกติ'] : ['high', 'สูง']
  },
  {
    id: 'lab-insulin-dose', key: 'insulinDose', name: 'อินซูลินที่ฉีด', unit: 'ยูนิต', decimals: 1,
    classify: null
  },
  {
    id: 'lab-insulin', key: 'insulinFasting', name: 'อินซูลินในเลือด (อดอาหาร)', unit: 'µIU/mL', decimals: 1,
    classify: v => v < 2 ? ['low', 'ต่ำ'] : v <= 25 ? ['ok', 'ในช่วงทั่วไป'] : ['high', 'สูง']
  },
  {
    // ช่วงอ้างอิง TSH / FT4 / Total T3 ตามใบผลตรวจ N Health
    id: 'lab-tsh', key: 'tsh', name: 'TSH', unit: 'µIU/mL', decimals: 3,
    classify: v => v < 0.35 ? ['low', 'ต่ำ'] : v <= 4.94 ? ['ok', 'ปกติ'] : ['high', 'สูง']
  },
  {
    id: 'lab-ft4', key: 'ft4', name: 'Free T4', unit: 'ng/dL', decimals: 2,
    classify: v => v < 0.70 ? ['low', 'ต่ำ'] : v <= 1.48 ? ['ok', 'ปกติ'] : ['high', 'สูง']
  },
  {
    id: 'lab-t3', key: 't3Total', name: 'Total T3', unit: 'ng/dL', decimals: 0,
    classify: v => v < 57 ? ['low', 'ต่ำ'] : v <= 152 ? ['ok', 'ปกติ'] : ['high', 'สูง']
  },
  {
    id: 'lab-ft3', key: 'ft3', name: 'Free T3', unit: 'pg/mL', decimals: 2,
    classify: v => v < 2.3 ? ['low', 'ต่ำ'] : v <= 4.2 ? ['ok', 'ปกติ'] : ['high', 'สูง']
  }
];

const UNIT_PREF_KEY = 'fittrack_unit_prefs_v1';
let unitPrefs = (() => {
  try { return JSON.parse(localStorage.getItem(UNIT_PREF_KEY) || '{}'); }
  catch { return {}; }
})();

function unitInfo(f) {
  if (!f.units) return { unit: f.unit, factor: 1, decimals: f.decimals, ref: null };
  const unit = f.units[unitPrefs[f.id]] ? unitPrefs[f.id] : Object.keys(f.units)[0];
  return { unit, ...f.units[unit] };
}

/** ค่าที่เก็บ -> ค่าที่แสดงตามหน่วยที่เลือก */
function toDisplay(f, v) {
  return v / unitInfo(f).factor;
}

function fmtLab(f, v) {
  const u = unitInfo(f);
  return (v / u.factor).toFixed(u.decimals);
}

const THAI_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

let records = loadRecords();
let currentDate = todayISO();
let weightChart = null;
let glucoseChart = null;
let deferredInstallPrompt = null;

/* ==========================================================================
   Data helpers
   ========================================================================== */

function todayISO() {
  const dt = new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function normalizeRecord(r) {
  const rec = { ...EMPTY_RECORD, ...(r || {}) };
  // ย้ายข้อมูลเก่า: ค่า T3 ที่เคยกรอกในช่อง Free T3 แบบ ng/dL ถูกเก็บเป็น pg/mL (×10)
  // ค่ามากกว่า 20 pg/mL เป็นไปไม่ได้สำหรับ Free T3 จึงเป็นค่า Total T3 แน่นอน
  if (isNum(rec.ft3) && rec.ft3 > 20 && !isNum(rec.t3Total)) {
    rec.t3Total = Math.round(rec.ft3 / 10 * 100) / 100;
    rec.ft3 = null;
  }
  return rec;
}

function loadRecords() {
  const base = {};
  Object.keys(INITIAL_RECORDS).forEach(d => { base[d] = normalizeRecord(INITIAL_RECORDS[d]); });
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      Object.keys(saved).forEach(d => { base[d] = normalizeRecord(saved[d]); });
    }
  } catch (err) {
    console.warn('Storage read failed:', err);
  }
  return base;
}

function saveRecords() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch (err) {
    console.warn('Storage write failed:', err);
  }
}

function getRecord(dateStr) {
  if (!records[dateStr]) {
    records[dateStr] = normalizeRecord();
  } else {
    records[dateStr] = normalizeRecord(records[dateStr]);
  }
  return records[dateStr];
}

function isNum(v) {
  return typeof v === 'number' && !isNaN(v);
}

function formatThaiHeaderDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayName = THAI_DAYS[dt.getDay()];
  return `${dayName} ${d} ${THAI_MONTHS_SHORT[m - 1]} ${y + 543}`;
}

function formatThaiShortDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y + 543}`;
}

function shiftDate(isoDate, days) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function getSortedDates() {
  return Object.keys(records).sort();
}

/** วันที่ล่าสุดก่อน isoDate ที่มีค่า key เป็นตัวเลข */
function getPrevDateWith(isoDate, key) {
  const prevDates = getSortedDates().filter(d => d < isoDate);
  for (let i = prevDates.length - 1; i >= 0; i--) {
    if (isNum(records[prevDates[i]][key])) return prevDates[i];
  }
  return null;
}

/** วันที่มีข้อมูลอย่างใดอย่างหนึ่ง (ใช้กับตาราง/กราฟ ไม่ให้วันว่างโผล่) */
function hasAnyData(r) {
  return ['morning', 'walk', 'postMeal', ...LAB_FIELDS.map(f => f.key)].some(k => isNum(r[k])) ||
    r.cardioDone || r.weightDone || (r.water || 0) > 0 ||
    ['cardio', 'weightTraining', 'breakfast', 'lunch', 'dinner', 'snack', 'note'].some(k => (r[k] || '').trim());
}

function getDataDates() {
  return getSortedDates().filter(d => hasAnyData(records[d]) || d === currentDate);
}

function formatDiff(val, decimals = 2) {
  if (!isNum(val)) return '--';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(decimals)}`;
}

/** HOMA-IR = FBS (mg/dL) × Fasting insulin (µIU/mL) ÷ 405 */
function calcHomaIR(rec) {
  if (!isNum(rec.glucoseFasting) || !isNum(rec.insulinFasting)) return null;
  return (rec.glucoseFasting * rec.insulinFasting) / 405;
}

function classifyHoma(v) {
  if (v < 2.0) return ['ok', 'ปกติ'];
  if (v <= 2.5) return ['warn', 'เฝ้าระวัง'];
  return ['high', 'มีแนวโน้มดื้ออินซูลิน'];
}

/* ==========================================================================
   Render UI
   ========================================================================== */

function renderApp() {
  const rec = getRecord(currentDate);

  document.getElementById('thai-date-label').textContent = formatThaiHeaderDate(currentDate);
  document.getElementById('date-input').value = currentDate;
  document.getElementById('date-sub-status').textContent =
    currentDate === todayISO() ? 'วันนี้ • บันทึกอัตโนมัติ' : 'แตะเพื่อเปลี่ยนวัน • บันทึกอัตโนมัติ';

  document.getElementById('input-morning').value = rec.morning ?? '';
  document.getElementById('input-walk').value = rec.walk ?? '';
  document.getElementById('input-postmeal').value = rec.postMeal ?? '';

  document.getElementById('workout-cardio').value = rec.cardio || '';
  document.getElementById('workout-weight').value = rec.weightTraining || '';

  document.getElementById('meal-breakfast').value = rec.breakfast || '';
  document.getElementById('meal-lunch').value = rec.lunch || '';
  document.getElementById('meal-dinner').value = rec.dinner || '';
  document.getElementById('meal-snack').value = rec.snack || '';
  document.getElementById('daily-note').value = rec.note || '';

  LAB_FIELDS.forEach(f => {
    const v = rec[f.key];
    document.getElementById(f.id).value = isNum(v) ? +toDisplay(f, v).toFixed(4) : '';
    if (f.units) {
      const u = unitInfo(f);
      document.getElementById(`${f.id}-unit`).value = u.unit;
      document.getElementById(`${f.id}-ref`).textContent = u.ref;
    }
  });

  updateKPIAndDiffs(rec);
  updateWorkoutUI(rec);
  updateHealthUI(rec);
  renderHistoryTable();
  renderChart();
  renderGlucoseChart();
  updateSummary(rec);
}

function updateKPIAndDiffs(rec) {
  const kpiMorning = document.getElementById('kpi-morning');
  const kpiDiff = document.getElementById('kpi-diff');
  const kpiProgress = document.getElementById('kpi-progress');

  kpiMorning.textContent = isNum(rec.morning) ? rec.morning.toFixed(2) : '--';

  const prevDate = getPrevDateWith(currentDate, 'morning');
  if (isNum(rec.morning) && prevDate) {
    const diff = rec.morning - records[prevDate].morning;
    kpiDiff.textContent = formatDiff(diff);
    kpiDiff.className = 'kpi-val ' + (diff < 0 ? 'loss' : diff > 0 ? 'gain' : '');
    document.getElementById('diff-morning').textContent = `เทียบครั้งก่อน: ${formatDiff(diff)} กก.`;
  } else {
    kpiDiff.textContent = '--';
    kpiDiff.className = 'kpi-val';
    document.getElementById('diff-morning').textContent = 'ก่อนออกกำลังกาย';
  }

  if (isNum(rec.walk) && isNum(rec.morning)) {
    document.getElementById('diff-walk').textContent = `เทียบตอนเช้า: ${formatDiff(rec.walk - rec.morning)} กก.`;
  } else {
    document.getElementById('diff-walk').textContent = 'เทียบตอนเช้า: --';
  }

  const base = isNum(rec.walk) ? rec.walk : rec.morning;
  if (isNum(rec.postMeal) && isNum(base)) {
    const label = isNum(rec.walk) ? 'หลังเดิน' : 'ตอนเช้า';
    document.getElementById('diff-postmeal').textContent = `เทียบ${label}: ${formatDiff(rec.postMeal - base)} กก.`;
  } else {
    document.getElementById('diff-postmeal').textContent = 'หลังมื้ออาหาร: --';
  }

  const tasks = [
    isNum(rec.morning),
    isNum(rec.walk),
    isNum(rec.postMeal),
    Boolean(((rec.cardio || '') + (rec.weightTraining || '')).trim() || rec.cardioDone || rec.weightDone),
    Boolean(((rec.breakfast || '') + (rec.lunch || '') + (rec.dinner || '') + (rec.snack || '')).trim()),
    isNum(rec.glucoseFasting) || isNum(rec.glucosePost)
  ];
  kpiProgress.textContent = `${tasks.filter(Boolean).length}/${tasks.length}`;
}

function updateWorkoutUI(rec) {
  const btnCardio = document.getElementById('toggle-cardio-done');
  const btnWeight = document.getElementById('toggle-weight-done');

  const isCardioActive = Boolean(rec.cardioDone || (rec.cardio && rec.cardio.trim()));
  const isWeightActive = Boolean(rec.weightDone || (rec.weightTraining && rec.weightTraining.trim()));

  btnCardio.classList.toggle('active', isCardioActive);
  btnWeight.classList.toggle('active', isWeightActive);

  const water = rec.water || 0;
  document.getElementById('water-count-label').textContent = `${water} / 8 แก้ว`;
  document.querySelectorAll('#water-cups .cup-btn').forEach(btn => {
    btn.classList.toggle('filled', Number(btn.dataset.cup) <= water);
  });

  const parts = [];
  if (isCardioActive) parts.push('คาร์ดิโอ ✓');
  if (isWeightActive) parts.push('เวท ✓');
  document.getElementById('workout-status-tag').textContent = parts.length ? parts.join(' • ') : 'เลือกโหมดที่ทำวันนี้';
}

function setStatusBadge(el, result) {
  if (!result) {
    el.textContent = '';
    el.className = 'lab-status';
    return;
  }
  el.textContent = result[1];
  el.className = `lab-status ${result[0]}`;
}

function updateHealthUI(rec) {
  LAB_FIELDS.forEach(f => {
    const val = rec[f.key];
    const statusEl = document.getElementById(`${f.id}-status`);
    const prevEl = document.getElementById(`${f.id}-prev`);

    setStatusBadge(statusEl, isNum(val) && f.classify ? f.classify(val) : null);

    const prevDate = getPrevDateWith(currentDate, f.key);
    if (prevDate) {
      const prevVal = records[prevDate][f.key];
      const u = unitInfo(f);
      let txt = `ครั้งก่อน ${formatThaiShortDate(prevDate).slice(0, 5)}: ${fmtLab(f, prevVal)}`;
      if (isNum(val)) txt += ` (${formatDiff((val - prevVal) / u.factor, u.decimals)})`;
      prevEl.textContent = txt;
    } else {
      prevEl.textContent = 'ยังไม่มีค่าครั้งก่อน';
    }
  });

  // HOMA-IR
  const homa = calcHomaIR(rec);
  const homaVal = document.getElementById('homa-value');
  const homaStatus = document.getElementById('homa-status');
  const homaHint = document.getElementById('homa-hint');
  if (homa !== null) {
    homaVal.textContent = homa.toFixed(2);
    setStatusBadge(homaStatus, classifyHoma(homa));
    homaHint.textContent = `${rec.glucoseFasting} × ${rec.insulinFasting} ÷ 405`;
  } else {
    homaVal.textContent = '--';
    setStatusBadge(homaStatus, null);
    homaHint.textContent = 'กรอก “น้ำตาลก่อนอาหาร” และ “อินซูลินในเลือด” ของเช้าวันเดียวกัน';
  }

  // ค่าเฉลี่ยน้ำตาลก่อนอาหาร 7 วันล่าสุด (นับถึงวันที่เลือก)
  const from = shiftDate(currentDate, -6);
  const vals = getSortedDates()
    .filter(d => d >= from && d <= currentDate)
    .map(d => records[d].glucoseFasting)
    .filter(isNum);
  const avgEl = document.getElementById('fbs-avg7');
  avgEl.textContent = vals.length
    ? `เฉลี่ย 7 วัน: ${(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(0)} mg/dL (${vals.length} ครั้ง)`
    : 'เฉลี่ย 7 วัน: --';
}

function renderHistoryTable() {
  const tbody = document.getElementById('history-tbody');
  tbody.innerHTML = '';

  const dates = getDataDates().slice().reverse();
  dates.forEach(d => {
    const r = records[d];
    const prev = getPrevDateWith(d, 'morning');
    let diffCell = '<span style="color:#94A3B8">-</span>';

    if (isNum(r.morning) && prev) {
      const diff = r.morning - records[prev].morning;
      const cls = diff < 0 ? 'val-loss' : diff > 0 ? 'val-gain' : '';
      diffCell = `<span class="${cls}">${formatDiff(diff)}</span>`;
    }

    const tr = document.createElement('tr');
    if (d === currentDate) tr.classList.add('selected-row');
    tr.innerHTML = `
      <td>${formatThaiShortDate(d)}</td>
      <td>${isNum(r.morning) ? r.morning.toFixed(2) : '-'}</td>
      <td>${isNum(r.walk) ? r.walk.toFixed(2) : '-'}</td>
      <td>${isNum(r.postMeal) ? r.postMeal.toFixed(2) : '-'}</td>
      <td>${diffCell}</td>
      <td>${isNum(r.glucoseFasting) ? r.glucoseFasting.toFixed(0) : '-'}</td>
    `;
    tr.addEventListener('click', () => {
      currentDate = d;
      renderApp();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    tbody.appendChild(tr);
  });
}

function isVisible(el) {
  return el && el.offsetParent !== null;
}

function baseChartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { backgroundColor: '#0F172A', padding: 10, cornerRadius: 10 }
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 11 }, color: '#64748B' } },
      y: { grid: { color: '#F1F5F9' }, ticks: { font: { size: 11 }, color: '#64748B' } }
    }
  };
}

function lineDataset(label, data, color) {
  return {
    label, data,
    borderColor: color, backgroundColor: color,
    borderWidth: 2.4, tension: 0.3, pointRadius: 4, spanGaps: true
  };
}

function renderChart() {
  const canvas = document.getElementById('weightChart');
  if (!canvas || typeof Chart === 'undefined' || !isVisible(canvas)) return;

  const dates = getSortedDates().filter(d => ['morning', 'walk', 'postMeal'].some(k => isNum(records[d][k]))).slice(-10);
  const labels = dates.map(d => formatThaiShortDate(d).slice(0, 5));

  if (weightChart) weightChart.destroy();
  weightChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        lineDataset('ตอนเช้า', dates.map(d => records[d].morning), '#65A30D'),
        lineDataset('หลังเดินเช้า', dates.map(d => records[d].walk), '#0891B2'),
        lineDataset('หลังกิน', dates.map(d => records[d].postMeal), '#EA580C')
      ]
    },
    options: baseChartOptions()
  });
}

function renderGlucoseChart() {
  const canvas = document.getElementById('glucoseChart');
  const empty = document.getElementById('glucose-chart-empty');
  if (!canvas || !isVisible(canvas.parentElement)) return;
  if (typeof Chart === 'undefined') {
    canvas.style.display = 'none';
    empty.textContent = 'กราฟต้องต่ออินเทอร์เน็ตครั้งแรกเพื่อโหลด';
    empty.hidden = false;
    return;
  }

  const dates = getSortedDates()
    .filter(d => isNum(records[d].glucoseFasting) || isNum(records[d].glucosePost))
    .slice(-14);

  empty.hidden = dates.length > 0;
  canvas.style.display = dates.length ? 'block' : 'none';
  if (glucoseChart) { glucoseChart.destroy(); glucoseChart = null; }
  if (!dates.length) return;

  glucoseChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels: dates.map(d => formatThaiShortDate(d).slice(0, 5)),
      datasets: [
        lineDataset('ก่อนอาหาร', dates.map(d => records[d].glucoseFasting), '#0891B2'),
        lineDataset('หลังอาหาร 2 ชม.', dates.map(d => records[d].glucosePost), '#EA580C')
      ]
    },
    options: baseChartOptions()
  });
}

function updateSummary(rec) {
  const lines = [`🏋️ บันทึกวันที่ ${formatThaiShortDate(currentDate)}`];
  const mStr = isNum(rec.morning) ? `${rec.morning.toFixed(2)} กก.` : '-';
  lines.push(`• น้ำหนักตอนเช้า (ก่อนออกกำลังกาย): ${mStr}`);

  if (isNum(rec.walk)) {
    const dWalk = isNum(rec.morning) ? ` (${formatDiff(rec.walk - rec.morning)} กก.)` : '';
    lines.push(`• นน. หลังเดินเช้า: ${rec.walk.toFixed(2)} กก.${dWalk}`);
  }

  if (isNum(rec.postMeal)) {
    const base = isNum(rec.walk) ? rec.walk : rec.morning;
    const dMeal = isNum(base) ? ` (${formatDiff(rec.postMeal - base)} กก.)` : '';
    lines.push(`• น้ำหนักหลังกิน: ${rec.postMeal.toFixed(2)} กก.${dMeal}`);
  }

  lines.push('');
  lines.push('🔥 การออกกำลังกาย:');
  lines.push(`- คาร์ดิโอ: ${rec.cardio || (rec.cardioDone ? 'ทำแล้ว ✓' : '-')}`);
  lines.push(`- เวทเทรนนิ่ง: ${rec.weightTraining || (rec.weightDone ? 'ทำแล้ว ✓' : '-')}`);
  lines.push(`- ดื่มน้ำ: ${rec.water || 0}/8 แก้ว`);

  lines.push('');
  lines.push('🥗 อาหารแต่ละมื้อ:');
  lines.push(`- เช้า: ${rec.breakfast || '-'}`);
  lines.push(`- กลางวัน: ${rec.lunch || '-'}`);
  lines.push(`- เย็น: ${rec.dinner || '-'}`);
  if (rec.snack) lines.push(`- มื้อว่าง: ${rec.snack}`);

  const labLines = LAB_FIELDS
    .filter(f => isNum(rec[f.key]))
    .map(f => {
      const st = f.classify ? ` (${f.classify(rec[f.key])[1]})` : '';
      return `- ${f.name}: ${fmtLab(f, rec[f.key])} ${unitInfo(f).unit}${st}`;
    });
  const homa = calcHomaIR(rec);
  if (homa !== null) labLines.push(`- HOMA-IR: ${homa.toFixed(2)} (${classifyHoma(homa)[1]})`);
  if (labLines.length) {
    lines.push('');
    lines.push('🩺 ค่าสุขภาพ:');
    lines.push(...labLines);
  }

  if (rec.note) {
    lines.push('');
    lines.push(`📝 โน้ต: ${rec.note}`);
  }

  document.getElementById('summary-preview').textContent = lines.join('\n');
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ==========================================================================
   Events & PWA Setup
   ========================================================================== */

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const label = document.getElementById('install-btn-label');
  if (label) label.textContent = 'ดาวน์โหลดเป็นแอป';
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  const btn = document.getElementById('install-app-btn');
  if (btn) btn.classList.add('hidden');
  showToast('ติดตั้ง FitTrack ลงเครื่องเรียบร้อยแล้ว!');
});

function onNumberInput(key, value) {
  const rec = getRecord(currentDate);
  const num = parseFloat(value);
  rec[key] = isNaN(num) ? null : num;
  saveRecords();
  updateKPIAndDiffs(rec);
  updateHealthUI(rec);
  renderHistoryTable();
  renderChart();
  renderGlucoseChart();
  updateSummary(rec);
}

document.addEventListener('DOMContentLoaded', () => {
  // Bottom Tab Navigation
  const navTabs = document.querySelectorAll('.nav-tab');
  navTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetId = tab.dataset.target;
      navTabs.forEach(t => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      document.querySelectorAll('.view-section').forEach(sec => {
        sec.classList.toggle('active', sec.id === targetId);
      });
      if (targetId === 'view-weight') renderChart();
      if (targetId === 'view-health') renderGlucoseChart();
      window.scrollTo({ top: 0 });
    });
  });

  // Date controls
  document.getElementById('prev-date-btn').addEventListener('click', () => {
    currentDate = shiftDate(currentDate, -1);
    renderApp();
  });
  document.getElementById('next-date-btn').addEventListener('click', () => {
    currentDate = shiftDate(currentDate, 1);
    renderApp();
  });
  document.getElementById('date-input').addEventListener('change', (e) => {
    if (e.target.value) {
      currentDate = e.target.value;
      renderApp();
    }
  });

  // Weight inputs
  [
    ['input-morning', 'morning'],
    ['input-walk', 'walk'],
    ['input-postmeal', 'postMeal']
  ].forEach(([id, key]) => {
    document.getElementById(id).addEventListener('input', (e) => onNumberInput(key, e.target.value));
  });

  // Health lab inputs (แปลงหน่วยกลับเป็นหน่วยที่เก็บก่อนบันทึก)
  LAB_FIELDS.forEach(f => {
    document.getElementById(f.id).addEventListener('input', (e) => {
      const num = parseFloat(e.target.value);
      onNumberInput(f.key, isNaN(num) ? '' : String(num * unitInfo(f).factor));
    });
    if (f.units) {
      document.getElementById(`${f.id}-unit`).addEventListener('change', (e) => {
        unitPrefs[f.id] = e.target.value;
        try { localStorage.setItem(UNIT_PREF_KEY, JSON.stringify(unitPrefs)); } catch {}
        renderApp();
      });
    }
  });

  // Workout toggles
  document.getElementById('toggle-cardio-done').addEventListener('click', () => {
    const rec = getRecord(currentDate);
    rec.cardioDone = !rec.cardioDone;
    saveRecords();
    updateWorkoutUI(rec);
    updateKPIAndDiffs(rec);
    updateSummary(rec);
  });

  document.getElementById('toggle-weight-done').addEventListener('click', () => {
    const rec = getRecord(currentDate);
    rec.weightDone = !rec.weightDone;
    saveRecords();
    updateWorkoutUI(rec);
    updateKPIAndDiffs(rec);
    updateSummary(rec);
  });

  // Water cups
  document.querySelectorAll('#water-cups .cup-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const rec = getRecord(currentDate);
      const val = Number(btn.dataset.cup);
      rec.water = rec.water === val ? val - 1 : val;
      saveRecords();
      updateWorkoutUI(rec);
      updateSummary(rec);
    });
  });

  // Text inputs
  [
    ['workout-cardio', 'cardio'],
    ['workout-weight', 'weightTraining'],
    ['meal-breakfast', 'breakfast'],
    ['meal-lunch', 'lunch'],
    ['meal-dinner', 'dinner'],
    ['meal-snack', 'snack'],
    ['daily-note', 'note']
  ].forEach(([id, key]) => {
    document.getElementById(id).addEventListener('input', (e) => {
      const rec = getRecord(currentDate);
      rec[key] = e.target.value;
      saveRecords();
      updateWorkoutUI(rec);
      updateKPIAndDiffs(rec);
      updateSummary(rec);
    });
  });

  // Quick chips
  document.querySelectorAll('.quick-chips .chip-btn').forEach(chip => {
    chip.addEventListener('click', () => {
      const targetId = chip.parentElement.dataset.target;
      const input = document.getElementById(targetId);
      const label = chip.textContent.replace(/^\+\s*/, '').trim();
      const cur = input.value.trim();
      if (!cur) {
        input.value = label;
      } else if (!cur.includes(label)) {
        input.value = `${cur}, ${label}`;
      }
      input.dispatchEvent(new Event('input'));
    });
  });

  // Copy summary
  document.getElementById('copy-summary-btn').addEventListener('click', async () => {
    const text = document.getElementById('summary-preview').textContent;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast('คัดลอกสรุปประจำวันเรียบร้อยแล้ว!');
  });

  // Export & Import JSON
  document.getElementById('export-json-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fittrack-backup-${currentDate}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('ดาวน์โหลดไฟล์สำรองข้อมูลแล้ว');
  });

  document.getElementById('import-json-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('bad');
        Object.keys(data).forEach(d => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(d)) records[d] = normalizeRecord(data[d]);
        });
        saveRecords();
        renderApp();
        showToast('นำเข้าข้อมูลเรียบร้อยแล้ว!');
      } catch {
        showToast('ไฟล์ไม่ถูกต้อง กรุณาเลือกไฟล์ .json');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  // PWA Install Button & Guide Modal
  const installBtn = document.getElementById('install-app-btn');
  const installModal = document.getElementById('install-modal');
  const closeModalBtn = document.getElementById('close-modal-btn');

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone && installBtn) {
    installBtn.classList.add('hidden');
  }

  installBtn.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') deferredInstallPrompt = null;
    } else {
      installModal.hidden = false;
    }
  });

  closeModalBtn.addEventListener('click', () => {
    installModal.hidden = true;
  });

  installModal.addEventListener('click', (e) => {
    if (e.target === installModal) installModal.hidden = true;
  });

  renderApp();
});
