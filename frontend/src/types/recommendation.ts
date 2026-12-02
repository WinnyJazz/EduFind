// ---------- Tipe ----------
export type Criterion = "jarak" | "biaya" | "akreditasi";
export type AccredLevel = "all" | "Baik" | "Baik Sekali" | "Unggul";

// Sesuaikan nama field dengan response backend-mu
export interface Univ {
  slug: string;
  nama_pt: string;
  kab_kota_pt: string;
  akred_pt: string;
  biaya_per_semester: number;
  gambar_url?: string | null;
  latitude: number;
  longitude: number;
}

export interface Prefs {
  location: string;
  maxBudget: number | null;
  minAccred: AccredLevel;
  weights: Record<Criterion, number>; // bobot mentah dari slider (0-100)
}

export interface Ranked {
  rank: number;
  score: number;
  univ: Univ;
  distanceKm: number;
  raw: Record<Criterion, number>;
  norm: Record<Criterion, number>;
  contrib: Record<Criterion, number>;
}

export interface Outcome {
  ranked: Ranked[];
  total: number;
  excluded: number;
  prefs: Prefs;
  weights: Record<Criterion, number>; // sudah dinormalisasi, jumlah = 1
}

// ---------- Konfigurasi kriteria ----------
export const CRITERIA: {
  key: Criterion;
  label: string;
  color: string;
  type: "cost" | "benefit";
  unit: string;
}[] = [
  { key: "jarak", label: "Jarak", color: "#315B83", type: "cost", unit: "km" },
  { key: "biaya", label: "Biaya", color: "#07368F", type: "cost", unit: "Rp/semester" },
  { key: "akreditasi", label: "Akreditasi", color: "#D7AD68", type: "benefit", unit: "skor 1-4" },
];

// Titik pusat kota (tambah/ubah sesuai kebutuhan)
export const LOCATIONS: Record<string, { lat: number; lng: number }> = {
  Jakarta: { lat: -6.2088, lng: 106.8456 },
  Tangerang: { lat: -6.1783, lng: 106.6319 },
  Bekasi: { lat: -6.2383, lng: 106.9756 },
  Depok: { lat: -6.4025, lng: 106.7942 },
  Bogor: { lat: -6.5971, lng: 106.806 },
  Bandung: { lat: -6.9175, lng: 107.6191 },
  Semarang: { lat: -6.9667, lng: 110.4167 },
  Yogyakarta: { lat: -7.7956, lng: 110.3695 },
  Surabaya: { lat: -7.2575, lng: 112.7521 },
  Medan: { lat: 3.5952, lng: 98.6722 },
  Makassar: { lat: -5.1477, lng: 119.4327 },
};

// ---------- Helper ----------
const ACCRED_SCORE = (a: string): number => {
  const s = (a ?? "").trim().toLowerCase();
  if (s === "unggul") return 4;
  if (s === "baik sekali") return 3;
  if (s === "baik") return 2;
  return 1; // Terakreditasi / lainnya
};

const MIN_ACCRED_SCORE: Record<AccredLevel, number> = {
  all: 0,
  Baik: 2,
  "Baik Sekali": 3,
  Unggul: 4,
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ---------- Perhitungan SAW ----------
export function recommend(universities: Univ[], prefs: Prefs): Outcome {
  const origin = LOCATIONS[prefs.location];
  const total = universities.length;

  // normalisasi bobot jadi jumlah 1
  const wSum = Object.values(prefs.weights).reduce((a, b) => a + b, 0);
  const weights: Record<Criterion, number> = {
    jarak: wSum ? prefs.weights.jarak / wSum : 0,
    biaya: wSum ? prefs.weights.biaya / wSum : 0,
    akreditasi: wSum ? prefs.weights.akreditasi / wSum : 0,
  };

  if (!origin) return { ranked: [], total, excluded: total, prefs, weights };

  // 1. Saring dulu berdasarkan anggaran & akreditasi minimum
  const minScore = MIN_ACCRED_SCORE[prefs.minAccred];
  const candidates = universities
    .filter((u) => prefs.maxBudget === null || u.biaya_per_semester <= prefs.maxBudget)
    .filter((u) => ACCRED_SCORE(u.akred_pt) >= minScore)
    .map((u) => {
      const distanceKm = Math.max(1, haversineKm(origin.lat, origin.lng, u.latitude, u.longitude));
      const raw: Record<Criterion, number> = {
        jarak: distanceKm,
        biaya: Math.max(1, u.biaya_per_semester),
        akreditasi: ACCRED_SCORE(u.akred_pt),
      };
      return { univ: u, distanceKm, raw };
    });

  const excluded = total - candidates.length;
  if (candidates.length === 0) return { ranked: [], total, excluded, prefs, weights };

  // 2. Normalisasi: cost = min / x, benefit = x / max
  const stat = {} as Record<Criterion, { min: number; max: number }>;
  for (const c of CRITERIA) {
    const vals = candidates.map((x) => x.raw[c.key]);
    stat[c.key] = { min: Math.min(...vals), max: Math.max(...vals) };
  }

  const scored = candidates.map(({ univ, distanceKm, raw }) => {
    const norm = {} as Record<Criterion, number>;
    const contrib = {} as Record<Criterion, number>;
    let score = 0;
    for (const c of CRITERIA) {
      const x = raw[c.key];
      norm[c.key] = c.type === "cost" ? stat[c.key].min / x : x / stat[c.key].max;
      contrib[c.key] = weights[c.key] * norm[c.key];
      score += contrib[c.key];
    }
    return { univ, distanceKm, raw, norm, contrib, score };
  });

  // 3. Urutkan, beri peringkat
  scored.sort((a, b) => b.score - a.score);
  const ranked: Ranked[] = scored.map((s, i) => ({ rank: i + 1, ...s }));

  return { ranked, total, excluded, prefs, weights };
}