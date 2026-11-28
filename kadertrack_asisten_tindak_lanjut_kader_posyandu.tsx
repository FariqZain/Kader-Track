import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Baby,
  BookOpen,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Clock,
  Cloud,
  CloudOff,
  Copy,
  Download,
  FileText,
  HeartHandshake,
  HelpCircle,
  Home,
  Info,
  ListChecks,
  LogOut,
  MapPin,
  MessageCircle,
  PanelBottom,
  PanelTop,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Ruler,
  Scale,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stethoscope,
  User,
  Users,
  Wifi,
  WifiOff,
  X
} from 'lucide-react';

// ============================================================================
// 1. STORAGE KEYS & SAFE LOCALSTORAGE HELPERS (OFFLINE-FIRST PERSISTENCE)
// ============================================================================
const STORAGE_KEYS = {
  CHILDREN: 'kadertrack_v3_children',
  MEASUREMENTS: 'kadertrack_v3_measurements',
  VISITS: 'kadertrack_v3_visits',
  QUEUE: 'kadertrack_v3_sync_queue',
  ONBOARDING: 'kadertrack_v3_onboarding_done',
  MISSIONS: 'kadertrack_v3_missions',
  SESSION: 'kadertrack_v3_session',
  NAV_POS: 'kadertrack_v3_mobile_nav_pos',
  EMBED_SAFE: 'kadertrack_v3_embed_safe_mode'
};

/** Safe detection for iframe / Google Sites embed environment */
const detectEmbedded = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

function loadFromStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveToStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or sandbox restrictions gracefully
  }
}

// ============================================================================
// 2. DATE, LOCALE, AND NUMBER HELPERS (POSTEL'S LAW: ACCEPT COMMA OR DOT)
// ============================================================================
const AVAILABLE_MONTHS = [
  { value: '2026-09', label: 'September 2026' },
  { value: '2026-10', label: 'Oktober 2026' },
  { value: '2026-11', label: 'November 2026' }
];

const getMonthLabel = (ym) => {
  const found = AVAILABLE_MONTHS.find((m) => m.value === ym);
  return found ? found.label : ym;
};

const getPrevMonth = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const addDaysISO = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

const formatDateID = (isoDate) => {
  if (!isoDate) return '-';
  try {
    const d = new Date(isoDate.length === 10 ? `${isoDate}T00:00:00` : isoDate);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return isoDate;
  }
};

/** Postel's Law: accept both Indonesian comma ("9,8") and dot ("9.8") */
const parseLocaleNumber = (val) => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
  if (typeof val !== 'string') return NaN;
  const cleaned = val.trim().replace(',', '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
};

const formatDecimalID = (num, digits = 1) => {
  if (!Number.isFinite(num)) return '-';
  return num.toFixed(digits).replace('.', ',');
};

/** Sanitize any em-dash or en-dash into standard ASCII hyphen (-) for exported reports */
const sanitizeDashes = (text) => String(text ?? '').replace(/[\u2013\u2014]/g, '-');

const computeAgeMonths = (dobISO, refMonthYM) => {
  if (!dobISO || !refMonthYM) return 0;
  const [by, bm, bd] = dobISO.split('-').map(Number);
  const [ry, rm] = refMonthYM.split('-').map(Number);
  // Assume Posyandu session day is the 15th of the selected month
  let months = (ry - by) * 12 + (rm - bm);
  if (15 < bd) months -= 1;
  return Math.max(0, Math.min(59, months));
};

// ============================================================================
// 3. WHO 2006 CHILD GROWTH STANDARDS (LMS TABLES 0-60 BLN) & TREND RULES
// Format per anchor: [ageMonths, L, M, S]
// ============================================================================
const WHO_WFA_BOYS = [
  [0, 0.3487, 3.3464, 0.14602],
  [1, 0.2297, 4.4709, 0.13395],
  [2, 0.1970, 5.5675, 0.12385],
  [3, 0.1738, 6.3762, 0.11727],
  [4, 0.1553, 7.0023, 0.11316],
  [6, 0.1260, 7.9340, 0.10918],
  [9, 0.0910, 8.9014, 0.10665],
  [12, 0.0602, 9.6479, 0.10599],
  [15, 0.0329, 10.3080, 0.10602],
  [18, 0.0080, 10.9415, 0.10655],
  [24, -0.0380, 12.1515, 0.10862],
  [30, -0.0794, 13.3046, 0.11127],
  [36, -0.1174, 14.3429, 0.11426],
  [42, -0.1520, 15.3490, 0.11749],
  [48, -0.1840, 16.3489, 0.12082],
  [54, -0.2136, 17.3427, 0.12420],
  [60, -0.2410, 18.3366, 0.12764]
];

const WHO_WFA_GIRLS = [
  [0, 0.3809, 3.2322, 0.14171],
  [1, 0.1714, 4.1873, 0.13724],
  [2, 0.0962, 5.1282, 0.13000],
  [3, 0.0402, 5.8458, 0.12619],
  [4, -0.0050, 6.4237, 0.12402],
  [6, -0.0756, 7.2970, 0.12204],
  [9, -0.1380, 8.2021, 0.12095],
  [12, -0.1790, 8.9481, 0.12032],
  [15, -0.2055, 9.6033, 0.11997],
  [18, -0.2232, 10.2261, 0.11996],
  [24, -0.2450, 11.4775, 0.12085],
  [30, -0.2591, 12.7077, 0.12264],
  [36, -0.2704, 13.8503, 0.12516],
  [42, -0.2810, 14.9718, 0.12829],
  [48, -0.2921, 16.0697, 0.13182],
  [54, -0.3042, 17.1620, 0.13567],
  [60, -0.3170, 18.2193, 0.13978]
];

const WHO_LHFA_BOYS = [
  [0, 1, 49.8842, 0.03795],
  [1, 1, 54.7244, 0.03557],
  [2, 1, 58.4249, 0.03424],
  [3, 1, 61.4292, 0.03328],
  [4, 1, 63.8860, 0.03257],
  [6, 1, 67.6236, 0.03165],
  [9, 1, 71.9687, 0.03117],
  [12, 1, 75.7488, 0.03142],
  [15, 1, 79.1458, 0.03208],
  [18, 1, 82.2587, 0.03291],
  [24, 1, 87.1161, 0.03479],
  [30, 1, 91.9327, 0.03651],
  [36, 1, 96.0835, 0.03803],
  [42, 1, 99.8895, 0.03932],
  [48, 1, 103.3273, 0.04044],
  [54, 1, 106.6668, 0.04141],
  [60, 1, 109.9938, 0.04224]
];

const WHO_LHFA_GIRLS = [
  [0, 1, 49.1477, 0.03790],
  [1, 1, 53.6872, 0.03640],
  [2, 1, 57.0673, 0.03568],
  [3, 1, 59.8029, 0.03520],
  [4, 1, 62.0899, 0.03486],
  [6, 1, 65.7311, 0.03448],
  [9, 1, 70.1435, 0.03441],
  [12, 1, 74.0150, 0.03479],
  [15, 1, 77.5295, 0.03542],
  [18, 1, 80.7079, 0.03613],
  [24, 1, 85.7153, 0.03764],
  [30, 1, 90.6797, 0.03899],
  [36, 1, 95.0515, 0.04008],
  [42, 1, 99.0242, 0.04099],
  [48, 1, 102.7312, 0.04177],
  [54, 1, 106.1662, 0.04245],
  [60, 1, 109.4233, 0.04302]
];

function interpolateLMS(table, ageMonths) {
  const clamped = Math.max(0, Math.min(60, ageMonths));
  for (let i = 0; i < table.length; i += 1) {
    if (table[i][0] === clamped) {
      return { L: table[i][1], M: table[i][2], S: table[i][3] };
    }
    if (table[i][0] > clamped && i > 0) {
      const [a0, l0, m0, s0] = table[i - 1];
      const [a1, l1, m1, s1] = table[i];
      const t = (clamped - a0) / (a1 - a0);
      return {
        L: l0 + (l1 - l0) * t,
        M: m0 + (m1 - m0) * t,
        S: s0 + (s1 - s0) * t
      };
    }
  }
  const last = table[table.length - 1];
  return { L: last[1], M: last[2], S: last[3] };
}

function calcZScoreLMS(value, { L, M, S }) {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(M) || M <= 0) return 0;
  let z;
  if (Math.abs(L) < 1e-6) {
    z = Math.log(value / M) / S;
  } else {
    z = (Math.pow(value / M, L) - 1) / (L * S);
  }
  return Number(Math.max(-6, Math.min(6, z)).toFixed(2));
}

function valueAtZ(z, { L, M, S }) {
  if (Math.abs(L) < 1e-6) {
    return M * Math.exp(S * z);
  }
  return M * Math.pow(Math.max(0.01, 1 + L * S * z), 1 / L);
}

function evaluateWHO(sex, ageMonths, weightKg, heightCm) {
  const wfaLMS = interpolateLMS(sex === 'L' ? WHO_WFA_BOYS : WHO_WFA_GIRLS, ageMonths);
  const lhfaLMS = interpolateLMS(sex === 'L' ? WHO_LHFA_BOYS : WHO_LHFA_GIRLS, ageMonths);

  const wfaZ = calcZScoreLMS(weightKg, wfaLMS);
  const lhfaZ = calcZScoreLMS(heightCm, lhfaLMS);

  let bbuLabel = 'BB Normal';
  let bbuLevel = 'ok';
  if (wfaZ < -3) {
    bbuLabel = 'BB Sangat Kurang';
    bbuLevel = 'danger';
  } else if (wfaZ < -2) {
    bbuLabel = 'BB Kurang';
    bbuLevel = 'warning';
  } else if (wfaZ > 1) {
    bbuLabel = 'Risiko BB Lebih';
    bbuLevel = 'warning';
  }

  let tbuLabel = 'Normal';
  let tbuLevel = 'ok';
  if (lhfaZ < -3) {
    tbuLabel = 'Sangat Pendek (Stunting Berat)';
    tbuLevel = 'danger';
  } else if (lhfaZ < -2) {
    tbuLabel = 'Pendek (Risiko Stunting)';
    tbuLevel = 'warning';
  } else if (lhfaZ > 3) {
    tbuLabel = 'Tinggi';
    tbuLevel = 'ok';
  }

  return {
    wfaZ,
    lhfaZ,
    wfaMedian: Number(wfaLMS.M.toFixed(1)),
    lhfaMedian: Number(lhfaLMS.M.toFixed(1)),
    bbuLabel,
    bbuLevel,
    tbuLabel,
    tbuLevel,
    isUnderweight: wfaZ < -2,
    isStuntingRisk: lhfaZ < -2
  };
}

/** Evaluate monthly weight trend (N, T, 2T, B, O) based on KBM >= 0.2 kg */
function evaluateTrend(childMeas, selectedMonth, liveWeightKg = null) {
  const mapByMonth = new Map();
  childMeas.forEach((m) => mapByMonth.set(m.month, m));

  if (typeof liveWeightKg === 'number' && Number.isFinite(liveWeightKg)) {
    mapByMonth.set(selectedMonth, {
      ...(mapByMonth.get(selectedMonth) || {}),
      month: selectedMonth,
      weightKg: liveWeightKg
    });
  }

  const curr = mapByMonth.get(selectedMonth);
  if (!curr) {
    return { code: 'O', label: 'Absen', is2T: false, deltaKg: null };
  }

  const prevMonth1 = getPrevMonth(selectedMonth);
  const prev1 = mapByMonth.get(prevMonth1);

  if (!prev1) {
    const hasEarlier = Array.from(mapByMonth.keys()).some((m) => m < selectedMonth);
    if (!hasEarlier) {
      return { code: 'B', label: 'Baru Pertama Timbang', is2T: false, deltaKg: null };
    }
    return { code: 'O', label: 'Bulan Lalu Absen', is2T: false, deltaKg: null };
  }

  const delta1 = Number((curr.weightKg - prev1.weightKg).toFixed(2));
  if (delta1 >= 0.2) {
    return { code: 'N', label: 'Naik', is2T: false, deltaKg: delta1 };
  }

  const prevMonth2 = getPrevMonth(prevMonth1);
  const prev2 = mapByMonth.get(prevMonth2);
  if (prev2) {
    const delta2 = Number((prev1.weightKg - prev2.weightKg).toFixed(2));
    if (delta2 < 0.2) {
      return { code: '2T', label: '2x Tidak Naik', is2T: true, deltaKg: delta1 };
    }
  }

  return { code: 'T', label: 'Tidak Naik', is2T: false, deltaKg: delta1 };
}

// ============================================================================
// 4. SYNTHETIC DATASET (8 BALITA 0-59 BLN - POSYANDU MELATI RW 04)
// ============================================================================
const SEED_CHILDREN = [
  {
    id: 'c1',
    name: 'Alya Putri Ramadhani',
    sex: 'P',
    dob: '2024-11-10', // 24 bln
    motherName: 'Ibu Siti Aminah',
    phone: '082233791264',
    address: 'RT 01 / RW 04, Gang Melati No. 12'
  },
  {
    id: 'c2',
    name: 'Bima Pratama',
    sex: 'L',
    dob: '2025-05-04', // 18 bln
    motherName: 'Ibu Dewi Lestari',
    phone: '082233791264',
    address: 'RT 02 / RW 04, Jl. Cempaka No. 5'
  },
  {
    id: 'c3',
    name: 'Nadia Azzahra',
    sex: 'P',
    dob: '2023-11-12', // 36 bln
    motherName: 'Ibu Rina Marlina',
    phone: '082233791264',
    address: 'RT 03 / RW 04, Blok B No. 8'
  },
  {
    id: 'c4',
    name: 'Rafi Akbar Maulana',
    sex: 'L',
    dob: '2026-02-02', // 9 bln
    motherName: 'Ibu Nurlaila',
    phone: '082233791264',
    address: 'RT 01 / RW 04, Gang Melati No. 3'
  },
  {
    id: 'c5',
    name: 'Citra Kirana',
    sex: 'P',
    dob: '2025-11-08', // 12 bln
    motherName: 'Ibu Yuniarti',
    phone: '082233791264',
    address: 'RT 04 / RW 04, Jl. Kenanga No. 19'
  },
  {
    id: 'c6',
    name: 'Daffa Alfarizi',
    sex: 'L',
    dob: '2022-11-05', // 48 bln
    motherName: 'Ibu Endang Susanti',
    phone: '082233791264',
    address: 'RT 02 / RW 04, Jl. Cempaka No. 14'
  },
  {
    id: 'c7',
    name: 'Hana Safira',
    sex: 'P',
    dob: '2026-07-10', // 4 bln
    motherName: 'Ibu Fitri Handayani',
    phone: '082233791264',
    address: 'RT 03 / RW 04, Blok A No. 2'
  },
  {
    id: 'c8',
    name: 'Gibran Saputra',
    sex: 'L',
    dob: '2024-05-01', // 30 bln
    motherName: 'Ibu Wulan Sari',
    phone: '082233791264',
    address: 'RT 04 / RW 04, Jl. Kenanga No. 7'
  }
];

const SEED_MEASUREMENTS = [
  // c1: Alya (24 bln P) -> 2T & Sangat Pendek (Stunting Berat) & BB Kurang -> PRIORITAS UTAMA
  { id: 'm1', childId: 'c1', month: '2026-09', weightKg: 8.8, heightCm: 75.2, date: '2026-09-15' },
  { id: 'm2', childId: 'c1', month: '2026-10', weightKg: 8.8, heightCm: 75.4, date: '2026-10-15' },
  { id: 'm3', childId: 'c1', month: '2026-11', weightKg: 8.7, heightCm: 75.5, date: '2026-11-15' },

  // c2: Bima (18 bln L) -> 2T (tidak naik 2 bulan), TB normal -> PERLU KUNJUNGAN
  { id: 'm4', childId: 'c2', month: '2026-09', weightKg: 9.7, heightCm: 79.8, date: '2026-09-15' },
  { id: 'm5', childId: 'c2', month: '2026-10', weightKg: 9.8, heightCm: 80.5, date: '2026-10-15' },
  { id: 'm6', childId: 'c2', month: '2026-11', weightKg: 9.7, heightCm: 81.1, date: '2026-11-15' },

  // c3: Nadia (36 bln P) -> Pendek (Stunting), naik bulan ini, SUDAH DIKUNJUNGI dalam 7 hari
  { id: 'm7', childId: 'c3', month: '2026-09', weightKg: 11.4, heightCm: 85.4, date: '2026-09-15' },
  { id: 'm8', childId: 'c3', month: '2026-10', weightKg: 11.6, heightCm: 86.0, date: '2026-10-15' },
  { id: 'm9', childId: 'c3', month: '2026-11', weightKg: 11.9, heightCm: 86.6, date: '2026-11-15' },

  // c4: Rafi (9 bln L) -> BELUM DITIMBANG di Nov 2026 (Absen)
  { id: 'm10', childId: 'c4', month: '2026-09', weightKg: 8.1, heightCm: 69.2, date: '2026-09-15' },
  { id: 'm11', childId: 'c4', month: '2026-10', weightKg: 8.4, heightCm: 70.6, date: '2026-10-15' },

  // c5: Citra (12 bln P) -> Sehat & Naik (N)
  { id: 'm12', childId: 'c5', month: '2026-09', weightKg: 8.5, heightCm: 71.5, date: '2026-09-15' },
  { id: 'm13', childId: 'c5', month: '2026-10', weightKg: 8.8, heightCm: 72.8, date: '2026-10-15' },
  { id: 'm14', childId: 'c5', month: '2026-11', weightKg: 9.2, heightCm: 74.1, date: '2026-11-15' },

  // c6: Daffa (48 bln L) -> BELUM DITIMBANG di Nov 2026 (Absen)
  { id: 'm15', childId: 'c6', month: '2026-09', weightKg: 15.6, heightCm: 101.2, date: '2026-09-15' },
  { id: 'm16', childId: 'c6', month: '2026-10', weightKg: 15.9, heightCm: 102.0, date: '2026-10-15' },

  // c7: Hana (4 bln P) -> Baru pertama timbang di Nov 2026 (B), Sehat
  { id: 'm17', childId: 'c7', month: '2026-11', weightKg: 6.4, heightCm: 62.0, date: '2026-11-15' },

  // c8: Gibran (30 bln L) -> Tidak naik (T), Pendek (Stunting), sedang Jadwal Ulang kunjungan
  { id: 'm18', childId: 'c8', month: '2026-09', weightKg: 11.4, heightCm: 84.0, date: '2026-09-15' },
  { id: 'm19', childId: 'c8', month: '2026-10', weightKg: 11.8, heightCm: 84.5, date: '2026-10-15' },
  { id: 'm20', childId: 'c8', month: '2026-11', weightKg: 11.8, heightCm: 84.8, date: '2026-11-15' }
];

const SEED_VISITS = [
  {
    id: 'v1',
    childId: 'c3',
    month: '2026-11',
    status: 'completed',
    visitDate: '2026-11-18',
    within7Days: true,
    actions: ['Edukasi PMT', 'Gizi Seimbang & Protein'],
    notes: 'Ibu sudah memahami porsi protein hewani harian (telur & ikan).',
    rescheduleDate: ''
  },
  {
    id: 'v2',
    childId: 'c8',
    month: '2026-11',
    status: 'reschedule',
    visitDate: '2026-11-19',
    within7Days: true,
    actions: ['Rumah Sedang Kosong'],
    notes: 'Ibu sedang ke pasar, janji temu ulang besok pagi.',
    rescheduleDate: addDaysISO(1)
  }
];

/** Compute full growth & follow-up status for one child in a selected month */
function evaluateChildForMonth(child, measurements, visits, selectedMonth) {
  const childMeas = measurements
    .filter((m) => m.childId === child.id)
    .sort((a, b) => a.month.localeCompare(b.month));

  const currentMeas = childMeas.find((m) => m.month === selectedMonth) || null;
  const latestMeas = childMeas.length > 0 ? childMeas[childMeas.length - 1] : null;
  const ageMonths = computeAgeMonths(child.dob, selectedMonth);

  const who = currentMeas
    ? evaluateWHO(child.sex, ageMonths, currentMeas.weightKg, currentMeas.heightCm)
    : latestMeas
      ? evaluateWHO(
          child.sex,
          computeAgeMonths(child.dob, latestMeas.month),
          latestMeas.weightKg,
          latestMeas.heightCm
        )
      : null;

  const trend = evaluateTrend(childMeas, selectedMonth);

  const flags = [];
  let priorityScore = 0;

  if (trend.is2T) {
    flags.push({ code: '2T', label: '2T (2 Bln Tidak Naik)', tone: 'danger' });
    priorityScore += 50;
  } else if (trend.code === 'T') {
    flags.push({ code: 'T', label: 'BB Tidak Naik (T)', tone: 'warning' });
    priorityScore += 20;
  }

  if (currentMeas && who?.isStuntingRisk) {
    flags.push({
      code: 'STUNTING',
      label: who.lhfaZ < -3 ? `TB/U Sangat Pendek (${who.lhfaZ} SD)` : `TB/U Pendek (${who.lhfaZ} SD)`,
      tone: who.lhfaZ < -3 ? 'danger' : 'warning'
    });
    priorityScore += who.lhfaZ < -3 ? 45 : 30;
  }

  if (currentMeas && who?.isUnderweight) {
    flags.push({
      code: 'BB_KURANG',
      label: `${who.bbuLabel} (${who.wfaZ} SD)`,
      tone: who.wfaZ < -3 ? 'danger' : 'warning'
    });
    priorityScore += who.wfaZ < -3 ? 40 : 25;
  }

  if (!currentMeas) {
    flags.push({ code: 'ABSEN', label: 'Tidak Hadir (Absen)', tone: 'amber' });
    priorityScore += 15;
  }

  const homeVisit =
    visits.find((v) => v.childId === child.id && v.month === selectedMonth) || null;

  const needsFollowUp = flags.length > 0;
  const isResolved = homeVisit?.status === 'completed' || homeVisit?.status === 'refer';
  const isReferred = homeVisit?.status === 'refer';
  const isRescheduled = homeVisit?.status === 'reschedule';

  return {
    child,
    ageMonths,
    childMeas,
    currentMeas,
    latestMeas,
    who,
    trend,
    flags,
    priorityScore,
    needsFollowUp,
    homeVisit,
    isResolved,
    isReferred,
    isRescheduled
  };
}

// ============================================================================
// 5. REUSABLE UI FEEDBACK & VISUALIZATION COMPONENTS (NO ALERT / CONFIRM)
// ============================================================================

function ToastBanner({ toast, onClose }) {
  if (!toast) return null;
  const tones = {
    success: 'bg-emerald-900 text-white border-emerald-700',
    warning: 'bg-amber-900 text-white border-amber-700',
    error: 'bg-rose-900 text-white border-rose-700',
    info: 'bg-slate-900 text-white border-slate-700'
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 inset-x-3 sm:left-auto sm:right-5 sm:max-w-md z-[70] pointer-events-none no-print"
    >
      <div
        className={`pointer-events-auto rounded-2xl border shadow-xl px-4 py-3 flex items-start gap-3 ${
          tones[toast.tone] || tones.info
        }`}
      >
        <div className="shrink-0 mt-0.5">
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-300" />
          ) : toast.tone === 'warning' ? (
            <AlertTriangle className="w-5 h-5 text-amber-300" />
          ) : toast.tone === 'error' ? (
            <AlertTriangle className="w-5 h-5 text-rose-300" />
          ) : (
            <Info className="w-5 h-5 text-sky-300" />
          )}
        </div>
        <div className="flex-1 min-w-0 text-xs sm:text-sm font-semibold leading-snug">
          <div>{toast.message}</div>
          {toast.action && (
            <button
              type="button"
              onClick={toast.action.onClick}
              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-extrabold text-xs transition"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{toast.action.label}</span>
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup notifikasi"
          className="shrink-0 w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Lanjutkan',
  confirmTone = 'primary',
  onConfirm,
  onCancel
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[75] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4 no-print"
    >
      <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4">
        <div className="space-y-1.5">
          <h3 className="text-lg font-extrabold text-slate-900">{title}</h3>
          <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-sm transition"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[48px] px-4 rounded-2xl font-extrabold text-sm text-white transition ${
              confirmTone === 'danger'
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-teal-700 hover:bg-teal-800'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Interactive SVG Growth Chart against WHO 2006 Median & -2 SD curves */
function GrowthChartSVG({ sex, dob, measurements, livePoint, metric = 'weight' }) {
  const table =
    metric === 'weight'
      ? sex === 'L'
        ? WHO_WFA_BOYS
        : WHO_WFA_GIRLS
      : sex === 'L'
        ? WHO_LHFA_BOYS
        : WHO_LHFA_GIRLS;

  const points = useMemo(() => {
    const list = measurements.map((m) => ({
      age: computeAgeMonths(dob, m.month),
      val: metric === 'weight' ? m.weightKg : m.heightCm,
      month: m.month,
      isLive: false
    }));
    if (livePoint && Number.isFinite(livePoint.val) && livePoint.val > 0) {
      const idx = list.findIndex((p) => p.month === livePoint.month);
      if (idx >= 0) {
        list[idx] = { ...livePoint, isLive: true };
      } else {
        list.push({ ...livePoint, isLive: true });
      }
    }
    return list.sort((a, b) => a.age - b.age);
  }, [measurements, dob, livePoint, metric]);

  const maxAgePoint = points.length > 0 ? Math.max(...points.map((p) => p.age)) : 24;
  const minAge = Math.max(0, Math.floor((maxAgePoint - 12) / 3) * 3);
  const maxAge = Math.min(60, Math.max(minAge + 12, Math.ceil((maxAgePoint + 3) / 3) * 3));

  const sampleAges = [];
  for (let a = minAge; a <= maxAge; a += 2) {
    sampleAges.push(a);
  }
  if (sampleAges[sampleAges.length - 1] !== maxAge) sampleAges.push(maxAge);

  const curveMedian = sampleAges.map((a) => ({ a, v: valueAtZ(0, interpolateLMS(table, a)) }));
  const curveMinus2 = sampleAges.map((a) => ({ a, v: valueAtZ(-2, interpolateLMS(table, a)) }));
  const curveMinus3 = sampleAges.map((a) => ({ a, v: valueAtZ(-3, interpolateLMS(table, a)) }));

  const allVals = [
    ...curveMedian.map((d) => d.v),
    ...curveMinus3.map((d) => d.v),
    ...points.map((p) => p.val)
  ];
  const yMin = Math.floor(Math.min(...allVals) - (metric === 'weight' ? 1 : 4));
  const yMax = Math.ceil(Math.max(...allVals) + (metric === 'weight' ? 1.5 : 4));

  const W = 360;
  const H = 175;
  const padL = 38;
  const padR = 14;
  const padT = 14;
  const padB = 26;

  const xPos = (age) =>
    padL + ((age - minAge) / Math.max(1, maxAge - minAge)) * (W - padL - padR);
  const yPos = (val) =>
    H - padB - ((val - yMin) / Math.max(1, yMax - yMin)) * (H - padT - padB);

  const toPath = (arr) =>
    arr.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xPos(d.a).toFixed(1)} ${yPos(d.v).toFixed(1)}`).join(' ');

  const childPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(p.age).toFixed(1)} ${yPos(p.val).toFixed(1)}`)
    .join(' ');

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-extrabold text-slate-800">
          Grafik {metric === 'weight' ? 'BB/U (kg)' : 'TB/U (cm)'} vs Standar WHO 2006
        </span>
        <div className="flex items-center gap-2.5 text-[10px] font-bold text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-emerald-500 inline-block" /> Median
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-amber-500 inline-block" /> -2 SD
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-0.5 bg-rose-500 inline-block" /> -3 SD
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={`Grafik pertumbuhan ${metric === 'weight' ? 'berat badan' : 'tinggi badan'} menurut usia`}
      >
        {/* Horizontal Gridlines */}
        {[0, 0.33, 0.66, 1].map((t) => {
          const val = yMin + t * (yMax - yMin);
          const y = yPos(val);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#64748B" fontWeight="600">
                {val.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* WHO Reference Curves */}
        <path d={toPath(curveMedian)} fill="none" stroke="#10B981" strokeWidth="1.8" strokeDasharray="4 3" />
        <path d={toPath(curveMinus2)} fill="none" stroke="#F59E0B" strokeWidth="1.8" strokeDasharray="4 3" />
        <path d={toPath(curveMinus3)} fill="none" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="2 3" />

        {/* Child Growth Path */}
        {points.length > 1 && (
          <path d={childPath} fill="none" stroke="#0F766E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        )}

        {/* Child Data Points */}
        {points.map((p) => (
          <g key={p.month}>
            <circle
              cx={xPos(p.age)}
              cy={yPos(p.val)}
              r={p.isLive ? 5.5 : 4}
              fill={p.isLive ? '#0F766E' : '#FFFFFF'}
              stroke="#0F766E"
              strokeWidth="2.5"
            />
            <text
              x={xPos(p.age)}
              y={yPos(p.val) - 8}
              textAnchor="middle"
              fontSize="9"
              fill="#0F172A"
              fontWeight="700"
            >
              {formatDecimalID(p.val, 1)}
            </text>
          </g>
        ))}

        {/* X Axis Age Labels */}
        {[minAge, Math.round((minAge + maxAge) / 2), maxAge].map((a) => (
          <text
            key={a}
            x={xPos(a)}
            y={H - 6}
            textAnchor="middle"
            fontSize="9"
            fill="#64748B"
            fontWeight="700"
          >
            {a} bln
          </text>
        ))}
      </svg>
    </div>
  );
}

/** Contextual Kamus Singkat WHO & Kode Posyandu Drawer */
function WHOLegendDrawer({ open, onClose, embedSafe = false }) {
  if (!open) return null;
  const items = [
    {
      code: 'N',
      title: 'Naik',
      tone: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      desc: 'Berat badan naik memadai dibanding bulan lalu (>= 0,2 kg). Pertahankan pola makan & ASI/MPASI.'
    },
    {
      code: 'T',
      title: 'Tidak Naik (1 Bulan)',
      tone: 'bg-amber-100 text-amber-900 border-amber-200',
      desc: 'Berat badan tetap, turun, atau naik kurang dari target bulan ini. Beri konseling gizi.'
    },
    {
      code: '2T',
      title: '2x Berturut Tidak Naik',
      tone: 'bg-rose-600 text-white border-rose-700',
      desc: 'Tanda bahaya dini! Wajib masuk daftar kunjungan rumah prioritas dan konfirmasi ke Bidan Desa.'
    },
    {
      code: 'B',
      title: 'Baru Pertama Timbang',
      tone: 'bg-sky-100 text-sky-900 border-sky-200',
      desc: 'Balita baru pertama kali tercatat di KaderTrack sehingga belum memiliki data bulan sebelumnya.'
    },
    {
      code: 'TB/U < -2 SD',
      title: 'Pendek / Risiko Stunting',
      tone: 'bg-rose-100 text-rose-900 border-rose-200',
      desc: 'Tinggi badan berada di bawah -2 SD standar WHO 2006 (Sangat Pendek jika < -3 SD). Perlu tindak lanjut & rujukan.'
    },
    {
      code: 'BB/U < -2 SD',
      title: 'Berat Badan Kurang',
      tone: 'bg-amber-100 text-amber-900 border-amber-200',
      desc: 'Berat badan menurut umur di bawah -2 SD WHO 2006 (Sangat Kurang jika < -3 SD).'
    },
    {
      code: 'SKDN',
      title: 'S • K • D • N (Rekap Bidan)',
      tone: 'bg-slate-100 text-slate-900 border-slate-200',
      desc: 'S = Semua balita terdaftar, K = Punya KMS/KIA, D = Ditimbang bulan ini, N = Naik berat badan.'
    }
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kamus Singkat WHO dan Kode Posyandu"
      className={`fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 no-print ${
        embedSafe ? 'pb-[84px] sm:pb-4 px-2 sm:px-4' : ''
      }`}
    >
      <div
        className={`bg-white w-full sm:max-w-lg flex flex-col shadow-2xl overflow-hidden ${
          embedSafe
            ? 'rounded-3xl modal-max-svh-embed'
            : 'rounded-t-3xl sm:rounded-3xl modal-max-svh'
        }`}
      >
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Kamus Singkat WHO & Posyandu</h3>
              <p className="text-xs text-slate-500">Acuan cepat membaca status gizi & tren</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
            aria-label="Tutup kamus"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3">
          {items.map((item) => (
            <div key={item.code} className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/70 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${item.tone}`}>
                  {item.code}
                </span>
                <span className="text-sm font-extrabold text-slate-900">{item.title}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        <div
          className="shrink-0 px-5 pt-3 border-t border-slate-200 bg-white"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm transition"
          >
            Mengerti, Tutup Kamus
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 6. INTERACTIVE 4-STEP ONBOARDING TOUR MODAL (MOBILE & DESKTOP)
// ============================================================================
function OnboardingModal({ open, onClose, embedSafe = false }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  if (!open) return null;

  const slides = [
    {
      badge: 'Langkah 1 dari 4 • Gambaran Umum',
      icon: HeartHandshake,
      iconBg: 'bg-teal-700 text-white',
      title: 'Selamat Datang di KaderTrack',
      subtitle: 'Asisten tindak lanjut pertumbuhan balita untuk kader Posyandu (0-59 bulan).',
      points: [
        'Melengkapi aplikasi ASIK Kemenkes dengan daftar kunjungan rumah di hari yang sama.',
        'Dirancang minim ketik dengan tombol besar agar nyaman di HP maupun laptop.',
        'Di HP, ketuk tombol "Menu Atas" di pojok kanan atas kapan saja bila ingin menu berada di atas layar.'
      ]
    },
    {
      badge: 'Langkah 2 dari 4 • Penimbangan & WHO',
      icon: Scale,
      iconBg: 'bg-sky-700 text-white',
      title: 'Input Berat & Tinggi Super Cepat',
      subtitle: 'Hitung Z-Score WHO 2006 (BB/U & TB/U) dan tren N / T / 2T seketika.',
      points: [
        'Gunakan tombol stepper (-0,5 / -0,1 / +0,1 / +0,5 kg) atau ketik koma/titik secara langsung.',
        'Sistem otomatis menandai balita 2T (2 bulan tidak naik) atau berisiko Stunting (< -2 SD).',
        'Grafik pertumbuhan terhadap garis Median dan -2 SD langsung diperbarui real-time.'
      ]
    },
    {
      badge: 'Langkah 3 dari 4 • 3 Level Kunjungan Rumah',
      icon: ClipboardList,
      iconBg: 'bg-amber-600 text-white',
      title: 'Tindak Lanjut Terarah dengan 3 Level Status',
      subtitle: 'Setiap status kunjungan memiliki warna, ikon, dan konsekuensi aksi yang jelas.',
      points: [
        'Hijau (Tuntas): Edukasi diterima, selesai bulan ini dan masuk metrik SLA <= 7 hari.',
        'Oranye (Jadwal Ulang): Rumah kosong/belum bertemu, tetap di antrean aktif dengan pengingat tanggal.',
        'Merah (Rujuk Bidan): Eskalasi langsung ke Daftar Rujukan Prioritas + tombol kirim WhatsApp Bidan.'
      ]
    },
    {
      badge: 'Langkah 4 dari 4 • Offline & Rekap Bidan',
      icon: Cloud,
      iconBg: 'bg-emerald-700 text-white',
      title: 'Tetap Jalan Offline & Rekap 1-Ketuk',
      subtitle: 'Tidak perlu menyalin buku register berkali-kali ke laporan bulanan Puskesmas.',
      points: [
        'Coba tombol "Simulasi Offline" di bilah atas - semua data aman tersimpan lokal lalu sinkron otomatis saat online.',
        'Buka tab Rekap untuk melihat SKDN, progres tindak lanjut 7 hari, dan daftar rujukan prioritas.',
        'Ekspor laporan instan lewat Salin WhatsApp, Unduh CSV (Excel), atau Cetak PDF.'
      ]
    }
  ];

  const current = slides[step];
  const Icon = current.icon;
  const isLast = step === slides.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Panduan Interaktif KaderTrack"
      className={`fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 no-print ${
        embedSafe ? 'pb-[84px] sm:pb-4 px-2 sm:px-4' : ''
      }`}
    >
      <div
        className={`bg-white w-full sm:max-w-xl flex flex-col shadow-2xl overflow-hidden ${
          embedSafe
            ? 'rounded-3xl modal-max-svh-embed'
            : 'rounded-t-3xl sm:rounded-3xl modal-max-svh'
        }`}
      >
        {/* Sticky Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-extrabold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{current.badge}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3 rounded-xl text-xs font-extrabold text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
          >
            Lewati
          </button>
        </div>

        {/* Scrollable Step Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-4">
            <div className={`w-14 h-14 rounded-2xl shrink-0 flex items-center justify-center shadow-md ${current.iconBg}`}>
              <Icon className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-slate-900 leading-tight">{current.title}</h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{current.subtitle}</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {current.points.map((pt, i) => (
              <div
                key={i}
                className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80"
              >
                <div className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </div>
                <p className="text-xs sm:text-sm font-medium text-slate-800 leading-relaxed">{pt}</p>
              </div>
            ))}
          </div>

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-2 pt-1">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStep(idx)}
                aria-label={`Buka langkah ${idx + 1}`}
                className={`h-2.5 rounded-full transition-all ${
                  idx === step ? 'w-8 bg-teal-700' : 'w-2.5 bg-slate-200 hover:bg-slate-300'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Sticky Footer */}
        <div
          className="shrink-0 px-5 pt-3 border-t border-slate-200 bg-white flex items-center gap-2.5"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="min-h-[50px] px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-sm inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => (isLast ? onClose() : setStep((s) => s + 1))}
            className="flex-1 min-h-[50px] px-5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-md shadow-teal-700/20 transition"
          >
            <span>{isLast ? 'Mulai Gunakan KaderTrack' : 'Lanjut'}</span>
            {isLast ? <Check className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 7. QUICK-START MISSION CHECKLIST (GOAL-GRADIENT + ZEIGARNIK EFFECT)
// ============================================================================
function QuickMissionCard({
  missions,
  onToggleCollapse,
  onDismiss,
  onStartWeighing,
  onOpenFollowUp,
  onOpenRekap
}) {
  if (missions.dismissed) return null;

  const items = [
    {
      id: 'weighed',
      done: missions.weighed,
      title: '1. Catat 1 penimbangan & cek WHO',
      cta: 'Timbang Sekarang',
      onAction: onStartWeighing
    },
    {
      id: 'visited',
      done: missions.visited,
      title: '2. Catat 1 hasil kunjungan rumah',
      cta: 'Buka Tindak Lanjut',
      onAction: onOpenFollowUp
    },
    {
      id: 'testedReportOrOffline',
      done: missions.testedReportOrOffline,
      title: '3. Uji Mode Offline atau Rekap Bidan',
      cta: 'Lihat Rekap',
      onAction: onOpenRekap
    }
  ];

  const completedCount = items.filter((i) => i.done).length;
  const pct = Math.round((completedCount / items.length) * 100);
  const allDone = completedCount === items.length;

  return (
    <section
      aria-label="Misi Coba Cepat"
      className={`rounded-3xl border-2 p-4 sm:p-5 transition ${
        allDone
          ? 'bg-emerald-50/80 border-emerald-300'
          : 'bg-white border-teal-200 shadow-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-11 h-11 rounded-2xl shrink-0 flex items-center justify-center ${
              allDone ? 'bg-emerald-600 text-white' : 'bg-teal-700 text-white'
            }`}
          >
            {allDone ? <Award className="w-6 h-6" /> : <ListChecks className="w-6 h-6" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-extrabold text-slate-900">Misi Coba Cepat</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                  allDone
                    ? 'bg-emerald-600 text-white'
                    : 'bg-teal-100 text-teal-900'
                }`}
              >
                {completedCount}/3 Selesai
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              {allDone
                ? 'Hebat! Anda sudah mencoba seluruh alur inti KaderTrack dari penimbangan hingga rekap Bidan.'
                : 'Coba 3 langkah inti Posyandu agar langsung paham cara kerjanya.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={missions.collapsed ? 'Tampilkan misi' : 'Ciutkan misi'}
            className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            {missions.collapsed ? <ChevronDown className="w-5 h-5" /> : <ChevronUp className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup kartu misi"
            className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-500 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-3 w-full h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            allDone ? 'bg-emerald-600' : 'bg-teal-600'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {!missions.collapsed && (
        <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {items.map((m) => (
            <div
              key={m.id}
              className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                m.done
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-slate-50/70 border-slate-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {m.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Sparkles className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                )}
                <span
                  className={`text-xs font-extrabold leading-snug ${
                    m.done ? 'text-emerald-900 line-through decoration-emerald-500/60' : 'text-slate-900'
                  }`}
                >
                  {m.title}
                </span>
              </div>

              <button
                type="button"
                onClick={m.onAction}
                className={`w-full min-h-[42px] px-3 rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition ${
                  m.done
                    ? 'bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                    : 'bg-teal-700 hover:bg-teal-800 text-white'
                }`}
              >
                <span>{m.done ? 'Ulangi' : m.cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 8. SIGN-IN SCREEN (1-TAP DEMO + OPTIONAL EMAIL LOGIN + PANDUAN)
// ============================================================================
function SignInScreen({ onQuickDemo, onEmailLogin, onOpenGuide, embedSafe = false }) {
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [cadreName, setCadreName] = useState('Ibu Kartini');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      setError('Mohon masukkan email valid dan kata sandi minimal 6 karakter.');
      return;
    }
    onEmailLogin(cadreName.trim() || 'Kader Posyandu', email.trim());
  };

  return (
    <div
      className={`app-frame-svh w-full overflow-y-auto bg-gradient-to-b from-teal-700 via-teal-600 to-slate-100 flex items-start sm:items-center justify-center p-4 ${
        embedSafe ? 'pb-28 sm:pb-8' : 'pb-10'
      }`}
    >
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-teal-100 overflow-hidden my-auto">
        <div className="bg-teal-700 px-6 pt-7 pb-6 text-white text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/15 border border-white/25 mb-3.5">
            <HeartHandshake className="w-9 h-9 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">KaderTrack</h1>
          <p className="text-teal-50 text-sm font-medium mt-1">
            Asisten Tindak Lanjut Pertumbuhan Balita untuk Kader Posyandu
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-900/40 text-xs font-semibold text-teal-50">
            <ShieldCheck className="w-4 h-4" />
            <span>Standar WHO 2006 • Offline-First • Rekap Bidan</span>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-teal-800">
              Akses Cepat Uji Coba & Evaluasi
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Langsung coba aplikasi dengan <strong>8 data sintetis balita (0-59 bln)</strong> lengkap dengan panduan interaktif untuk <strong>Posyandu Melati RW 04</strong>.
            </p>
            <button
              type="button"
              onClick={onQuickDemo}
              className="w-full min-h-[54px] px-5 py-3.5 rounded-2xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] text-white font-extrabold text-base shadow-lg shadow-teal-700/25 flex items-center justify-center gap-2.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              <Baby className="w-5 h-5" />
              <span>Masuk Demo - Posyandu Melati RW 04</span>
            </button>

            <button
              type="button"
              onClick={onOpenGuide}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-white hover:bg-teal-100/60 border-2 border-teal-200 text-teal-800 font-extrabold text-sm flex items-center justify-center gap-2 transition"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Lihat Panduan</span>
            </button>
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={() => setShowEmailForm((v) => !v)}
              className="min-h-[44px] px-4 text-sm font-bold text-teal-700 hover:text-teal-900 hover:bg-teal-50 rounded-xl transition"
            >
              {showEmailForm ? 'Sembunyikan Login Email Kader' : 'Atau Masuk dengan Email Kader'}
            </button>
          </div>

          {showEmailForm && (
            <form onSubmit={handleSubmit} className="space-y-3 pt-1 border-t border-slate-100">
              <div>
                <label htmlFor="cadre-name" className="block text-xs font-extrabold text-slate-700 mb-1">
                  Nama Kader
                </label>
                <input
                  id="cadre-name"
                  type="text"
                  value={cadreName}
                  onChange={(e) => setCadreName(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border-2 border-slate-200 focus:border-teal-600 text-base outline-none"
                  placeholder="Contoh: Ibu Kartini"
                />
              </div>
              <div>
                <label htmlFor="cadre-email" className="block text-xs font-extrabold text-slate-700 mb-1">
                  Email Kader
                </label>
                <input
                  id="cadre-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                  }}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border-2 border-slate-200 focus:border-teal-600 text-base outline-none"
                  placeholder="kader@melati-rw04.id"
                />
              </div>
              <div>
                <label htmlFor="cadre-pass" className="block text-xs font-extrabold text-slate-700 mb-1">
                  Kata Sandi
                </label>
                <input
                  id="cadre-pass"
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border-2 border-slate-200 focus:border-teal-600 text-base outline-none"
                  placeholder="Minimal 6 karakter"
                />
              </div>
              {error && (
                <p className="text-xs font-bold text-rose-700 flex items-center gap-1">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
                </p>
              )}
              <button
                type="submit"
                className="w-full min-h-[50px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm transition"
              >
                Masuk sebagai Kader
              </button>
            </form>
          )}

          <p className="text-[11px] text-center text-slate-500 leading-relaxed pt-1">
            Dikembangkan oleh <strong>Sok Sibuk Tim</strong> (GDG ITB Hackathon - Case 2).
            Data balita pada mode ini adalah data sintetis untuk uji coba.
          </p>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 9. REGISTER NEW CHILD MODAL (STICKY HEADER & FOOTER, EMBED-SAFE, 16px INPUTS)
// ============================================================================
function RegisterChildModal({ open, selectedMonth, onClose, onSave, embedSafe = false }) {
  const [name, setName] = useState('');
  const [sex, setSex] = useState('P');
  const [dob, setDob] = useState('2025-06-15');
  const [motherName, setMotherName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('RT 01 / RW 04');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setSex('P');
      setDob('2025-06-15');
      setMotherName('');
      setPhone('');
      setAddress('RT 01 / RW 04');
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const previewAge = computeAgeMonths(dob, selectedMonth);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Nama lengkap balita wajib diisi.');
      return;
    }
    if (!motherName.trim()) {
      setError('Nama ibu / wali wajib diisi.');
      return;
    }
    if (previewAge < 0 || previewAge > 59) {
      setError('Usia balita harus berada di rentang 0 hingga 59 bulan.');
      return;
    }
    onSave({
      id: `c_${Date.now()}`,
      name: name.trim(),
      sex,
      dob,
      motherName: motherName.trim(),
      phone: phone.trim() || '081200000000',
      address: address.trim() || 'RW 04'
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Daftar Balita Baru"
      className={`fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 no-print ${
        embedSafe ? 'pb-[84px] sm:pb-4 px-2 sm:px-4' : ''
      }`}
    >
      <form
        onSubmit={handleSubmit}
        className={`bg-white w-full sm:max-w-lg flex flex-col shadow-2xl overflow-hidden ${
          embedSafe
            ? 'rounded-3xl modal-max-svh-embed'
            : 'rounded-t-3xl sm:rounded-3xl modal-max-svh'
        }`}
      >
        <div className="shrink-0 bg-white border-b border-slate-100 px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center">
              <Baby className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Daftar Balita Baru</h3>
              <p className="text-xs text-slate-500">Usia 0-59 bulan • Posyandu Melati RW 04</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form pendaftaran"
            className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <div>
            <label htmlFor="new-child-name" className="block text-xs font-extrabold text-slate-800 mb-1.5">
              Nama Lengkap Balita *
            </label>
            <input
              id="new-child-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Contoh: Rayyan Malik"
              className="w-full min-h-[48px] px-3.5 rounded-xl border-2 border-slate-200 focus:border-teal-600 text-base outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-extrabold text-slate-800 mb-1.5">Jenis Kelamin *</span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { v: 'L', label: 'Laki-laki' },
                  { v: 'P', label: 'Perempuan' }
                ].map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setSex(opt.v)}
                    className={`min-h-[48px] rounded-xl border-2 font-extrabold text-xs transition ${
                      sex === opt.v
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="new-child-dob" className="block text-xs font-extrabold text-slate-800 mb-1.5">
                Tanggal Lahir *
              </label>
              <input
                id="new-child-dob"
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border-2 border-slate-200 focus:border-teal-600 text-base outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-2.5 text-xs font-bold text-teal-900 flex items-center justify-between">
            <span>Estimasi Usia ({getMonthLabel(selectedMonth)})</span>
            <span className="px-2.5 py-0.5 rounded-lg bg-teal-700 text-white font-extrabold">
              {previewAge} bulan
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-mother-name" className="block text-xs font-extrabold text-slate-800 mb-1.5">
                Nama Ibu / Wali *
              </label>
              <input
                id="new-mother-name"
                type="text"
                value={motherName}
                onChange={(e) => {
                  setMotherName(e.target.value);
                  setError('');
                }}
                placeholder="Contoh: Ibu Rahma"
                className="w-full min-h-[48px] px-3.5 rounded-xl border-2 border-slate-200 focus:border-teal-600 text-base outline-none"
              />
            </div>
            <div>
              <label htmlFor="new-phone" className="block text-xs font-extrabold text-slate-800 mb-1.5">
                No. WhatsApp Ibu
              </label>
              <input
                id="new-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full min-h-[48px] px-3.5 rounded-xl border-2 border-slate-200 focus:border-teal-600 text-base outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="new-address" className="block text-xs font-extrabold text-slate-800 mb-1.5">
              Alamat / RT-RW
            </label>
            <input
              id="new-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="RT 01 / RW 04, Gang Melati"
              className="w-full min-h-[48px] px-3.5 rounded-xl border-2 border-slate-200 focus:border-teal-600 text-base outline-none"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div
          className="shrink-0 px-5 pt-3 border-t border-slate-200 bg-white flex items-center gap-2.5"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[50px] px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-sm"
          >
            Batal
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[50px] px-5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md shadow-teal-700/20"
          >
            <Plus className="w-4 h-4" />
            <span>Simpan & Lanjut Timbang</span>
          </button>
        </div>
      </form>
    </div>
  );
}

// ============================================================================
// 10. CHILD DETAIL & LIVE MEASUREMENT DRAWER (POSTEL'S LAW + DOHERTY THRESHOLD)
// ============================================================================
function ChildDetailDrawer({
  child,
  selectedMonth,
  allMeasurements,
  onClose,
  onSaveMeasurement,
  onOpenLegend,
  embedSafe = false
}) {
  const childMeasurements = useMemo(
    () =>
      allMeasurements
        .filter((m) => m.childId === child.id)
        .sort((a, b) => a.month.localeCompare(b.month)),
    [allMeasurements, child.id]
  );

  const existingThisMonth = childMeasurements.find((m) => m.month === selectedMonth);
  const lastKnown = childMeasurements[childMeasurements.length - 1];
  const ageMonths = computeAgeMonths(child.dob, selectedMonth);

  const defaultWeight = existingThisMonth?.weightKg ?? lastKnown?.weightKg ?? 8.5;
  const defaultHeight = existingThisMonth?.heightCm ?? lastKnown?.heightCm ?? 75.0;

  const [weightInput, setWeightInput] = useState(formatDecimalID(defaultWeight, 1));
  const [heightInput, setHeightInput] = useState(formatDecimalID(defaultHeight, 1));
  const [chartMetric, setChartMetric] = useState('weight');

  useEffect(() => {
    setWeightInput(formatDecimalID(defaultWeight, 1));
    setHeightInput(formatDecimalID(defaultHeight, 1));
  }, [child.id, selectedMonth, defaultWeight, defaultHeight]);

  const parsedW = parseLocaleNumber(weightInput);
  const parsedH = parseLocaleNumber(heightInput);

  const weightError =
    !Number.isFinite(parsedW) || parsedW < 1.5 || parsedW > 35
      ? 'Masukkan berat badan valid antara 1,5 hingga 35 kg.'
      : '';

  const heightError =
    !Number.isFinite(parsedH) || parsedH < 40 || parsedH > 130
      ? 'Masukkan tinggi badan valid antara 40 hingga 130 cm.'
      : '';

  const canSave = !weightError && !heightError;

  const liveWHO = useMemo(() => {
    if (!canSave) return null;
    return evaluateWHO(child.sex, ageMonths, parsedW, parsedH);
  }, [canSave, child.sex, ageMonths, parsedW, parsedH]);

  const liveTrend = useMemo(() => {
    if (!canSave) return null;
    return evaluateTrend(childMeasurements, selectedMonth, parsedW);
  }, [canSave, childMeasurements, selectedMonth, parsedW]);

  const adjustDecimal = (setter, currentStr, delta, min, max) => {
    const num = parseLocaleNumber(currentStr);
    const base = Number.isFinite(num) ? num : min;
    const next = Math.max(min, Math.min(max, Math.round((base + delta) * 10) / 10));
    setter(formatDecimalID(next, 1));
  };

  const handleSave = () => {
    if (!canSave) return;
    onSaveMeasurement({
      childId: child.id,
      month: selectedMonth,
      weightKg: Number(parsedW.toFixed(1)),
      heightCm: Number(parsedH.toFixed(1)),
      date: new Date().toISOString().slice(0, 10)
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detail dan Penimbangan ${child.name}`}
      className={`fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center sm:justify-end no-print ${
        embedSafe ? 'pb-[84px] sm:pb-0 px-2 sm:px-0' : ''
      }`}
    >
      <div
        className={`bg-slate-50 w-full sm:max-w-xl sm:h-full sm:max-h-none shadow-2xl flex flex-col overflow-hidden ${
          embedSafe
            ? 'rounded-3xl sm:rounded-none modal-max-svh-embed'
            : 'rounded-t-3xl sm:rounded-none modal-max-svh'
        }`}
      >
        {/* Sticky Header */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-extrabold text-slate-900 truncate">{child.name}</h3>
              <span className="px-2 py-0.5 rounded-md bg-teal-100 text-teal-900 text-xs font-extrabold shrink-0">
                {ageMonths} bln • {child.sex}
              </span>
            </div>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {child.motherName} • {child.address}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel timbang"
            className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700">
                Input Sesi {getMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={onOpenLegend}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-teal-700 hover:underline"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Arti Kode WHO</span>
              </button>
            </div>

            {/* Weight Stepper (-0.5, -0.1, +0.1, +0.5 kg) */}
            <div>
              <label htmlFor="weight-input" className="flex items-center gap-1.5 text-sm font-extrabold text-slate-800 mb-2">
                <Scale className="w-4 h-4 text-teal-700" /> Berat Badan (kg)
              </label>
              <div className="relative mb-2.5">
                <input
                  id="weight-input"
                  type="text"
                  inputMode="decimal"
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  placeholder="Contoh: 9,8"
                  className={`w-full h-14 text-center text-2xl font-extrabold text-slate-900 rounded-2xl border-2 outline-none ${
                    weightError ? 'border-rose-500 bg-rose-50/40' : 'border-slate-200 focus:border-teal-600'
                  }`}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  kg
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { delta: -0.5, label: '-0,5', tone: 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200' },
                  { delta: -0.1, label: '-0,1', tone: 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200' },
                  { delta: 0.1, label: '+0,1', tone: 'bg-teal-50 hover:bg-teal-100 text-teal-900 border-teal-200' },
                  { delta: 0.5, label: '+0,5', tone: 'bg-teal-50 hover:bg-teal-100 text-teal-900 border-teal-200' }
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => adjustDecimal(setWeightInput, weightInput, btn.delta, 1.5, 35)}
                    className={`min-h-[48px] rounded-xl border-2 font-extrabold text-sm active:scale-95 transition ${btn.tone}`}
                    aria-label={`Ubah berat ${btn.label} kg`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
              {weightError && (
                <p className="mt-1.5 text-xs font-bold text-rose-700 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {weightError}
                </p>
              )}
            </div>

            {/* Height Stepper (-1, -0.5, +0.5, +1 cm) */}
            <div>
              <label htmlFor="height-input" className="flex items-center gap-1.5 text-sm font-extrabold text-slate-800 mb-2">
                <Ruler className="w-4 h-4 text-teal-700" /> Tinggi / Panjang Badan (cm)
              </label>
              <div className="relative mb-2.5">
                <input
                  id="height-input"
                  type="text"
                  inputMode="decimal"
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  placeholder="Contoh: 78,5"
                  className={`w-full h-14 text-center text-2xl font-extrabold text-slate-900 rounded-2xl border-2 outline-none ${
                    heightError ? 'border-rose-500 bg-rose-50/40' : 'border-slate-200 focus:border-teal-600'
                  }`}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  cm
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { delta: -1, label: '-1', tone: 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200' },
                  { delta: -0.5, label: '-0,5', tone: 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-200' },
                  { delta: 0.5, label: '+0,5', tone: 'bg-teal-50 hover:bg-teal-100 text-teal-900 border-teal-200' },
                  { delta: 1, label: '+1', tone: 'bg-teal-50 hover:bg-teal-100 text-teal-900 border-teal-200' }
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => adjustDecimal(setHeightInput, heightInput, btn.delta, 40, 130)}
                    className={`min-h-[48px] rounded-xl border-2 font-extrabold text-sm active:scale-95 transition ${btn.tone}`}
                    aria-label={`Ubah tinggi ${btn.label} cm`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
              {heightError && (
                <p className="mt-1.5 text-xs font-bold text-rose-700 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {heightError}
                </p>
              )}
            </div>

            {/* Instant Live WHO 2006 Preview */}
            {liveWHO && liveTrend && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-700">Evaluasi Instan WHO 2006</span>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                      liveTrend.is2T
                        ? 'bg-rose-600 text-white'
                        : liveTrend.code === 'T'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    Tren: {liveTrend.code} ({liveTrend.label})
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div
                    className={`rounded-xl p-3 border text-xs ${
                      liveWHO.bbuLevel === 'danger'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : liveWHO.bbuLevel === 'warning'
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    <div className="font-bold opacity-75">BB/U (Median: {formatDecimalID(liveWHO.wfaMedian, 1)} kg)</div>
                    <div className="font-extrabold text-sm mt-0.5">{liveWHO.bbuLabel}</div>
                    <div className="font-bold mt-0.5">Z-Score: {liveWHO.wfaZ} SD</div>
                  </div>

                  <div
                    className={`rounded-xl p-3 border text-xs ${
                      liveWHO.tbuLevel === 'danger'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : liveWHO.tbuLevel === 'warning'
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    <div className="font-bold opacity-75">TB/U (Median: {formatDecimalID(liveWHO.lhfaMedian, 1)} cm)</div>
                    <div className="font-extrabold text-sm mt-0.5">{liveWHO.tbuLabel}</div>
                    <div className="font-bold mt-0.5">Z-Score: {liveWHO.lhfaZ} SD</div>
                  </div>
                </div>

                {(liveTrend.is2T || liveWHO.isStuntingRisk || liveWHO.isUnderweight) && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-bold text-rose-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      Balita ini akan otomatis masuk <strong>Daftar Tindak Lanjut Kunjungan Rumah</strong> setelah disimpan.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Interactive WHO Chart */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setChartMetric('weight')}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold border transition ${
                  chartMetric === 'weight'
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                Kurva Berat (BB/U)
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('height')}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-extrabold border transition ${
                  chartMetric === 'height'
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                Kurva Tinggi (TB/U)
              </button>
            </div>
            <GrowthChartSVG
              sex={child.sex}
              dob={child.dob}
              measurements={childMeasurements}
              metric={chartMetric}
              livePoint={
                canSave
                  ? {
                      age: ageMonths,
                      val: chartMetric === 'weight' ? parsedW : parsedH,
                      month: selectedMonth
                    }
                  : null
              }
            />
          </div>

          {/* Previous History Table */}
          {childMeasurements.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Riwayat Penimbangan Terakhir
              </h4>
              <div className="divide-y divide-slate-100">
                {[...childMeasurements].reverse().map((m) => (
                  <div key={m.id} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-extrabold text-slate-800">{getMonthLabel(m.month)}</span>
                    <span className="font-bold text-slate-600">
                      BB {formatDecimalID(m.weightKg, 1)} kg • TB {formatDecimalID(m.heightCm, 1)} cm
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div
          className="shrink-0 px-5 pt-3 border-t border-slate-200 bg-white flex items-center gap-2.5"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-sm"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className="flex-1 min-h-[52px] px-5 rounded-2xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md shadow-teal-700/20 transition"
          >
            <Check className="w-5 h-5" />
            <span>Simpan Hasil Penimbangan</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 11. REDESIGNED HOME VISIT MODAL (UI SUGGESTION 1: 3 SEMANTIC STATUS LEVELS)
// ============================================================================
const HOME_VISIT_CHIPS = [
  'Edukasi PMT',
  'Konseling ASI / MPASI',
  'Gizi Seimbang & Protein',
  'Cek Sanitasi & Air Bersih',
  'Penimbangan Ulang',
  'Diberi Surat Rujukan',
  'Rumah Sedang Kosong'
];

const VISIT_STATUS_LEVELS = [
  {
    id: 'completed',
    level: 'Level 1 • Tuntas',
    title: 'Tuntas - Edukasi Diterima',
    consequence: 'Selesai bulan ini',
    desc: 'Ibu memahami saran gizi/PMT. Anak ditandai selesai tindak lanjut & dihitung dalam SLA <= 7 hari.',
    icon: CheckCircle2,
    cardSelected: 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/25',
    cardIdle: 'bg-white border-slate-200 hover:border-emerald-300',
    iconBg: 'bg-emerald-600 text-white',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200'
  },
  {
    id: 'reschedule',
    level: 'Level 2 • Tunda',
    title: 'Belum Bertemu - Jadwal Ulang',
    consequence: 'Tetap di antrean aktif',
    desc: 'Rumah kosong atau ibu sedang bekerja. Anak tetap berada di daftar aktif dengan tanggal kunjungan ulang.',
    icon: CalendarClock,
    cardSelected: 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/25',
    cardIdle: 'bg-white border-slate-200 hover:border-amber-300',
    iconBg: 'bg-amber-500 text-white',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200'
  },
  {
    id: 'refer',
    level: 'Level 3 • Eskalasi',
    title: 'Perlu Rujuk Bidan / Puskesmas',
    consequence: 'Eskalasi ke Bidan',
    desc: 'Anak otomatis masuk Daftar Rujukan Prioritas di Rekap & menampilkan tombol kirim cepat ke WhatsApp Bidan.',
    icon: Stethoscope,
    cardSelected: 'bg-rose-50 border-rose-600 ring-2 ring-rose-500/25',
    cardIdle: 'bg-white border-slate-200 hover:border-rose-300',
    iconBg: 'bg-rose-600 text-white',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-200'
  }
];

function HomeVisitModal({ item, selectedMonth, existingVisit, onClose, onSaveVisit, embedSafe = false }) {
  const [status, setStatus] = useState(existingVisit?.status || 'completed');
  const [rescheduleDate, setRescheduleDate] = useState(
    existingVisit?.rescheduleDate || addDaysISO(1)
  );
  const [actions, setActions] = useState(
    existingVisit?.actions || ['Edukasi PMT']
  );
  const [notes, setNotes] = useState(existingVisit?.notes || '');
  const [includeReweigh, setIncludeReweigh] = useState(false);
  const [reweighW, setReweighW] = useState(
    formatDecimalID(item.currentMeas?.weightKg ?? item.latestMeas?.weightKg ?? 9.0, 1)
  );
  const [reweighH, setReweighH] = useState(
    formatDecimalID(item.currentMeas?.heightCm ?? item.latestMeas?.heightCm ?? 76.0, 1)
  );

  const toggleChip = (chip) => {
    setActions((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]
    );
  };

  const handleSelectStatus = (nextStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'reschedule' && !actions.includes('Rumah Sedang Kosong')) {
      setActions(['Rumah Sedang Kosong']);
    } else if (nextStatus === 'refer' && !actions.includes('Diberi Surat Rujukan')) {
      setActions((prev) =>
        Array.from(new Set([...prev.filter((a) => a !== 'Rumah Sedang Kosong'), 'Diberi Surat Rujukan']))
      );
    } else if (nextStatus === 'completed') {
      setActions((prev) => {
        const cleaned = prev.filter((a) => a !== 'Rumah Sedang Kosong');
        return cleaned.length > 0 ? cleaned : ['Edukasi PMT'];
      });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const wNum = parseLocaleNumber(reweighW);
    const hNum = parseLocaleNumber(reweighH);
    const reweighPayload =
      includeReweigh && Number.isFinite(wNum) && Number.isFinite(hNum) && wNum >= 1.5 && hNum >= 40
        ? { weightKg: Number(wNum.toFixed(1)), heightCm: Number(hNum.toFixed(1)) }
        : null;

    onSaveVisit(
      {
        id: existingVisit?.id || `v_${Date.now()}`,
        childId: item.child.id,
        month: selectedMonth,
        status,
        visitDate: new Date().toISOString().slice(0, 10),
        within7Days: true,
        actions,
        notes: notes.trim(),
        rescheduleDate: status === 'reschedule' ? rescheduleDate : ''
      },
      reweighPayload
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Catat Kunjungan Rumah ${item.child.name}`}
      className={`fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 no-print ${
        embedSafe ? 'pb-[84px] sm:pb-4 px-2 sm:px-4' : ''
      }`}
    >
      <form
        onSubmit={handleSubmit}
        className={`bg-white w-full sm:max-w-xl flex flex-col shadow-2xl overflow-hidden ${
          embedSafe
            ? 'rounded-3xl modal-max-svh-embed'
            : 'rounded-t-3xl sm:rounded-3xl modal-max-svh'
        }`}
      >
        {/* Sticky Header */}
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
          <div className="min-w-0">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
              Catatan Kunjungan Rumah
            </span>
            <h3 className="text-base font-extrabold text-slate-900 truncate">{item.child.name}</h3>
            <p className="text-xs text-slate-500 truncate">
              {item.child.motherName} • {item.child.address}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form kunjungan"
            className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {/* Reason Flags */}
          <div className="flex flex-wrap gap-1.5">
            {item.flags.map((f) => (
              <span
                key={f.code}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border ${
                  f.tone === 'danger'
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}
              >
                {f.label}
              </span>
            ))}
          </div>

          {/* 3-Level Semantic Status Selector (UI Suggestion 1) */}
          <div className="space-y-2.5">
            <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Pilih Status Kunjungan & Konsekuensi Aksi *
            </span>
            <div className="space-y-2.5" role="radiogroup" aria-label="Status Kunjungan">
              {VISIT_STATUS_LEVELS.map((opt) => {
                const Icon = opt.icon;
                const active = status === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleSelectStatus(opt.id)}
                    className={`w-full text-left rounded-2xl border-2 p-3.5 transition flex items-start gap-3 ${
                      active ? opt.cardSelected : opt.cardIdle
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center ${opt.iconBg}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-slate-900">{opt.title}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${opt.badgeClass}`}>
                          {opt.consequence}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conditional Reschedule Quick Picker (Level 2) */}
          {status === 'reschedule' && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-3">
              <div className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-amber-700" />
                <span>Jadwal Kunjungan Ulang</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Besok', date: addDaysISO(1) },
                  { label: '3 Hari Lagi', date: addDaysISO(3) },
                  { label: 'Akhir Pekan', date: addDaysISO(5) }
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setRescheduleDate(q.date)}
                    className={`min-h-[44px] rounded-xl text-xs font-extrabold border-2 transition ${
                      rescheduleDate === q.date
                        ? 'bg-amber-600 border-amber-600 text-white'
                        : 'bg-white border-amber-200 text-amber-950 hover:bg-amber-100/60'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              <input
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                aria-label="Tanggal jadwal ulang kunjungan"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-white border-2 border-amber-200 focus:border-amber-600 text-base font-bold text-slate-900 outline-none"
              />
            </div>
          )}

          {/* Quick-Tap Action Chips (Minimal Typing) */}
          <div className="space-y-2">
            <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Tindakan / Edukasi (Ketuk Cepat)
            </span>
            <div className="flex flex-wrap gap-2">
              {HOME_VISIT_CHIPS.map((chip) => {
                const selected = actions.includes(chip);
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleChip(chip)}
                    className={`min-h-[42px] px-3.5 rounded-xl text-xs font-extrabold border-2 transition ${
                      selected
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Home Re-Weighing */}
          <div className="rounded-2xl border border-slate-200 p-3.5 bg-slate-50/70 space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-teal-700" />
                Catat Penimbangan Ulang di Rumah (Opsional)
              </span>
              <input
                type="checkbox"
                checked={includeReweigh}
                onChange={(e) => setIncludeReweigh(e.target.checked)}
                className="w-5 h-5 accent-teal-700 rounded"
              />
            </label>
            {includeReweigh && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Berat (kg)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={reweighW}
                    onChange={(e) => setReweighW(e.target.value)}
                    className="w-full min-h-[46px] px-3 rounded-xl bg-white border-2 border-slate-200 text-base font-extrabold text-slate-900 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Tinggi (cm)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={reweighH}
                    onChange={(e) => setReweighH(e.target.value)}
                    className="w-full min-h-[46px] px-3 rounded-xl bg-white border-2 border-slate-200 text-base font-extrabold text-slate-900 outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Optional Short Note */}
          <div>
            <label htmlFor="visit-notes" className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1.5">
              Catatan Singkat (Opsional)
            </label>
            <textarea
              id="visit-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Anak baru sembuh demam, nafsu makan mulai membaik..."
              className="w-full p-3.5 rounded-2xl border-2 border-slate-200 focus:border-teal-600 text-base outline-none resize-none"
            />
          </div>
        </div>

        {/* Sticky Footer */}
        <div
          className="shrink-0 px-5 pt-3 border-t border-slate-200 bg-white flex items-center gap-2.5"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[52px] px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-sm"
          >
            Batal
          </button>
          <button
            type="submit"
            className={`flex-1 min-h-[52px] px-5 rounded-2xl text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition ${
              status === 'refer'
                ? 'bg-rose-600 hover:bg-rose-700'
                : status === 'reschedule'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-teal-700 hover:bg-teal-800'
            }`}
          >
            <Check className="w-5 h-5" />
            <span>
              {status === 'refer'
                ? 'Simpan & Eskalasi ke Bidan'
                : status === 'reschedule'
                  ? 'Simpan Jadwal Ulang'
                  : 'Simpan Kunjungan Tuntas'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}

// ============================================================================
// 11B. SETTINGS & ACCOUNT DRAWER (EMBED-SAFE, GOOGLE SITES SAFE MODE, SYNC)
// ============================================================================
function SettingsModal({
  open,
  onClose,
  session,
  isEmbedded,
  embedSafe,
  onToggleEmbedSafe,
  navPosition,
  onToggleNavPosition,
  effectivelyOnline,
  simulateOffline,
  pendingCount,
  lastSyncedAt,
  isSyncing,
  onSyncNow,
  onToggleOffline,
  onOpenOnboarding,
  onOpenLegend,
  onRequestReset,
  onRequestLogout
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan, Panduan, dan Akun Kader"
      className={`fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 no-print ${
        embedSafe ? 'pb-[84px] sm:pb-4 px-2 sm:px-4' : ''
      }`}
    >
      <div
        className={`bg-white w-full sm:max-w-lg flex flex-col shadow-2xl overflow-hidden ${
          embedSafe
            ? 'rounded-3xl modal-max-svh-embed'
            : 'rounded-t-3xl sm:rounded-3xl modal-max-svh'
        }`}
      >
        <div className="shrink-0 px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Pengaturan & Panduan</h3>
              <p className="text-xs text-slate-500">
                {session.name} • {session.posyandu}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
            aria-label="Tutup pengaturan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {/* Google Sites & Mobile Navigation Safe Settings */}
          <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-extrabold text-teal-950">Mode Aman Google Sites</div>
                <p className="text-xs text-teal-900/80 mt-0.5">
                  {isEmbedded
                    ? 'Terdeteksi otomatis berjalan di dalam iframe / Google Sites.'
                    : 'Angkat dock navigasi & modal agar tidak terpotong bar bawah browser.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={embedSafe}
                onClick={onToggleEmbedSafe}
                className={`min-h-[40px] px-3.5 rounded-xl font-extrabold text-xs shrink-0 transition ${
                  embedSafe
                    ? 'bg-teal-700 text-white'
                    : 'bg-white border border-teal-300 text-teal-900'
                }`}
              >
                {embedSafe ? 'Aktif' : 'Nonaktif'}
              </button>
            </div>

            <div className="pt-2.5 border-t border-teal-200/80 flex items-center justify-between gap-2 lg:hidden">
              <div className="text-xs font-bold text-teal-950">
                Posisi Menu Mobile:{' '}
                <strong>{navPosition === 'top' ? 'Atas (Sticky)' : 'Bawah (Floating Dock)'}</strong>
              </div>
              <button
                type="button"
                onClick={onToggleNavPosition}
                className="min-h-[40px] px-3 rounded-xl bg-white border border-teal-300 text-teal-900 font-extrabold text-xs inline-flex items-center gap-1.5"
              >
                {navPosition === 'bottom' ? (
                  <PanelTop className="w-4 h-4" />
                ) : (
                  <PanelBottom className="w-4 h-4" />
                )}
                <span>{navPosition === 'bottom' ? 'Pindah Atas' : 'Pindah Bawah'}</span>
              </button>
            </div>
          </div>

          {/* Offline & Cloud Sync */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-teal-700" />
                {effectivelyOnline ? 'Online - Tersinkronisasi' : 'Mode Offline - Antrean Lokal'}
              </span>
              <span className="text-slate-500 font-semibold">
                {pendingCount > 0 ? `${pendingCount} antrean` : lastSyncedAt.toLocaleTimeString('id-ID')}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onSyncNow}
                disabled={isSyncing}
                className="min-h-[46px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Sinkronkan</span>
              </button>
              <button
                type="button"
                onClick={onToggleOffline}
                className={`min-h-[46px] px-3 rounded-xl font-extrabold text-xs border-2 flex items-center justify-center gap-1.5 ${
                  simulateOffline
                    ? 'bg-amber-500 border-amber-600 text-white'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                {simulateOffline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
                <span>{simulateOffline ? 'Kembali Online' : 'Simulasi Offline'}</span>
              </button>
            </div>
          </div>

          {/* Guide & WHO Dictionary */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenOnboarding();
              }}
              className="min-h-[48px] px-3 rounded-2xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 font-extrabold text-xs flex items-center justify-center gap-1.5"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Tutorial 4 Langkah</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLegend();
              }}
              className="min-h-[48px] px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs flex items-center justify-center gap-1.5"
            >
              <BookOpen className="w-4 h-4 text-teal-700" />
              <span>Kamus WHO</span>
            </button>
          </div>

          {/* Demo Reset & Logout */}
          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestReset();
              }}
              className="min-h-[48px] px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Data Demo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestLogout();
              }}
              className="min-h-[48px] px-3 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-extrabold text-xs flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar Akun</span>
            </button>
          </div>
        </div>

        <div
          className="shrink-0 px-5 pt-3 border-t border-slate-200 bg-white"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm transition"
          >
            Tutup Pengaturan
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 12. MAIN APPLICATION COMPONENT (100svh FLEX SHELL + GOOGLE SITES SAFE DOCK)
// ============================================================================
export default function App() {
  // Embed / Google Sites Detection & Mobile Navigation Preference
  const isEmbedded = useMemo(() => detectEmbedded(), []);
  const [embedSafe, setEmbedSafe] = useState(() => {
    const saved = loadFromStorage(STORAGE_KEYS.EMBED_SAFE, null);
    return saved !== null ? Boolean(saved) : detectEmbedded();
  });
  const [navPosition, setNavPosition] = useState(() =>
    loadFromStorage(STORAGE_KEYS.NAV_POS, 'bottom')
  );

  // Auth / Session state
  const [session, setSession] = useState(() =>
    loadFromStorage(STORAGE_KEYS.SESSION, {
      entered: false,
      name: 'Ibu Kartini (Kader)',
      email: 'demo@melati-rw04.id',
      posyandu: 'Posyandu Melati RW 04'
    })
  );

  // Core Data States (Offline-First Persistence)
  const [children, setChildren] = useState(() =>
    loadFromStorage(STORAGE_KEYS.CHILDREN, SEED_CHILDREN)
  );
  const [measurements, setMeasurements] = useState(() =>
    loadFromStorage(STORAGE_KEYS.MEASUREMENTS, SEED_MEASUREMENTS)
  );
  const [visits, setVisits] = useState(() =>
    loadFromStorage(STORAGE_KEYS.VISITS, SEED_VISITS)
  );
  const [pendingQueue, setPendingQueue] = useState(() =>
    loadFromStorage(STORAGE_KEYS.QUEUE, [])
  );

  // Network & Sync Status
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => new Date());
  const effectivelyOnline = browserOnline && !simulateOffline;

  // Onboarding & Quick-Start Mission Checklist (Goal-Gradient + Zeigarnik Effect)
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [missions, setMissions] = useState(() =>
    loadFromStorage(STORAGE_KEYS.MISSIONS, {
      weighed: false,
      visited: false,
      testedReportOrOffline: false,
      collapsed: false,
      dismissed: false
    })
  );

  // Navigation & Filters (Hick's Law: strictly 4 top-level tabs)
  const [activeTab, setActiveTab] = useState('beranda'); // beranda | timbang | tindaklanjut | rekap
  const [selectedMonth, setSelectedMonth] = useState('2026-11');
  const [searchQuery, setSearchQuery] = useState('');
  const [berandaFilter, setBerandaFilter] = useState('all'); // all | unweighed | attention
  const [timbangOnlyUnweighed, setTimbangOnlyUnweighed] = useState(false);
  const [followUpFilter, setFollowUpFilter] = useState('all'); // all | priority | rescheduled | done

  // Modals & Notifications
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [activeChildId, setActiveChildId] = useState(null);
  const [activeHomeVisitItem, setActiveHomeVisitItem] = useState(null);
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState({ open: false });

  const toastTimerRef = useRef(null);
  const mainScrollRef = useRef(null);

  const showToast = (message, tone = 'info', action = null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone, action });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, action ? 7500 : 4200);
  };

  // Persist to localStorage
  useEffect(() => saveToStorage(STORAGE_KEYS.CHILDREN, children), [children]);
  useEffect(() => saveToStorage(STORAGE_KEYS.MEASUREMENTS, measurements), [measurements]);
  useEffect(() => saveToStorage(STORAGE_KEYS.VISITS, visits), [visits]);
  useEffect(() => saveToStorage(STORAGE_KEYS.QUEUE, pendingQueue), [pendingQueue]);
  useEffect(() => saveToStorage(STORAGE_KEYS.MISSIONS, missions), [missions]);
  useEffect(() => saveToStorage(STORAGE_KEYS.SESSION, session), [session]);
  useEffect(() => saveToStorage(STORAGE_KEYS.NAV_POS, navPosition), [navPosition]);
  useEffect(() => saveToStorage(STORAGE_KEYS.EMBED_SAFE, embedSafe), [embedSafe]);

  // Network listeners
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Scroll to top on tab switch
  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (activeTab === 'rekap') {
      setMissions((prev) =>
        prev.testedReportOrOffline ? prev : { ...prev, testedReportOrOffline: true }
      );
    }
  }, [activeTab]);

  // Simulated Cloud Firestore Sync when returning online
  const runCloudSync = () => {
    if (!effectivelyOnline) {
      showToast('Perangkat masih dalam mode Offline. Data aman di penyimpanan lokal.', 'warning');
      return;
    }
    if (pendingQueue.length === 0) {
      setLastSyncedAt(new Date());
      showToast('Semua data sudah tersinkronisasi dengan Cloud Firestore.', 'success');
      return;
    }
    setIsSyncing(true);
    const count = pendingQueue.length;
    setTimeout(() => {
      setPendingQueue([]);
      setLastSyncedAt(new Date());
      setIsSyncing(false);
      showToast(`${count} perubahan offline berhasil disinkronkan ke Cloud!`, 'success');
    }, 900);
  };

  useEffect(() => {
    if (effectivelyOnline && pendingQueue.length > 0 && !isSyncing) {
      const timer = setTimeout(() => {
        runCloudSync();
      }, 650);
      return () => clearTimeout(timer);
    }
  }, [effectivelyOnline, pendingQueue.length]);

  // Handlers
  const handleEnterDemo = () => {
    setSession({
      entered: true,
      name: 'Ibu Kartini (Kader)',
      email: 'demo@melati-rw04.id',
      posyandu: 'Posyandu Melati RW 04'
    });
    const done = loadFromStorage(STORAGE_KEYS.ONBOARDING, false);
    if (!done) setShowOnboarding(true);
    showToast('Selamat datang di Posyandu Melati RW 04!', 'success');
  };

  const handleEmailLogin = (name, email) => {
    setSession({
      entered: true,
      name,
      email,
      posyandu: 'Posyandu Melati RW 04'
    });
    const done = loadFromStorage(STORAGE_KEYS.ONBOARDING, false);
    if (!done) setShowOnboarding(true);
    showToast(`Berhasil masuk sebagai ${name}.`, 'success');
  };

  const handleCloseOnboarding = () => {
    setShowOnboarding(false);
    saveToStorage(STORAGE_KEYS.ONBOARDING, true);
  };

  const handleToggleOffline = () => {
    const next = !simulateOffline;
    setSimulateOffline(next);
    setMissions((prev) =>
      prev.testedReportOrOffline ? prev : { ...prev, testedReportOrOffline: true }
    );
    showToast(
      next
        ? 'Mode Offline aktif - semua perubahan akan masuk antrean lokal hingga online kembali.'
        : 'Kembali Online - memeriksa antrean sinkronisasi lokal...',
      next ? 'warning' : 'info'
    );
  };

  const handleToggleNavPosition = () => {
    const next = navPosition === 'bottom' ? 'top' : 'bottom';
    setNavPosition(next);
    showToast(
      next === 'top'
        ? 'Menu navigasi dipindahkan ke Atas (Sticky) - aman 100% dari bar bawah browser.'
        : 'Menu navigasi dipindahkan ke Floating Dock Bawah.',
      'info'
    );
  };

  const handleToggleEmbedSafe = () => {
    const next = !embedSafe;
    setEmbedSafe(next);
    showToast(
      next
        ? 'Mode Aman Google Sites aktif - dock bawah & modal diangkat agar tidak terpotong.'
        : 'Mode Aman Google Sites dimatikan (tampilan standar PWA).',
      'info'
    );
  };

  const enqueueOrSync = (desc) => {
    if (!effectivelyOnline) {
      setPendingQueue((prev) => [...prev, { id: Date.now(), desc }]);
      return false;
    }
    setLastSyncedAt(new Date());
    return true;
  };

  const handleAddChild = (newChild) => {
    setChildren((prev) => [newChild, ...prev]);
    setShowRegisterModal(false);
    const synced = enqueueOrSync(`Daftar balita ${newChild.name}`);
    showToast(
      synced
        ? `${newChild.name} berhasil didaftarkan & tersinkron.`
        : `${newChild.name} disimpan di antrean offline.`,
      synced ? 'success' : 'warning'
    );
    setActiveChildId(newChild.id);
  };

  const handleSaveMeasurement = (payload) => {
    setMeasurements((prev) => {
      const idx = prev.findIndex(
        (m) => m.childId === payload.childId && m.month === payload.month
      );
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], ...payload };
        return updated;
      }
      return [...prev, { id: `m_${Date.now()}`, ...payload }];
    });

    const childObj = children.find((c) => c.id === payload.childId);
    const synced = enqueueOrSync(`Timbang ${childObj?.name || 'balita'}`);
    setMissions((prev) => (prev.weighed ? prev : { ...prev, weighed: true }));
    setActiveChildId(null);

    showToast(
      synced
        ? `Penimbangan ${childObj?.name} tersimpan & dievaluasi WHO 2006.`
        : `Penimbangan ${childObj?.name} disimpan lokal (antrean offline).`,
      synced ? 'success' : 'warning'
    );
  };

  const buildReferralWhatsAppLink = (item, visitData) => {
    const reasonText = item.flags.map((f) => f.label).join(', ');
    const text = sanitizeDashes(
      [
        `*RUJUKAN PRIORITAS POSYANDU MELATI RW 04*`,
        `Bulan: ${getMonthLabel(selectedMonth)}`,
        ``,
        `Nama Balita: ${item.child.name} (${item.ageMonths} bln, ${item.child.sex})`,
        `Nama Ibu: ${item.child.motherName}`,
        `Alamat: ${item.child.address}`,
        `Indikasi: ${reasonText || 'Perlu evaluasi gizi lanjut'}`,
        item.currentMeas
          ? `BB / TB Terakhir: ${formatDecimalID(item.currentMeas.weightKg, 1)} kg / ${formatDecimalID(item.currentMeas.heightCm, 1)} cm`
          : `Status Kehadiran: Tidak hadir sesi Posyandu`,
        `Tindakan Kader: ${(visitData.actions || []).join(', ') || '-'}`,
        visitData.notes ? `Catatan: ${visitData.notes}` : '',
        ``,
        `Mohon tindak lanjut pemeriksaan oleh Bidan Desa / Ahli Gizi Puskesmas. Terima kasih.`
      ]
        .filter(Boolean)
        .join('\n')
    );
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const handleSaveHomeVisit = (visitData, reweighPayload) => {
    setVisits((prev) => {
      const idx = prev.findIndex(
        (v) => v.childId === visitData.childId && v.month === visitData.month
      );
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = visitData;
        return updated;
      }
      return [...prev, visitData];
    });

    if (reweighPayload) {
      setMeasurements((prev) => {
        const idx = prev.findIndex(
          (m) => m.childId === visitData.childId && m.month === visitData.month
        );
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], ...reweighPayload };
          return updated;
        }
        return [
          ...prev,
          {
            id: `m_${Date.now()}`,
            childId: visitData.childId,
            month: visitData.month,
            ...reweighPayload,
            date: new Date().toISOString().slice(0, 10)
          }
        ];
      });
    }

    const savedItem = activeHomeVisitItem;
    const synced = enqueueOrSync(`Kunjungan rumah ${savedItem?.child?.name || ''}`);
    setMissions((prev) => (prev.visited ? prev : { ...prev, visited: true }));
    setActiveHomeVisitItem(null);

    if (visitData.status === 'refer' && savedItem) {
      const waUrl = buildReferralWhatsAppLink(savedItem, visitData);
      showToast(
        `${savedItem.child.name} dieskalasi ke Daftar Rujukan Prioritas Bidan.`,
        'error',
        {
          label: 'Kirim Rujukan ke WA Bidan',
          onClick: () => window.open(waUrl, '_blank', 'noopener,noreferrer')
        }
      );
    } else if (visitData.status === 'reschedule') {
      showToast(
        `Jadwal ulang dicatat (${formatDateID(visitData.rescheduleDate)}). Anak tetap di antrean aktif.`,
        'warning'
      );
    } else {
      showToast(
        synced
          ? `Kunjungan rumah ${savedItem?.child?.name} tercatat Tuntas (SLA <= 7 hari).`
          : `Kunjungan rumah ${savedItem?.child?.name} disimpan di antrean offline.`,
        synced ? 'success' : 'warning'
      );
    }
  };

  const handleResetDemo = () => {
    setChildren(SEED_CHILDREN);
    setMeasurements(SEED_MEASUREMENTS);
    setVisits(SEED_VISITS);
    setPendingQueue([]);
    setSimulateOffline(false);
    setSelectedMonth('2026-11');
    setMissions({
      weighed: false,
      visited: false,
      testedReportOrOffline: false,
      collapsed: false,
      dismissed: false
    });
    setConfirmState({ open: false });
    showToast('Data demo berhasil dikembalikan ke kondisi awal.', 'success');
  };

  // ==========================================================================
  // DERIVED EVALUATIONS & METRICS
  // ==========================================================================
  const evaluatedChildren = useMemo(
    () =>
      children.map((child) =>
        evaluateChildForMonth(child, measurements, visits, selectedMonth)
      ),
    [children, measurements, visits, selectedMonth]
  );

  const metrics = useMemo(() => {
    const S = evaluatedChildren.length;
    const K = S; // All registered toddlers have KIA/KMS book
    const weighed = evaluatedChildren.filter((e) => Boolean(e.currentMeas));
    const D = weighed.length;
    const N = weighed.filter((e) => e.trend.code === 'N').length;
    const absent = S - D;
    const count2T = evaluatedChildren.filter((e) => e.trend.is2T).length;
    const countStunting = weighed.filter((e) => e.who?.isStuntingRisk).length;
    const countUnderweight = weighed.filter((e) => e.who?.isUnderweight).length;

    const flaggedList = evaluatedChildren.filter((e) => e.needsFollowUp);
    const resolved7Days = flaggedList.filter(
      (e) => e.isResolved && e.homeVisit?.within7Days
    ).length;
    const activePendingFollowUp = flaggedList.filter((e) => !e.isResolved).length;
    const referredList = evaluatedChildren.filter(
      (e) => e.isReferred || e.trend.is2T || (e.currentMeas && e.who?.isStuntingRisk)
    );

    return {
      S,
      K,
      D,
      N,
      absent,
      dsPct: S > 0 ? Math.round((D / S) * 100) : 0,
      ndPct: D > 0 ? Math.round((N / D) * 100) : 0,
      count2T,
      countStunting,
      countUnderweight,
      flaggedTotal: flaggedList.length,
      resolved7Days,
      slaPct: flaggedList.length > 0 ? Math.round((resolved7Days / flaggedList.length) * 100) : 100,
      activePendingFollowUp,
      referredList
    };
  }, [evaluatedChildren]);

  // Filtered Lists
  const filteredBerandaChildren = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedChildren.filter((item) => {
      if (q) {
        const hit =
          item.child.name.toLowerCase().includes(q) ||
          item.child.motherName.toLowerCase().includes(q) ||
          item.child.address.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (berandaFilter === 'unweighed') return !item.currentMeas;
      if (berandaFilter === 'attention') return item.needsFollowUp;
      return true;
    });
  }, [evaluatedChildren, searchQuery, berandaFilter]);

  const weighingQueueChildren = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...evaluatedChildren]
      .filter((item) => {
        if (timbangOnlyUnweighed && item.currentMeas) return false;
        if (q) {
          return (
            item.child.name.toLowerCase().includes(q) ||
            item.child.motherName.toLowerCase().includes(q) ||
            item.child.address.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (!a.currentMeas && b.currentMeas) return -1;
        if (a.currentMeas && !b.currentMeas) return 1;
        return a.child.name.localeCompare(b.child.name);
      });
  }, [evaluatedChildren, searchQuery, timbangOnlyUnweighed]);

  const filteredFollowUpList = useMemo(() => {
    return evaluatedChildren
      .filter((item) => item.needsFollowUp)
      .filter((item) => {
        if (followUpFilter === 'priority') return !item.isResolved && !item.isRescheduled;
        if (followUpFilter === 'rescheduled') return item.isRescheduled;
        if (followUpFilter === 'done') return item.isResolved;
        return true;
      })
      .sort((a, b) => {
        if (a.isResolved !== b.isResolved) return a.isResolved ? 1 : -1;
        return b.priorityScore - a.priorityScore;
      });
  }, [evaluatedChildren, followUpFilter]);

  // Monthly Summary Exports (WhatsApp, CSV, Print)
  const handleCopyWhatsAppReport = async () => {
    const rujukanLines =
      metrics.referredList.length > 0
        ? metrics.referredList
            .map(
              (r, i) =>
                `${i + 1}. ${r.child.name} (${r.ageMonths} bln) - ${r.flags.map((f) => f.label).join(', ')}${
                  r.isReferred ? ' [DIRUJUK]' : ''
                }`
            )
            .join('\n')
        : '- Tidak ada balita rujukan bulan ini.';

    const reportText = sanitizeDashes(
      [
        `*REKAP BULANAN POSYANDU MELATI RW 04*`,
        `Periode: ${getMonthLabel(selectedMonth)}`,
        `Pelapor: ${session.name}`,
        ``,
        `*1. Ringkasan SKDN*`,
        `• S (Semua Balita): ${metrics.S}`,
        `• K (Punya KIA/KMS): ${metrics.K}`,
        `• D (Ditimbang): ${metrics.D} (D/S: ${metrics.dsPct}%)`,
        `• N (Naik BB): ${metrics.N} (N/D: ${metrics.ndPct}%)`,
        `• Tidak Hadir (Absen): ${metrics.absent}`,
        ``,
        `*2. Indikator Risiko & Tindak Lanjut*`,
        `• 2T (2 Bln Tidak Naik): ${metrics.count2T}`,
        `• Risiko Stunting (TB/U < -2 SD): ${metrics.countStunting}`,
        `• BB Kurang (BB/U < -2 SD): ${metrics.countUnderweight}`,
        `• Kunjungan Rumah <= 7 Hari: ${metrics.resolved7Days}/${metrics.flaggedTotal} (${metrics.slaPct}%)`,
        ``,
        `*3. Daftar Rujukan Prioritas Bidan Desa*`,
        rujukanLines,
        ``,
        `_Dibuat otomatis oleh KaderTrack (WHO 2006)_`
      ].join('\n')
    );

    try {
      await navigator.clipboard.writeText(reportText);
      showToast('Laporan WhatsApp berhasil disalin! Siap ditempel ke grup Bidan Desa.', 'success');
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(reportText)}`, '_blank', 'noopener,noreferrer');
      showToast('Membuka WhatsApp dengan draf laporan bulanan...', 'info');
    }
  };

  const handleDownloadCSV = () => {
    const headers = [
      'Nama Balita',
      'L/P',
      'Usia (Bln)',
      'Nama Ibu',
      'Alamat',
      'BB (kg)',
      'TB (cm)',
      'Tren',
      'Status BB/U',
      'Z-Score BB/U',
      'Status TB/U',
      'Z-Score TB/U',
      'Status Kunjungan'
    ];

    const rows = evaluatedChildren.map((e) => [
      `"${e.child.name}"`,
      e.child.sex,
      e.ageMonths,
      `"${e.child.motherName}"`,
      `"${e.child.address}"`,
      e.currentMeas ? e.currentMeas.weightKg : 'ABSEN',
      e.currentMeas ? e.currentMeas.heightCm : 'ABSEN',
      e.trend.code,
      `"${e.currentMeas && e.who ? e.who.bbuLabel : '-'}"`,
      e.currentMeas && e.who ? e.who.wfaZ : '-',
      `"${e.currentMeas && e.who ? e.who.tbuLabel : '-'}"`,
      e.currentMeas && e.who ? e.who.lhfaZ : '-',
      `"${
        e.homeVisit?.status === 'refer'
          ? 'Dirujuk ke Bidan'
          : e.homeVisit?.status === 'completed'
            ? 'Tuntas Dikunjungi'
            : e.homeVisit?.status === 'reschedule'
              ? `Jadwal Ulang (${e.homeVisit.rescheduleDate})`
              : e.needsFollowUp
                ? 'Belum Dikunjungi'
                : 'Tidak Perlu'
      }"`
    ]);

    const csv = sanitizeDashes([headers.join(','), ...rows.map((r) => r.join(','))].join('\n'));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rekap-KaderTrack-${selectedMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`File Rekap-KaderTrack-${selectedMonth}.csv berhasil diunduh.`, 'success');
  };

  const activeChildObj = useMemo(
    () => children.find((c) => c.id === activeChildId) || null,
    [children, activeChildId]
  );

  // Quick-action helper for Mission 1
  const openFirstTrialWeighing = () => {
    const target = evaluatedChildren.find((e) => !e.currentMeas) || evaluatedChildren[0];
    if (target) {
      setActiveTab('timbang');
      setActiveChildId(target.child.id);
    }
  };

  // --------------------------------------------------------------------------
  // RENDER SIGN-IN SCREEN IF NOT ENTERED
  // --------------------------------------------------------------------------
  if (!session.entered) {
    return (
      <>
        <style>{`
          .app-frame-svh { height: 100vh; height: 100svh; max-height: 100%; }
          .modal-max-svh { max-height: 88vh; max-height: 88svh; }
          .modal-max-svh-embed { max-height: 82vh; max-height: 82svh; }
        `}</style>
        <ToastBanner toast={toast} onClose={() => setToast(null)} />
        <SignInScreen
          onQuickDemo={handleEnterDemo}
          onEmailLogin={handleEmailLogin}
          onOpenGuide={() => setShowOnboarding(true)}
          embedSafe={embedSafe}
        />
        <OnboardingModal
          open={showOnboarding}
          onClose={() => setShowOnboarding(false)}
          embedSafe={embedSafe}
        />
      </>
    );
  }

  // --------------------------------------------------------------------------
  // 4 TOP-LEVEL NAVIGATION TABS (HICK'S LAW)
  // --------------------------------------------------------------------------
  const navItems = [
    { id: 'beranda', label: 'Beranda', icon: Home },
    {
      id: 'timbang',
      label: 'Timbang',
      icon: Scale,
      badge: metrics.absent
    },
    {
      id: 'tindaklanjut',
      label: 'Tindak Lanjut',
      shortLabel: 'Tindak',
      icon: ClipboardList,
      badge: metrics.activePendingFollowUp
    },
    { id: 'rekap', label: 'Rekap', icon: FileText }
  ];

  const mainBottomPaddingClass =
    navPosition === 'top'
      ? 'pb-10 lg:pb-8'
      : embedSafe
        ? 'pb-48 lg:pb-8'
        : 'pb-28 lg:pb-8';

  return (
    <div className="app-frame-svh min-h-0 w-full overflow-hidden overflow-x-hidden bg-[#F8FAFC] text-[#0F172A] flex flex-col lg:flex-row">
      {/* Stable Small Viewport Height (svh) & Print Styles */}
      <style>{`
        .app-frame-svh { height: 100vh; height: 100svh; max-height: 100%; }
        .modal-max-svh { max-height: 88vh; max-height: 88svh; }
        .modal-max-svh-embed { max-height: 82vh; max-height: 82svh; }
        @media print {
          .no-print { display: none !important; }
          .app-frame-svh { height: auto !important; max-height: none !important; overflow: visible !important; display: block !important; }
          .print-scroll-reset { overflow: visible !important; height: auto !important; padding-bottom: 1rem !important; }
          .print-clean { box-shadow: none !important; border: 1px solid #CBD5E1 !important; break-inside: avoid; }
        }
      `}</style>

      <ToastBanner toast={toast} onClose={() => setToast(null)} />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        confirmTone={confirmState.confirmTone}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState({ open: false })}
      />

      {/* ==================================================================== */}
      {/* DESKTOP PERSISTENT LEFT SIDEBAR (lg:flex - JAKOB'S LAW)              */}
      {/* ==================================================================== */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 bg-white border-r border-slate-200 h-full overflow-y-auto no-print">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-700 text-white flex items-center justify-center shadow-md shadow-teal-700/20">
              <HeartHandshake className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold text-slate-900 leading-tight">KaderTrack</h1>
              <p className="text-xs font-bold text-teal-700 truncate">{session.posyandu}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1.5" aria-label="Navigasi utama desktop">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[50px] px-4 py-3 rounded-2xl font-extrabold text-sm flex items-center justify-between transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  active
                    ? 'bg-teal-700 text-white shadow-md shadow-teal-700/20'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </span>
                {item.badge > 0 && (
                  <span
                    className={`min-w-[22px] h-[22px] px-1.5 rounded-full text-xs font-extrabold flex items-center justify-center ${
                      active
                        ? 'bg-white text-teal-800'
                        : item.id === 'timbang'
                          ? 'bg-amber-500 text-white'
                          : 'bg-rose-600 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Offline Status, Onboarding & Settings */}
        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <div
            className={`rounded-2xl p-3.5 border text-xs space-y-2 ${
              effectivelyOnline
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-center justify-between font-extrabold">
              <span className="flex items-center gap-1.5">
                {effectivelyOnline ? (
                  <Wifi className="w-4 h-4 text-emerald-600" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-600" />
                )}
                {effectivelyOnline ? 'Online - Tersinkron' : 'Mode Offline'}
              </span>
            </div>
            {pendingQueue.length > 0 ? (
              <p className="text-[11px] font-bold text-rose-700">
                Menunggu Sinkronisasi ({pendingQueue.length})
              </p>
            ) : (
              <p className="text-[11px] opacity-80">
                Terakhir sinkron: {lastSyncedAt.toLocaleTimeString('id-ID')}
              </p>
            )}
            <button
              type="button"
              onClick={handleToggleOffline}
              className={`w-full min-h-[42px] px-3 rounded-xl font-extrabold text-xs border transition ${
                simulateOffline
                  ? 'bg-amber-600 border-amber-700 text-white'
                  : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
              }`}
            >
              {simulateOffline ? 'Kembali Online & Sinkron' : 'Uji Mode Offline'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowOnboarding(true)}
            className="w-full min-h-[46px] px-4 rounded-2xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-extrabold text-xs flex items-center justify-center gap-2 transition"
          >
            <HelpCircle className="w-4 h-4" />
            <span>Panduan Interaktif</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs flex items-center justify-center gap-2 transition"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Pengaturan & Akun</span>
          </button>
        </div>
      </aside>

      {/* ==================================================================== */}
      {/* RIGHT / MOBILE APP COLUMN (SHRINK-0 HEADER + STICKY TOP NAV + MAIN)  */}
      {/* ==================================================================== */}
      <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden relative">
        {/* TOP HEADER (shrink-0) */}
        <header className="shrink-0 bg-white border-b border-slate-200 px-3 sm:px-6 py-2 no-print">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
            {/* Mobile Brand + Live Sync Status */}
            <div className="flex items-center gap-2 min-w-0">
              <div className="lg:hidden w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
                <HeartHandshake className="w-5 h-5" />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {!effectivelyOnline ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-xs font-extrabold">
                    <WifiOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Offline</span>
                  </span>
                ) : isSyncing ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-100 text-sky-900 border border-sky-200 text-xs font-extrabold">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span className="hidden sm:inline">Menyinkronkan...</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-extrabold">
                    <Wifi className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Online - Tersinkron</span>
                    <span className="sm:hidden">Online</span>
                  </span>
                )}

                {pendingQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={runCloudSync}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-xs font-extrabold"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{pendingQueue.length}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Header Quick Actions: 1-Tap Menu Atas/Bawah + Offline + Panduan + Pengaturan */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleNavPosition}
                title={
                  navPosition === 'bottom'
                    ? 'Pindahkan menu ke atas agar tidak tertutup'
                    : 'Pindahkan menu ke dock bawah'
                }
                className="lg:hidden min-h-[42px] px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 font-extrabold text-[11px] inline-flex items-center gap-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                aria-label={navPosition === 'bottom' ? 'Pindah ke Menu Atas' : 'Pindah ke Menu Bawah'}
              >
                {navPosition === 'bottom' ? (
                  <>
                    <PanelTop className="w-4 h-4 shrink-0" />
                    <span>Menu Atas</span>
                  </>
                ) : (
                  <>
                    <PanelBottom className="w-4 h-4 shrink-0" />
                    <span>Menu Bawah</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleOffline}
                className={`min-h-[42px] px-2.5 sm:px-3 py-1.5 rounded-xl border-2 text-xs font-extrabold inline-flex items-center gap-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  simulateOffline
                    ? 'bg-amber-500 border-amber-600 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                aria-label="Aktifkan atau matikan simulasi mode offline"
              >
                {simulateOffline ? (
                  <CloudOff className="w-4 h-4" />
                ) : (
                  <Cloud className="w-4 h-4 text-teal-700" />
                )}
                <span className="hidden sm:inline">
                  {simulateOffline ? 'Offline: ON' : 'Simulasi Offline'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowOnboarding(true)}
                className="min-h-[42px] min-w-[42px] px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                aria-label="Buka panduan interaktif"
              >
                <HelpCircle className="w-4 h-4" />
                <span className="hidden sm:inline">Panduan</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="min-h-[42px] min-w-[42px] px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs inline-flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                aria-label="Buka pengaturan dan akun"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* STICKY TOP TAB BAR (MOBILE ONLY WHEN navPosition === 'top' - 100% IMMUNE TO BOTTOM CLIP) */}
        {navPosition === 'top' && (
          <nav
            aria-label="Navigasi utama mobile atas"
            className="lg:hidden shrink-0 bg-white border-b border-slate-200 px-2.5 py-1.5 shadow-sm no-print"
          >
            <div className="grid grid-cols-4 gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setActiveTab(item.id)}
                    className={`min-h-[48px] px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                      active
                        ? 'bg-teal-700 text-white shadow-sm'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <div className="relative">
                      <Icon className="w-4 h-4" />
                      {item.badge > 0 && (
                        <span
                          className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center ${
                            active
                              ? 'bg-white text-teal-800'
                              : item.id === 'timbang'
                                ? 'bg-amber-500 text-white'
                                : 'bg-rose-600 text-white'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-extrabold leading-none truncate max-w-full">
                      {item.shortLabel || item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}

        {/* MAIN SCROLLABLE CONTENT AREA */}
        <main
          ref={mainScrollRef}
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain print-scroll-reset px-3 sm:px-6 pt-4 ${mainBottomPaddingClass}`}
        >
          <div className="max-w-5xl mx-auto space-y-5">
            {/* ============================================================== */}
            {/* TAB 1: BERANDA (SESI POSYANDU + MISI COBA CEPAT + DAFTAR)      */}
            {/* ============================================================== */}
            {activeTab === 'beranda' && (
              <div className="space-y-4">
                <QuickMissionCard
                  missions={missions}
                  onToggleCollapse={() =>
                    setMissions((prev) => ({ ...prev, collapsed: !prev.collapsed }))
                  }
                  onDismiss={() => setMissions((prev) => ({ ...prev, dismissed: true }))}
                  onStartWeighing={openFirstTrialWeighing}
                  onOpenFollowUp={() => setActiveTab('tindaklanjut')}
                  onOpenRekap={() => setActiveTab('rekap')}
                />

                {/* Session Summary Hero Card */}
                <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700">
                        {session.posyandu} • Kader {session.name}
                      </span>
                      <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
                        Sesi Bulanan {getMonthLabel(selectedMonth)}
                      </h2>
                    </div>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      aria-label="Pilih bulan sesi posyandu"
                      className="min-h-[48px] px-4 rounded-2xl border-2 border-slate-200 bg-slate-50 font-extrabold text-sm text-slate-900 outline-none"
                    >
                      {AVAILABLE_MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 4 Key KPI Tiles (Miller's Law: compact chunking) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                      <div className="text-[11px] font-bold text-slate-500">Hadir / Total (D/S)</div>
                      <div className="text-xl font-extrabold text-slate-900 mt-0.5">
                        {metrics.D}/{metrics.S}
                      </div>
                      <div className="text-[11px] font-extrabold text-teal-700">{metrics.dsPct}% hadir</div>
                    </div>

                    <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3.5">
                      <div className="text-[11px] font-bold text-emerald-800">Berat Naik (N)</div>
                      <div className="text-xl font-extrabold text-emerald-950 mt-0.5">{metrics.N}</div>
                      <div className="text-[11px] font-extrabold text-emerald-700">{metrics.ndPct}% dari D</div>
                    </div>

                    <div className="rounded-2xl bg-rose-50/80 border border-rose-200 p-3.5">
                      <div className="text-[11px] font-bold text-rose-800">2T / Risiko Stunting</div>
                      <div className="text-xl font-extrabold text-rose-950 mt-0.5">
                        {metrics.count2T} / {metrics.countStunting}
                      </div>
                      <div className="text-[11px] font-extrabold text-rose-700">Prioritas kunjungan</div>
                    </div>

                    <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-3.5">
                      <div className="text-[11px] font-bold text-amber-900">SLA Kunjungan &le;7 Hr</div>
                      <div className="text-xl font-extrabold text-amber-950 mt-0.5">{metrics.slaPct}%</div>
                      <div className="text-[11px] font-extrabold text-amber-800">
                        {metrics.resolved7Days}/{metrics.flaggedTotal} selesai
                      </div>
                    </div>
                  </div>

                  {/* Primary Action Buttons */}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('timbang')}
                      className="flex-1 min-h-[52px] px-5 py-3 rounded-2xl bg-teal-700 hover:bg-teal-800 active:scale-[0.99] text-white font-extrabold text-sm shadow-md shadow-teal-700/20 flex items-center justify-center gap-2 transition"
                    >
                      <Scale className="w-5 h-5" />
                      <span>Mulai Timbang ({metrics.absent} Belum)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRegisterModal(true)}
                      className="min-h-[52px] px-4 py-3 rounded-2xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 font-extrabold text-sm flex items-center justify-center gap-2 transition"
                    >
                      <Plus className="w-5 h-5" />
                      <span>Daftar Balita Baru</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLegend(true)}
                      className="min-h-[52px] px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm flex items-center justify-center gap-2 transition"
                    >
                      <Info className="w-4 h-4 text-teal-700" />
                      <span>Kamus WHO</span>
                    </button>
                  </div>
                </section>

                {/* SEARCH + SMART FILTER PILLS */}
                <section className="space-y-3">
                  <div className="relative">
                    <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama balita, ibu, atau RT/RW..."
                      aria-label="Cari balita"
                      className="w-full min-h-[50px] pl-12 pr-10 rounded-2xl bg-white border-2 border-slate-200 focus:border-teal-600 text-base font-medium text-slate-900 outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Hapus pencarian"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'all', label: `Semua (${metrics.S})` },
                      { id: 'unweighed', label: `Belum Timbang (${metrics.absent})` },
                      { id: 'attention', label: `Perlu Perhatian (${metrics.flaggedTotal})` }
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setBerandaFilter(f.id)}
                        className={`min-h-[44px] px-4 rounded-xl text-xs font-extrabold border-2 transition ${
                          berandaFilter === f.id
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Toddler Cards List */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {filteredBerandaChildren.length === 0 ? (
                    <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-2">
                      <Users className="w-10 h-10 text-slate-300 mx-auto" />
                      <p className="font-extrabold text-slate-700">Tidak ada balita yang cocok dengan filter.</p>
                    </div>
                  ) : (
                    filteredBerandaChildren.map((item) => {
                      const { child, ageMonths, currentMeas, trend, flags } = item;
                      return (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => setActiveChildId(child.id)}
                          className="text-left bg-white hover:border-teal-400 rounded-3xl border-2 border-slate-200 p-4 transition flex flex-col gap-3 shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-extrabold text-base text-slate-900 truncate">
                                {child.name}
                              </h3>
                              <p className="text-xs font-semibold text-slate-500 truncate mt-0.5">
                                {ageMonths} bln ({child.sex}) • {child.motherName}
                              </p>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-xl text-xs font-extrabold shrink-0 ${
                                !currentMeas
                                  ? 'bg-amber-100 text-amber-900'
                                  : trend.is2T
                                    ? 'bg-rose-600 text-white'
                                    : trend.code === 'T'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-emerald-100 text-emerald-900'
                              }`}
                            >
                              {!currentMeas ? 'Belum Timbang' : trend.code}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-xs text-slate-700 bg-slate-50 rounded-2xl px-3.5 py-2.5">
                            {currentMeas ? (
                              <>
                                <span className="font-extrabold">
                                  BB: {formatDecimalID(currentMeas.weightKg, 1)} kg
                                </span>
                                <span className="font-extrabold">
                                  TB: {formatDecimalID(currentMeas.heightCm, 1)} cm
                                </span>
                                <span className="inline-flex items-center gap-1 font-extrabold text-teal-700">
                                  Detail <ChevronRight className="w-4 h-4" />
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-slate-500 font-semibold">
                                  Belum ditimbang di {getMonthLabel(selectedMonth)}
                                </span>
                                <span className="inline-flex items-center gap-1 font-extrabold text-teal-700">
                                  Timbang <ChevronRight className="w-4 h-4" />
                                </span>
                              </>
                            )}
                          </div>

                          {flags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {flags.map((f) => (
                                <span
                                  key={f.code}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                                    f.tone === 'danger'
                                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                                      : 'bg-amber-50 text-amber-900 border-amber-200'
                                  }`}
                                >
                                  {f.label}
                                </span>
                              ))}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 2: TIMBANG (ANTREAN PENIMBANGAN CEPAT & WHO LIVE)          */}
            {/* ============================================================== */}
            {activeTab === 'timbang' && (
              <div className="space-y-4">
                <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700">
                        Meja Penimbangan • {getMonthLabel(selectedMonth)}
                      </span>
                      <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
                        Catat Berat & Tinggi Balita
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Ketuk balita untuk membuka input stepper minim ketik & evaluasi WHO 2006 instan.
                      </p>
                    </div>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      aria-label="Pilih bulan sesi timbang"
                      className="min-h-[48px] px-4 rounded-2xl border-2 border-slate-200 bg-slate-50 font-extrabold text-sm text-slate-900 outline-none"
                    >
                      {AVAILABLE_MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Weighing Progress Bar */}
                  <div className="rounded-2xl bg-teal-50 border border-teal-200 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-extrabold text-teal-950">
                      <span>Progres Penimbangan Bulan Ini</span>
                      <span>
                        {metrics.D} / {metrics.S} Balita ({metrics.dsPct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-teal-200/70 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-700 rounded-full transition-all duration-500"
                        style={{ width: `${metrics.dsPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Search + Quick Actions */}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama balita atau ibu..."
                        aria-label="Cari balita untuk ditimbang"
                        className="w-full min-h-[50px] pl-12 pr-10 rounded-2xl bg-slate-50 border-2 border-slate-200 focus:border-teal-600 text-base font-medium text-slate-900 outline-none"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Hapus pencarian"
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRegisterModal(true)}
                      className="min-h-[50px] px-4 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 shrink-0"
                    >
                      <Plus className="w-5 h-5" />
                      <span>Balita Baru</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setTimbangOnlyUnweighed(false)}
                      className={`min-h-[44px] px-4 rounded-xl text-xs font-extrabold border-2 transition ${
                        !timbangOnlyUnweighed
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      Semua Balita ({metrics.S})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimbangOnlyUnweighed(true)}
                      className={`min-h-[44px] px-4 rounded-xl text-xs font-extrabold border-2 transition ${
                        timbangOnlyUnweighed
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      Belum Ditimbang ({metrics.absent})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowLegend(true)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 font-extrabold text-xs inline-flex items-center gap-1.5"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Kamus WHO</span>
                    </button>
                  </div>
                </section>

                {/* Weighing Queue Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {weighingQueueChildren.length === 0 ? (
                    <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-2">
                      <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                      <p className="font-extrabold text-slate-900">
                        Semua balita yang dicari sudah ditimbang!
                      </p>
                    </div>
                  ) : (
                    weighingQueueChildren.map((item) => {
                      const { child, ageMonths, currentMeas, latestMeas, trend, who } = item;
                      return (
                        <div
                          key={child.id}
                          className={`bg-white rounded-3xl border-2 p-4 flex items-center justify-between gap-3 ${
                            !currentMeas ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-extrabold text-base text-slate-900 truncate">
                                {child.name}
                              </h3>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                                  !currentMeas
                                    ? 'bg-amber-100 text-amber-900'
                                    : trend.code === '2T'
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-emerald-100 text-emerald-900'
                                }`}
                              >
                                {!currentMeas
                                  ? 'Belum Timbang'
                                  : `${trend.code} • ${formatDecimalID(currentMeas.weightKg, 1)} kg`}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-500 truncate">
                              {ageMonths} bln ({child.sex}) • {child.motherName}
                            </p>
                            <p className="text-xs text-slate-600">
                              {currentMeas
                                ? `TB: ${formatDecimalID(currentMeas.heightCm, 1)} cm • ${who?.tbuLabel || ''}`
                                : latestMeas
                                  ? `Terakhir (${latestMeas.month}): ${formatDecimalID(latestMeas.weightKg, 1)} kg / ${formatDecimalID(latestMeas.heightCm, 1)} cm`
                                  : 'Belum ada riwayat penimbangan'}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => setActiveChildId(child.id)}
                            className={`min-h-[50px] px-4 rounded-2xl font-extrabold text-xs sm:text-sm shrink-0 inline-flex items-center gap-1.5 transition ${
                              !currentMeas
                                ? 'bg-teal-700 hover:bg-teal-800 text-white shadow-sm'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                            }`}
                          >
                            <Scale className="w-4 h-4" />
                            <span>{!currentMeas ? 'Timbang' : 'Ubah'}</span>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 3: TINDAK LANJUT (ANTRIAN KUNJUNGAN RUMAH + 3 STATUS)      */}
            {/* ============================================================== */}
            {activeTab === 'tindaklanjut' && (
              <div className="space-y-4">
                <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-rose-700">
                        Daftar Kunjungan Rumah • {getMonthLabel(selectedMonth)}
                      </span>
                      <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
                        Tindak Lanjut Hari yang Sama
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Balita 2T, Risiko Stunting, BB Kurang, atau Absen diurutkan otomatis berdasarkan prioritas.
                      </p>
                    </div>
                    <div className="rounded-2xl bg-teal-50 border border-teal-200 px-4 py-2.5 text-center shrink-0">
                      <div className="text-[11px] font-bold text-teal-800">Target SLA &le; 7 Hari</div>
                      <div className="text-lg font-extrabold text-teal-950">
                        {metrics.resolved7Days}/{metrics.flaggedTotal} ({metrics.slaPct}%)
                      </div>
                    </div>
                  </div>

                  {/* Filter Pills */}
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'all', label: `Semua (${metrics.flaggedTotal})` },
                      { id: 'priority', label: 'Belum Dikunjungi' },
                      { id: 'rescheduled', label: 'Jadwal Ulang' },
                      { id: 'done', label: 'Tuntas / Dirujuk' }
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFollowUpFilter(f.id)}
                        className={`min-h-[44px] px-4 rounded-xl text-xs font-extrabold border-2 transition ${
                          followUpFilter === f.id
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Follow-Up Queue */}
                <div className="space-y-3">
                  {filteredFollowUpList.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-2">
                      <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                      <p className="font-extrabold text-slate-900">
                        Tidak ada antrean tindak lanjut pada filter ini.
                      </p>
                    </div>
                  ) : (
                    filteredFollowUpList.map((item) => {
                      const { child, ageMonths, flags, homeVisit, isResolved, isReferred, isRescheduled } =
                        item;
                      return (
                        <div
                          key={child.id}
                          className={`bg-white rounded-3xl border-2 p-4 sm:p-5 space-y-3.5 ${
                            isReferred
                              ? 'border-rose-300 bg-rose-50/20'
                              : isResolved
                                ? 'border-emerald-200 bg-emerald-50/20'
                                : isRescheduled
                                  ? 'border-amber-300 bg-amber-50/20'
                                  : 'border-slate-200'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-base font-extrabold text-slate-900">{child.name}</h3>
                                <span className="text-xs font-bold text-slate-500">
                                  ({ageMonths} bln, {child.sex})
                                </span>
                                {isReferred ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold">
                                    <Stethoscope className="w-3.5 h-3.5" /> Dirujuk ke Bidan
                                  </span>
                                ) : isResolved ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Tuntas Dikunjungi
                                  </span>
                                ) : isRescheduled ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-500 text-white text-[11px] font-extrabold">
                                    <CalendarClock className="w-3.5 h-3.5" /> Jadwal Ulang: {formatDateID(homeVisit.rescheduleDate)}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-rose-100 text-rose-900 border border-rose-200 text-[11px] font-extrabold">
                                    <Clock className="w-3.5 h-3.5" /> Menunggu Kunjungan
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-medium">
                                <span className="inline-flex items-center gap-1">
                                  <User className="w-3.5 h-3.5 text-slate-400" /> {child.motherName}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5 text-slate-400" /> {child.address}
                                </span>
                              </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <a
                                href={`https://wa.me/${child.phone.replace(/^0/, '62')}?text=${encodeURIComponent(
                                  `Halo ${child.motherName}, saya kader Posyandu Melati RW 04 ingin menjadwalkan kunjungan rumah untuk memantau pertumbuhan ${child.name}.`
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[46px] px-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-extrabold text-xs inline-flex items-center gap-1.5"
                              >
                                <MessageCircle className="w-4 h-4" />
                                <span>WA Ibu</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => setActiveHomeVisitItem(item)}
                                className={`min-h-[46px] px-4 rounded-2xl font-extrabold text-xs inline-flex items-center gap-1.5 transition ${
                                  isResolved
                                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                                    : 'bg-teal-700 hover:bg-teal-800 text-white shadow-sm'
                                }`}
                              >
                                <ClipboardList className="w-4 h-4" />
                                <span>{homeVisit ? 'Perbarui Status' : 'Catat Kunjungan'}</span>
                              </button>
                            </div>
                          </div>

                          {/* Flags */}
                          <div className="flex flex-wrap gap-1.5">
                            {flags.map((f) => (
                              <span
                                key={f.code}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                                  f.tone === 'danger'
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : 'bg-amber-50 text-amber-900 border-amber-200'
                                }`}
                              >
                                {f.label}
                              </span>
                            ))}
                          </div>

                          {/* Recorded Home Visit Summary */}
                          {homeVisit && (
                            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1.5">
                              <div className="flex items-center justify-between flex-wrap gap-1 font-extrabold text-slate-800">
                                <span>Hasil Kunjungan ({formatDateID(homeVisit.visitDate)})</span>
                                {isReferred && (
                                  <a
                                    href={buildReferralWhatsAppLink(item, homeVisit)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-rose-700 hover:underline"
                                  >
                                    <Send className="w-3.5 h-3.5" /> Kirim WA Bidan
                                  </a>
                                )}
                              </div>
                              <p className="text-slate-600">
                                <strong>Tindakan:</strong> {(homeVisit.actions || []).join(', ') || '-'}
                              </p>
                              {homeVisit.notes && (
                                <p className="text-slate-600">
                                  <strong>Catatan:</strong> {homeVisit.notes}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 4: REKAP BULANAN BIDAN DESA & PUSKESMAS (TANPA SALIN MANUAL) */}
            {/* ============================================================== */}
            {activeTab === 'rekap' && (
              <div className="space-y-4">
                <section className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4 print-clean">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700">
                        Laporan Otomatis Bidan Desa & Puskesmas
                      </span>
                      <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
                        Rekap Bulanan {getMonthLabel(selectedMonth)}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {session.posyandu} • Disiapkan oleh {session.name} tanpa salin ulang manual.
                      </p>
                    </div>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      aria-label="Pilih bulan rekap"
                      className="min-h-[48px] px-4 rounded-2xl border-2 border-slate-200 bg-slate-50 font-extrabold text-sm text-slate-900 outline-none no-print"
                    >
                      {AVAILABLE_MONTHS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Export Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 no-print">
                    <button
                      type="button"
                      onClick={handleCopyWhatsAppReport}
                      className="min-h-[50px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Salin Laporan WhatsApp</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadCSV}
                      className="min-h-[50px] px-4 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition"
                    >
                      <Download className="w-4 h-4" />
                      <span>Unduh CSV (Excel)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="min-h-[50px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm transition"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Cetak / Simpan PDF</span>
                    </button>
                  </div>

                  {/* SKDN Summary Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { label: 'S (Sasaran)', value: metrics.S, sub: 'Semua Balita' },
                      { label: 'K (KIA/KMS)', value: metrics.K, sub: '100% Punya' },
                      { label: 'D (Ditimbang)', value: metrics.D, sub: `D/S: ${metrics.dsPct}%` },
                      { label: 'N (Naik BB)', value: metrics.N, sub: `N/D: ${metrics.ndPct}%` },
                      { label: 'SLA <= 7 Hari', value: `${metrics.slaPct}%`, sub: `${metrics.resolved7Days}/${metrics.flaggedTotal} anak` }
                    ].map((tile) => (
                      <div
                        key={tile.label}
                        className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-center"
                      >
                        <div className="text-[11px] font-bold text-slate-500">{tile.label}</div>
                        <div className="text-xl font-extrabold text-slate-900 mt-0.5">{tile.value}</div>
                        <div className="text-[11px] font-extrabold text-teal-700">{tile.sub}</div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Priority Referral List for Bidan Desa */}
                <section className="bg-white rounded-3xl border-2 border-rose-200 p-4 sm:p-5 space-y-3 print-clean">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-extrabold text-rose-900 flex items-center gap-2">
                      <Stethoscope className="w-5 h-5 text-rose-600" />
                      <span>Daftar Rujukan Prioritas Bidan Desa ({metrics.referredList.length})</span>
                    </h3>
                  </div>

                  {metrics.referredList.length === 0 ? (
                    <p className="text-xs text-slate-600">Tidak ada balita yang memerlukan rujukan bulan ini.</p>
                  ) : (
                    <div className="divide-y divide-rose-100">
                      {metrics.referredList.map((r) => (
                        <div
                          key={r.child.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-extrabold text-sm text-slate-900">
                              {r.child.name} ({r.ageMonths} bln, {r.child.sex})
                            </div>
                            <div className="text-xs text-slate-600">
                              {r.child.motherName} • {r.child.address}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {r.flags.map((f) => (
                              <span
                                key={f.code}
                                className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-900 text-[11px] font-extrabold"
                              >
                                {f.label}
                              </span>
                            ))}
                            {r.isReferred && (
                              <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-extrabold">
                                Eskalasi Kunjungan
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Full Recap Table */}
                <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden print-clean">
                  <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Tabel Lengkap Seluruh Balita ({evaluatedChildren.length})
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="px-4 py-3 font-extrabold">Balita</th>
                          <th className="px-3 py-3 font-extrabold">BB / TB</th>
                          <th className="px-3 py-3 font-extrabold">Tren</th>
                          <th className="px-3 py-3 font-extrabold">Status WHO</th>
                          <th className="px-4 py-3 font-extrabold">Tindak Lanjut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {evaluatedChildren.map((e) => (
                          <tr key={e.child.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="font-extrabold text-slate-900">{e.child.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {e.ageMonths} bln ({e.child.sex}) • {e.child.motherName}
                              </div>
                            </td>
                            <td className="px-3 py-3 font-bold text-slate-800 whitespace-nowrap">
                              {e.currentMeas
                                ? `${formatDecimalID(e.currentMeas.weightKg, 1)} kg / ${formatDecimalID(
                                    e.currentMeas.heightCm,
                                    1
                                  )} cm`
                                : 'Absen'}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`px-2 py-0.5 rounded-md font-extrabold ${
                                  e.trend.is2T
                                    ? 'bg-rose-600 text-white'
                                    : e.trend.code === 'N'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {e.trend.code}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-slate-700 font-semibold">
                              {e.currentMeas && e.who
                                ? `${e.who.bbuLabel} • ${e.who.tbuLabel}`
                                : '-'}
                            </td>
                            <td className="px-4 py-3 font-bold">
                              {e.homeVisit?.status === 'refer' ? (
                                <span className="text-rose-700">Dirujuk ke Bidan</span>
                              ) : e.homeVisit?.status === 'completed' ? (
                                <span className="text-emerald-700">Tuntas</span>
                              ) : e.homeVisit?.status === 'reschedule' ? (
                                <span className="text-amber-700">Jadwal Ulang</span>
                              ) : e.needsFollowUp ? (
                                <span className="text-rose-600">Menunggu</span>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}
          </div>
        </main>

        {/* ================================================================== */}
        {/* FLOATING BOTTOM NAVIGATION DOCK (MOBILE ONLY, EMBED-SAFE!)         */}
        {/* Lifted automatically +78px & pl-14 in Google Sites so it NEVER     */}
        {/* clips behind Chrome URL bar, Google Sites header, or (i) icon!     */}
        {/* ================================================================== */}
        {navPosition === 'bottom' && (
          <div
            className={`lg:hidden fixed inset-x-0 z-40 pointer-events-none no-print ${
              embedSafe ? 'pl-14 pr-3 sm:px-4' : 'px-3'
            }`}
            style={{
              bottom: embedSafe
                ? 'calc(env(safe-area-inset-bottom, 0px) + 78px)'
                : 'calc(env(safe-area-inset-bottom, 0px) + 12px)'
            }}
          >
            <nav
              aria-label="Navigasi utama mobile bawah"
              className="pointer-events-auto max-w-md mx-auto rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_8px_28px_rgba(15,23,42,0.16)] p-1.5"
            >
              <div className="grid grid-cols-4 gap-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setActiveTab(item.id)}
                      className={`min-h-[50px] min-w-[48px] px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                        active
                          ? 'bg-teal-700 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <div className="relative">
                        <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : ''}`} />
                        {item.badge > 0 && (
                          <span
                            className={`absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-extrabold flex items-center justify-center ${
                              active
                                ? 'bg-white text-teal-800'
                                : item.id === 'timbang'
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-rose-600 text-white'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-extrabold leading-none truncate max-w-full">
                        {item.shortLabel || item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* MODALS & DRAWERS (EMBED-SAFE max-h-[82svh] + BOTTOM CLEARANCE)       */}
      {/* ==================================================================== */}
      <OnboardingModal open={showOnboarding} onClose={handleCloseOnboarding} embedSafe={embedSafe} />
      <WHOLegendDrawer open={showLegend} onClose={() => setShowLegend(false)} embedSafe={embedSafe} />

      <SettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        session={session}
        isEmbedded={isEmbedded}
        embedSafe={embedSafe}
        onToggleEmbedSafe={handleToggleEmbedSafe}
        navPosition={navPosition}
        onToggleNavPosition={handleToggleNavPosition}
        effectivelyOnline={effectivelyOnline}
        simulateOffline={simulateOffline}
        pendingCount={pendingQueue.length}
        lastSyncedAt={lastSyncedAt}
        isSyncing={isSyncing}
        onSyncNow={runCloudSync}
        onToggleOffline={handleToggleOffline}
        onOpenOnboarding={() => setShowOnboarding(true)}
        onOpenLegend={() => setShowLegend(true)}
        onRequestReset={() =>
          setConfirmState({
            open: true,
            title: 'Reset Data Demo?',
            message:
              'Seluruh perubahan akan dikembalikan ke 8 data sintetis awal Posyandu Melati RW 04 beserta Misi Coba Cepat.',
            confirmLabel: 'Ya, Reset Data',
            confirmTone: 'primary',
            onConfirm: handleResetDemo
          })
        }
        onRequestLogout={() =>
          setConfirmState({
            open: true,
            title: 'Keluar dari Akun Kader?',
            message: 'Anda akan kembali ke layar masuk KaderTrack.',
            confirmLabel: 'Keluar',
            confirmTone: 'danger',
            onConfirm: () => {
              setConfirmState({ open: false });
              setSession((prev) => ({ ...prev, entered: false }));
            }
          })
        }
      />

      <RegisterChildModal
        open={showRegisterModal}
        selectedMonth={selectedMonth}
        onClose={() => setShowRegisterModal(false)}
        onSave={handleAddChild}
        embedSafe={embedSafe}
      />

      {activeChildObj && (
        <ChildDetailDrawer
          child={activeChildObj}
          selectedMonth={selectedMonth}
          allMeasurements={measurements}
          onClose={() => setActiveChildId(null)}
          onSaveMeasurement={handleSaveMeasurement}
          onOpenLegend={() => setShowLegend(true)}
          embedSafe={embedSafe}
        />
      )}

      {activeHomeVisitItem && (
        <HomeVisitModal
          item={activeHomeVisitItem}
          selectedMonth={selectedMonth}
          existingVisit={activeHomeVisitItem.homeVisit}
          onClose={() => setActiveHomeVisitItem(null)}
          onSaveVisit={handleSaveHomeVisit}
          embedSafe={embedSafe}
        />
      )}
    </div>
  );
}
