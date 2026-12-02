/**
 * FitTrack Daily - Sport & Fitness Weight/Meal/Workout Tracker
 */

const STORAGE_KEY = 'fittrack_daily_records_v1';

const INITIAL_RECORDS = {
  '2026-11-29': {
    morning: 76.50,
    walk: null,
    postMeal: null,
    cardioDone: false,
    weightDone: false,
    cardio: '',
    weightTraining: '',
    water: 5,
    breakfast: '',
    lunch: '',
    dinner: '',
    snack: '',
    note: 'ก่อนออกกำลังกาย'
  },
  '2026-11-30': {
    morning: 75.30,
    walk: null,
    postMeal: null,
    cardioDone: false,
    weightDone: false,
    cardio: '',
    weightTraining: '',
    water: 6,
    breakfast: '',
    lunch: '',
    dinner: '',
    snack: '',
    note: ''
  },
  '2026-12-01': {
    morning: 73.30,
    walk: null,
    postMeal: null,
    cardioDone: false,
    weightDone: false,
    cardio: '',
    weightTraining: '',
    water: 6,
    breakfast: '',
    lunch: '',
    dinner: '',
    snack: '',
    note: ''
  },
  '2026-12-02': {
    morning: 75.30,
    walk: null,
    postMeal: null,
    cardioDone: false,
    weightDone: false,
    cardio: '',
    weightTraining: '',
    water: 2,
    breakfast: '',
    lunch: '',
    dinner: '',
    snack: '',
    note: ''
  }
};

const THAI_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

let records = loadRecords();
let currentDate = '2026-12-02';
let weightChart = null;
let deferredInstallPrompt = null;

function loadRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...INITIAL_RECORDS, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn('Storage read failed:', err);
  }
  return JSON.parse(JSON.stringify(INITIAL_RECORDS));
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
    records[dateStr] = {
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
      note: ''
    };
  }
  return records[dateStr];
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

function getPrevMorningDate(isoDate) {
  const prevDates = getSortedDates().filter(d => d < isoDate);
  for (let i = prevDates.length - 1; i >= 0; i--) {
    const val = records[prevDates[i]].morning;
    if (typeof val === 'number' && !isNaN(val)) return prevDates[i];
  }
  return null;
}

function formatDiff(val) {
  if (val === null || val === undefined || isNaN(val)) return '--';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}`;
}

/* ==========================================================================
   Render UI
   ========================================================================== */

function renderApp() {
  const rec = getRecord(currentDate);

  document.getElementById('thai-date-label').textContent = formatThaiHeaderDate(currentDate);
  document.getElementById('date-input').value = currentDate;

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

  updateKPIAndDiffs(rec);
  updateWorkoutUI(rec);
  renderHistoryTable();
  renderChart();
  updateSummary(rec);
}

function updateKPIAndDiffs(rec) {
  const kpiMorning = document.getElementById('kpi-morning');
  const kpiDiff = document.getElementById('kpi-diff');
  const kpiProgress = document.getElementById('kpi-progress');

  kpiMorning.textContent = typeof rec.morning === 'number' ? rec.morning.toFixed(2) : '--';

  const prevDate = getPrevMorningDate(currentDate);
  if (typeof rec.morning === 'number' && prevDate) {
    const diff = rec.morning - records[prevDate].morning;
    kpiDiff.textContent = formatDiff(diff);
    kpiDiff.className = 'kpi-val ' + (diff < 0 ? 'loss' : diff > 0 ? 'gain' : '');
    document.getElementById('diff-morning').textContent = `เทียบวันก่อน: ${formatDiff(diff)} กก.`;
  } else {
    kpiDiff.textContent = '--';
    kpiDiff.className = 'kpi-val';
    document.getElementById('diff-morning').textContent = 'ก่อนออกกำลังกาย';
  }

  if (typeof rec.walk === 'number' && typeof rec.morning === 'number') {
    document.getElementById('diff-walk').textContent = `เทียบตอนเช้า: ${formatDiff(rec.walk - rec.morning)} กก.`;
  } else {
    document.getElementById('diff-walk').textContent = 'เทียบตอนเช้า: --';
  }

  const base = typeof rec.walk === 'number' ? rec.walk : rec.morning;
  if (typeof rec.postMeal === 'number' && typeof base === 'number') {
    const label = typeof rec.walk === 'number' ? 'หลังเดิน' : 'ตอนเช้า';
    document.getElementById('diff-postmeal').textContent = `เทียบ${label}: ${formatDiff(rec.postMeal - base)} กก.`;
  } else {
    document.getElementById('diff-postmeal').textContent = 'หลังมื้ออาหาร: --';
  }

  const tasks = [
    typeof rec.morning === 'number',
    typeof rec.walk === 'number',
    typeof rec.postMeal === 'number',
    Boolean((rec.cardio + rec.weightTraining).trim() || rec.cardioDone || rec.weightDone),
    Boolean((rec.breakfast + rec.lunch + rec.dinner + rec.snack).trim())
  ];
  kpiProgress.textContent = `${tasks.filter(Boolean).length}/5`;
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
}

function renderHistoryTable() {
  const tbody = document.getElementById('history-tbody');
  tbody.innerHTML = '';

  const dates = getSortedDates().slice().reverse();
  dates.forEach(d => {
    const r = records[d];
    const prev = getPrevMorningDate(d);
    let diffCell = '<span style="color:#94A3B8">-</span>';

    if (typeof r.morning === 'number' && prev) {
      const diff = r.morning - records[prev].morning;
      const cls = diff < 0 ? 'val-loss' : diff > 0 ? 'val-gain' : '';
      diffCell = `<span class="${cls}">${formatDiff(diff)}</span>`;
    }

    const tr = document.createElement('tr');
    if (d === currentDate) tr.classList.add('selected-row');
    tr.innerHTML = `
      <td>${formatThaiShortDate(d)}</td>
      <td>${typeof r.morning === 'number' ? r.morning.toFixed(2) : '-'}</td>
      <td>${typeof r.walk === 'number' ? r.walk.toFixed(2) : '-'}</td>
      <td>${typeof r.postMeal === 'number' ? r.postMeal.toFixed(2) : '-'}</td>
      <td>${diffCell}</td>
    `;
    tr.addEventListener('click', () => {
      currentDate = d;
      renderApp();
    });
    tbody.appendChild(tr);
  });
}

function renderChart() {
  const canvas = document.getElementById('weightChart');
  if (!canvas || typeof Chart === 'undefined') return;

  const dates = getSortedDates().slice(-10);
  const labels = dates.map(d => formatThaiShortDate(d).slice(0, 5));

  if (weightChart) weightChart.destroy();

  weightChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'ตอนเช้า',
          data: dates.map(d => records[d].morning),
          borderColor: '#65A30D',
          backgroundColor: '#65A30D',
          borderWidth: 2.5,
          tension: 0.3,
          pointRadius: 4,
          spanGaps: true
        },
        {
          label: 'หลังเดินเช้า',
          data: dates.map(d => records[d].walk),
          borderColor: '#0891B2',
          backgroundColor: '#0891B2',
          borderWidth: 2.2,
          tension: 0.3,
          pointRadius: 4,
          spanGaps: true
        },
        {
          label: 'หลังกิน',
          data: dates.map(d => records[d].postMeal),
          borderColor: '#EA580C',
          backgroundColor: '#EA580C',
          borderWidth: 2.2,
          tension: 0.3,
          pointRadius: 4,
          spanGaps: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0F172A',
          padding: 10,
          cornerRadius: 10
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: 11 }, color: '#64748B' }
        },
        y: {
          grid: { color: '#F1F5F9' },
          ticks: { font: { size: 11 }, color: '#64748B' }
        }
      }
    }
  });
}

function updateSummary(rec) {
  const lines = [`🏋️ บันทึกวันที่ ${formatThaiShortDate(currentDate)}`];
  const mStr = typeof rec.morning === 'number' ? `${rec.morning.toFixed(2)} กก.` : '-';
  lines.push(`• น้ำหนักตอนเช้า (ก่อนออกกำลังกาย): ${mStr}`);

  if (typeof rec.walk === 'number') {
    const dWalk = typeof rec.morning === 'number' ? ` (${formatDiff(rec.walk - rec.morning)} กก.)` : '';
    lines.push(`• นน. หลังเดินเช้า: ${rec.walk.toFixed(2)} กก.${dWalk}`);
  }

  if (typeof rec.postMeal === 'number') {
    const base = typeof rec.walk === 'number' ? rec.walk : rec.morning;
    const dMeal = typeof base === 'number' ? ` (${formatDiff(rec.postMeal - base)} กก.)` : '';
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

  if (rec.note) {
    lines.push('');
    lines.push(`📝 โน้ต: ${rec.note}`);
  }

  document.getElementById('summary-preview').textContent = lines.join('
');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2200);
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
    document.getElementById(id).addEventListener('input', (e) => {
      const rec = getRecord(currentDate);
      const num = parseFloat(e.target.value);
      rec[key] = isNaN(num) ? null : num;
      saveRecords();
      updateKPIAndDiffs(rec);
      renderHistoryTable();
      renderChart();
      updateSummary(rec);
    });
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
    a.click();
    URL.revokeObjectURL(url);
    showToast('ดาวน์โหลดไฟล์สำรองข้อมูลแล้ว');
  });

  document.getElementById('import-json-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        records = { ...records, ...JSON.parse(ev.target.result) };
        saveRecords();
        renderApp();
        showToast('นำเข้าข้อมูลเรียบร้อยแล้ว!');
      } catch {
        showToast('ไฟล์ไม่ถูกต้อง กรุณาเลือกไฟล์ .json');
      }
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
