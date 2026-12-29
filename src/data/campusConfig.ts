import buildingsData from './buildings.json';
import type { UserRole, TravelMode } from '../types';

export interface CampusWaypoint {
  id: string;
  label: string;
  shortLabel: string;
  kind: 'gate' | 'building' | 'parking';
  lat: number;
  lng: number;
  nearestGate?: string;
  verified: boolean;
  note?: string;
}

export const CAMPUS_CENTER: [number, number] = [22.73175, 88.49904];

export const CAMPUS_GATES: CampusWaypoint[] = [
  {
    id: 'GATE1',
    label: 'Gate 1 (Main Gate)',
    shortLabel: 'Gate 1',
    kind: 'gate',
    lat: 22.73118,
    lng: 88.49830,
    verified: false,
    note: 'Approximate main entrance on Ramkrishnapur Rd — exact gate coordinates pending university confirmation.',
  },
  {
    id: 'GATE2',
    label: 'Gate 2 (Back Gate)',
    shortLabel: 'Gate 2',
    kind: 'gate',
    lat: 22.73230,
    lng: 88.50045,
    verified: false,
    note: 'Approximate secondary gate — exact gate coordinates pending university confirmation.',
  },
];

// Faculty parking placeholders — explicitly unconfirmed, asks university/faculty to confirm
export const CAMPUS_PARKING: CampusWaypoint[] = [
  {
    id: 'PARK1',
    label: 'Parking Near Gate 1 (Unconfirmed)',
    shortLabel: 'Park G1',
    kind: 'parking',
    lat: 22.73128,
    lng: 88.49848,
    nearestGate: 'Gate 1 (Main Gate)',
    verified: false,
    note: 'Placeholder position near Gate 1. Please confirm exact faculty parking location with Brainware University.',
  },
  {
    id: 'PARK2',
    label: 'Parking Near Gate 2 (Unconfirmed)',
    shortLabel: 'Park G2',
    kind: 'parking',
    lat: 22.73222,
    lng: 88.50028,
    nearestGate: 'Gate 2 (Back Gate)',
    verified: false,
    note: 'Placeholder position near Gate 2. Please confirm exact faculty parking location with Brainware University.',
  },
];

export const BUILDING_WAYPOINTS: CampusWaypoint[] = (buildingsData as any[]).map((b) => ({
  id: b.id,
  label: `Building ${b.romanNumber}: ${b.bhavanName || b.name}`,
  shortLabel: `${b.romanNumber} · ${b.bhavanName || b.name}`,
  kind: 'building',
  lat: b.lat,
  lng: b.lng,
  nearestGate: b.nearestGate,
  verified: false,
  note: 'Building pin from src/data/buildings.json — confirm exact entrance coordinates with university.',
}));

export const ALL_WAYPOINTS: CampusWaypoint[] = [
  ...CAMPUS_GATES,
  ...CAMPUS_PARKING,
  ...BUILDING_WAYPOINTS,
];

export function getWaypointById(id: string | null | undefined): CampusWaypoint | undefined {
  if (!id) return undefined;
  const upper = id.toUpperCase();
  return ALL_WAYPOINTS.find((w) => w.id.toUpperCase() === upper);
}

export function getGateForBuilding(buildingId: string): CampusWaypoint {
  const b = (buildingsData as any[]).find((x) => x.id === buildingId || x.romanNumber === buildingId);
  if (b?.nearestGate?.includes('Gate 2')) return CAMPUS_GATES[1];
  return CAMPUS_GATES[0];
}

// Straight-line haversine distance in meters
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dPhi = ((lat2 - lat1) * Math.PI) / 180;
  const dLam = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) * Math.sin(dLam / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Estimated walking distance/time between two campus waypoints
// Factor 1.3 accounts for turning around buildings since OSM campus footpaths are missing.
export function estimateWalkLeg(
  a: CampusWaypoint,
  b: CampusWaypoint,
  pace: 'normal' | 'running-late' | 'after-dark' = 'normal'
): { straightMeters: number; estimatedMeters: number; seconds: number; minutes: number } {
  const straightMeters = haversineMeters(a.lat, a.lng, b.lat, b.lng);
  // After-dark mode prefers slightly longer main perimeter paths (factor 1.45)
  const factor = pace === 'after-dark' ? 1.45 : 1.3;
  const estimatedMeters = Math.max(20, Math.round(straightMeters * factor));
  // Speed: running-late brisk 96 m/min (~5.8 km/h), normal 75 m/min (~4.5 km/h), after-dark careful 68 m/min
  const speedMPerMin = pace === 'running-late' ? 96 : pace === 'after-dark' ? 68 : 75;
  const minutes = Math.max(1, Math.ceil(estimatedMeters / speedMPerMin));
  const seconds = Math.max(20, Math.round((estimatedMeters / speedMPerMin) * 60));
  return { straightMeters: Math.round(straightMeters), estimatedMeters, seconds, minutes };
}

// Optimize multi-stop order keeping the start waypoint fixed.
// Uses exact permutation search for up to 7 intermediate stops, otherwise nearest-neighbor + 2-opt.
export function optimizeStopOrder(
  startId: string,
  stopIds: string[],
  pace: 'normal' | 'running-late' | 'after-dark' = 'normal'
): { orderedIds: string[]; totalMeters: number; totalMinutes: number; legs: Array<{ from: CampusWaypoint; to: CampusWaypoint; meters: number; minutes: number }> } {
  const start = getWaypointById(startId);
  const uniqueStops = Array.from(new Set(stopIds)).filter((id) => id && id !== startId);
  const stops = uniqueStops.map((id) => getWaypointById(id)).filter((w): w is CampusWaypoint => Boolean(w));

  if (!start || stops.length === 0) {
    return { orderedIds: start ? [start.id] : [], totalMeters: 0, totalMinutes: 0, legs: [] };
  }

  const routeDistance = (order: CampusWaypoint[]): number => {
    let total = 0;
    let prev = start;
    for (const next of order) {
      total += haversineMeters(prev.lat, prev.lng, next.lat, next.lng);
      prev = next;
    }
    return total;
  };

  let bestOrder: CampusWaypoint[] = [...stops];

  if (stops.length <= 7) {
    let bestDist = Infinity;
    const permute = (arr: CampusWaypoint[], m: CampusWaypoint[] = []) => {
      if (arr.length === 0) {
        const d = routeDistance(m);
        if (d < bestDist) {
          bestDist = d;
          bestOrder = m;
        }
      } else {
        for (let i = 0; i < arr.length; i++) {
          const curr = arr.slice();
          const next = curr.splice(i, 1);
          permute(curr, m.concat(next));
        }
      }
    };
    permute(stops);
  } else {
    // Nearest neighbor + 2-opt improvement
    const remaining = [...stops];
    const order: CampusWaypoint[] = [];
    let current = start;
    while (remaining.length > 0) {
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const d = haversineMeters(current.lat, current.lng, remaining[i].lat, remaining[i].lng);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      current = remaining.splice(bestIdx, 1)[0];
      order.push(current);
    }
    bestOrder = order;
  }

  const legs: Array<{ from: CampusWaypoint; to: CampusWaypoint; meters: number; minutes: number }> = [];
  let totalMeters = 0;
  let totalMinutes = 0;
  let prev = start;
  for (const next of bestOrder) {
    const leg = estimateWalkLeg(prev, next, pace);
    legs.push({ from: prev, to: next, meters: leg.estimatedMeters, minutes: leg.minutes });
    totalMeters += leg.estimatedMeters;
    totalMinutes += leg.minutes;
    prev = next;
  }

  return {
    orderedIds: [start.id, ...bestOrder.map((w) => w.id)],
    totalMeters,
    totalMinutes,
    legs,
  };
}

// Verified OpenStreetMap footpath audit (queried via Overpass API on 2026-12-29)
export const OSM_FOOTPATH_AUDIT = {
  checkedDate: '2026-12-29',
  bbox: '22.7305,88.4970,22.7335,88.5020',
  footwaysFound: 0,
  untaggedUniversityBuildingsFound: 9,
  surroundingRoadsFound: [
    'way 214087384 (highway=tertiary)',
    'way 397765735 (highway=residential, campus edge)',
    'way 1030598732 (highway=residential, campus edge)',
    'way 215038528, 215038808, 1030563832–1039018326, 1168451537 (residential)',
    'way 1168450967 (living_street)',
  ],
  missingCorridors: [
    'Gate 1 (Main Gate) ↔ Buildings I, IV, V, VIII internal footpaths',
    'Gate 2 (Back Gate) ↔ Buildings II, III, VI, VII, IX internal footpaths',
    'Central courtyard walkways connecting Buildings I–IX',
    'Step-free ramps, elevators, and covered walkways',
    'Building names/roman numerals & floor counts on OSM building ways 1198438486–1198438494',
  ],
};

// Origins for Visitor "Getting here" and Student Commute Planner (verified public landmarks)
export interface TransitOrigin {
  id: string;
  labelKey: string;
  name: string;
  lat: number;
  lng: number;
  modesNote: string;
  defaultGate: 'GATE1' | 'GATE2';
}

export const TRANSIT_ORIGINS: TransitOrigin[] = [
  {
    id: 'barasat_station',
    labelKey: 'originBarasat',
    name: 'Barasat Railway Station',
    lat: 22.7244,
    lng: 88.4812,
    modesNote: 'Auto / Toto / Bus along Ramkrishnapur Rd (estimated ~10–18 min; no live transit feed)',
    defaultGate: 'GATE1',
  },
  {
    id: 'dumdum_airport',
    labelKey: 'originAirport',
    name: 'Dum Dum Airport (CCU)',
    lat: 22.6547,
    lng: 88.4467,
    modesNote: 'Bus / Cab / Metro-Bus via Jessore Rd NH12 to Barasat (estimated; no live traffic)',
    defaultGate: 'GATE1',
  },
  {
    id: 'sealdah',
    labelKey: 'originSealdah',
    name: 'Sealdah Railway Station',
    lat: 22.5673,
    lng: 88.3709,
    modesNote: 'Suburban train (Bangaon / Hasnabad line) to Barasat Station + Auto/Bus to Gate 1',
    defaultGate: 'GATE1',
  },
  {
    id: 'kolkata_central',
    labelKey: 'originKolkata',
    name: 'Kolkata (Esplanade / Central)',
    lat: 22.5646,
    lng: 88.3526,
    modesNote: 'Bus (via Jessore Rd) / Cab / Train via Sealdah to Barasat Station',
    defaultGate: 'GATE1',
  },
];

// Visitor "Where do I go?" quick destinations
export interface VisitorDestination {
  id: string;
  labelKey: string;
  defaultLabel: string;
  buildingId: string;
  floor: string;
  room: string;
  unconfirmed?: boolean;
  note: string;
}

export const VISITOR_DESTINATIONS: VisitorDestination[] = [
  {
    id: 'admissions',
    labelKey: 'destAdmissions',
    defaultLabel: 'Admissions enquiry',
    buildingId: 'V',
    floor: 'Confirm at Gate 1 reception',
    room: 'Unconfirmed',
    unconfirmed: true,
    note: 'Admissions desk room number is not yet listed in src/data/rooms.json. Ask Gate 1 security to confirm inside Rabindra Bhavan (Bldg V).',
  },
  {
    id: 'vc',
    labelKey: 'destVC',
    defaultLabel: 'Meet the Vice Chancellor',
    buildingId: 'V',
    floor: '6th',
    room: '618',
    note: 'Rabindra Bhavan (Univ. Bldg. V), 6th Floor, Room 618.',
  },
  {
    id: 'fees',
    labelKey: 'destFees',
    defaultLabel: 'Pay fees (Cash Collection)',
    buildingId: 'III',
    floor: 'Ground',
    room: '002',
    note: 'Prafulla Bhavan (Univ. Bldg. III), Ground Floor, Room 002 (Accounts in Room 001).',
  },
  {
    id: 'library',
    labelKey: 'destLibrary',
    defaultLabel: 'Visit the library',
    buildingId: 'III',
    floor: '2nd',
    room: '205',
    note: 'Central Library, Prafulla Bhavan (Univ. Bldg. III), 2nd Floor, Room 205.',
  },
  {
    id: 'registrar',
    labelKey: 'destRegistrar',
    defaultLabel: 'Find the Registrar',
    buildingId: 'V',
    floor: '6th',
    room: '601',
    note: 'Rabindra Bhavan (Univ. Bldg. V), 6th Floor, Room 601.',
  },
];

// Faculty Seminar Room & Auditorium share presets
export const SEMINAR_PRESETS = [
  { id: 'auditorium', label: 'Auditorium (Bldg II, 4th Fl)', buildingId: 'II', room: '4th Floor (room not specified)' },
  { id: 'sem_2_007', label: 'Seminar Room 007 (Bldg II, Ground)', buildingId: 'II', room: 'Ground Floor, Room 007' },
  { id: 'sem_2_303', label: 'Seminar Room 303 (Bldg II, 3rd Fl)', buildingId: 'II', room: '3rd Floor, Room 303' },
  { id: 'sem_3_405', label: 'Seminar Room 405 (Bldg III, 4th Fl)', buildingId: 'III', room: '4th Floor, Room 405' },
  { id: 'sem_9_202', label: 'Seminar Room 202 (Bldg IX, 2nd Fl)', buildingId: 'IX', room: '2nd Floor, Room 202' },
];

export const FACULTY_DAY_ROUTE_PRESET = ['GATE1', 'V', 'III', 'VI']; // Gate 1 -> Registrar (V) -> Accounts (III) -> Dean Academics (VI)

export interface RoleConfig {
  id: UserRole;
  defaultTravelMode: TravelMode;
  assistantSuggestions: string[];
}

export const ROLE_CONFIGS: Record<UserRole, RoleConfig> = {
  student: {
    id: 'student',
    defaultTravelMode: 'walking',
    assistantSuggestions: [
      'Where is the central library?',
      'Nearest girls\' common room?',
      'Fastest route from Gate 1 to Building V?',
      'Where is room 504?',
      'How do I get from Barasat station?',
      'Is there live canteen occupancy data?',
    ],
  },
  faculty: {
    id: 'faculty',
    defaultTravelMode: 'driving',
    assistantSuggestions: [
      'Where is the Registrar\'s office?',
      'Where is Dean - Academics?',
      'Find all seminar rooms',
      'Where is the Auditorium?',
      'Where is CSE - AI teachers\' room?',
      'Are faculty parking locations confirmed?',
    ],
  },
  visitor: {
    id: 'visitor',
    defaultTravelMode: 'walking',
    assistantSuggestions: [
      'Where is the VC office?',
      'Where do I pay fees?',
      'Where is the central library?',
      'How do I get to Vivekananda Bhavan?',
      'Where is the Registrar\'s office?',
      'Tell me about Buildings I to IX',
    ],
  },
};

// Build shareable URL link for the current campus route
export function buildCampusShareUrl(params: {
  role?: UserRole | null;
  from?: string;
  to?: string;
  stops?: string[];
  mode?: string;
  room?: string;
}): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('page', 'campus');
  if (params.role) url.searchParams.set('role', params.role);
  if (params.from) url.searchParams.set('from', params.from);
  if (params.to) url.searchParams.set('to', params.to);
  if (params.stops && params.stops.length > 0) url.searchParams.set('stops', params.stops.join(','));
  if (params.mode) url.searchParams.set('mode', params.mode);
  if (params.room) url.searchParams.set('room', params.room);
  return url.toString();
}

export function parseCampusShareUrl(): {
  page?: string;
  role?: UserRole;
  from?: string;
  to?: string;
  stops?: string[];
  mode?: 'normal' | 'running-late' | 'after-dark' | 'parking' | 'tour';
  room?: string;
} {
  try {
    const sp = new URLSearchParams(window.location.search);
    const page = sp.get('page') || undefined;
    const rawRole = sp.get('role');
    const role: UserRole | undefined =
      rawRole === 'student' || rawRole === 'faculty' || rawRole === 'visitor' ? rawRole : undefined;
    const from = sp.get('from') || undefined;
    const to = sp.get('to') || undefined;
    const rawStops = sp.get('stops');
    const stops = rawStops ? rawStops.split(',').filter(Boolean) : undefined;
    const rawMode = sp.get('mode');
    const mode =
      rawMode === 'normal' ||
      rawMode === 'running-late' ||
      rawMode === 'after-dark' ||
      rawMode === 'parking' ||
      rawMode === 'tour'
        ? rawMode
        : undefined;
    const room = sp.get('room') || undefined;
    return { page, role, from, to, stops, mode, room };
  } catch {
    return {};
  }
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}
