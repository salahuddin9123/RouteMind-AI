import React, { useState } from 'react';
import {
  Zap, Moon, Share2, Bookmark, Car, Building2, Users, Compass,
  MapPin, Play, ChevronLeft, ChevronRight, Square, Globe, Check,
  TrainFront, Bus, AlertTriangle, Navigation, GraduationCap, Briefcase
} from 'lucide-react';
import { useApp } from '../context';
import { calculateRoutes, formatDistance, formatDuration, geocodePlace } from '../services';
import {
  TRANSIT_ORIGINS,
  VISITOR_DESTINATIONS,
  SEMINAR_PRESETS,
  FACULTY_DAY_ROUTE_PRESET,
  CAMPUS_GATES,
  buildCampusShareUrl,
} from '../data/campusConfig';
import { TRANSLATIONS, LANGUAGE_OPTIONS } from '../data/i18n';
import buildingsData from '../data/buildings.json';
import type { SavedCampusPlace, Place } from '../types';

interface RoleActionPanelProps {
  routeFrom: string;
  routeTo: string;
  routeMode: 'normal' | 'running-late' | 'after-dark' | 'parking' | 'tour';
  onSetRoute: (opts: {
    from?: string;
    to?: string;
    stops?: string[];
    mode?: 'normal' | 'running-late' | 'after-dark' | 'parking' | 'tour';
    selectedBuildingId?: string;
    guideText?: string;
    triggerFly?: boolean;
  }) => void;
  onStartMultiStop: (stopIds: string[], startId?: string) => void;
  onShareLink: (url: string, label?: string) => void;
  tourIndex: number | null;
  onTourStep: (index: number | null) => void;
}

export function RoleActionPanel({
  routeFrom,
  routeTo,
  routeMode,
  onSetRoute,
  onStartMultiStop,
  onShareLink,
  tourIndex,
  onTourStep,
}: RoleActionPanelProps) {
  const { state, dispatch } = useApp();
  const role = state.role || 'student';
  const t = TRANSLATIONS[state.language];

  // Student commute state
  const [homeQuery, setHomeQuery] = useState('Barasat Railway Station');
  const [commuteMode, setCommuteMode] = useState<'transit' | 'driving' | 'auto'>('transit');
  const [commuteResult, setCommuteResult] = useState<{
    originName: string;
    gateName: string;
    distance: string;
    duration: string;
    note: string;
  } | null>(null);
  const [commuteLoading, setCommuteLoading] = useState(false);
  const [commuteError, setCommuteError] = useState<string | null>(null);

  // Visitor getting-here loading state
  const [gettingHereId, setGettingHereId] = useState<string | null>(null);

  // Saved place editor
  const [editingSlot, setEditingSlot] = useState<SavedCampusPlace['slot'] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handlePlanCommute = async (originOverride?: { name: string; lat: number; lng: number; note?: string }) => {
    setCommuteLoading(true);
    setCommuteError(null);
    try {
      let originPlace: Place;
      if (originOverride) {
        originPlace = {
          name: originOverride.name,
          displayName: originOverride.name,
          location: { lat: originOverride.lat, lng: originOverride.lng },
        };
      } else {
        const preset = TRANSIT_ORIGINS.find((o) =>
          o.name.toLowerCase().includes(homeQuery.trim().toLowerCase())
        );
        if (preset) {
          originPlace = {
            name: preset.name,
            displayName: preset.name,
            location: { lat: preset.lat, lng: preset.lng },
          };
        } else {
          const hits = await geocodePlace(homeQuery);
          if (!hits.length) {
            setCommuteError('Could not find that starting location. Try "Barasat Railway Station" or a nearby landmark.');
            return;
          }
          originPlace = hits[0];
        }
      }

      const gate = CAMPUS_GATES[0]; // Gate 1 (Main Gate) on Ramkrishnapur Rd
      const modeForOsrm = commuteMode === 'auto' ? 'driving' : commuteMode;
      const comparison = await calculateRoutes(
        originPlace.location,
        { lat: gate.lat, lng: gate.lng },
        modeForOsrm,
        'fastest',
        state.riskWeights,
        false
      );

      const best = comparison.recommended || comparison.fastest;
      if (best) {
        // Also populate global planner/Live Map so user can click "Open on Live Map"
        dispatch({ type: 'SET_ORIGIN_PLACE', payload: originPlace });
        dispatch({
          type: 'SET_DESTINATION_PLACE',
          payload: {
            name: 'Brainware University — Gate 1 (Main Gate)',
            displayName: 'Brainware University Gate 1, Barasat',
            location: { lat: gate.lat, lng: gate.lng },
          },
        });
        dispatch({ type: 'SET_ROUTE_COMPARISON', payload: comparison });
        dispatch({ type: 'SET_SELECTED_ROUTE', payload: 'recommended' });

        setCommuteResult({
          originName: originPlace.name,
          gateName: gate.label,
          distance: formatDistance(best.distance),
          duration: formatDuration(best.duration),
          note:
            originOverride?.note ||
            (commuteMode === 'transit'
              ? 'Estimated bus/train commute via free OSRM road corridor — no live transit schedule feed.'
              : commuteMode === 'auto'
                ? 'Estimated auto/toto road time via free OSRM — no live traffic feed.'
                : 'Estimated driving time via free OSRM — no live traffic feed.'),
        });
      }
    } catch (e: any) {
      setCommuteError(e?.message || 'Routing service unreachable right now. Please try again.');
    } finally {
      setCommuteLoading(false);
    }
  };

  const handleGettingHere = async (origin: (typeof TRANSIT_ORIGINS)[number]) => {
    setGettingHereId(origin.id);
    await handlePlanCommute({
      name: origin.name,
      lat: origin.lat,
      lng: origin.lng,
      note: origin.modesNote,
    });
    setGettingHereId(null);
  };

  const handleUpdateSavedSlot = (slot: SavedCampusPlace['slot'], buildingId: string) => {
    const b = (buildingsData as any[]).find((x) => x.id === buildingId);
    const updated = state.savedCampusPlaces.map((p) =>
      p.slot === slot
        ? {
            ...p,
            buildingId: buildingId || null,
            note: b ? `${b.bhavanName} (Univ. Bldg. ${b.romanNumber})` : 'Pending confirmation',
          }
        : p
    );
    dispatch({ type: 'SET_SAVED_CAMPUS_PLACES', payload: updated });
    setEditingSlot(null);
  };

  const copyPresetLink = (id: string, buildingId: string, roomLabel: string) => {
    const url = buildCampusShareUrl({
      role: state.role,
      from: 'GATE1',
      to: buildingId,
      room: roomLabel,
    });
    onShareLink(url, roomLabel);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // ==================== STUDENT PANEL ====================
  if (role === 'student') {
    return (
      <div className="glass-card p-5 border border-cyan-500/30 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
              <GraduationCap size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Student Quick Actions</h2>
              <p className="text-[11px] text-gray-400">Default mode: Walking • Commute, Running Late, Safe Night Route & Saved Places</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              id="btn-running-late"
              onClick={() =>
                onSetRoute({
                  from: routeFrom || 'GATE1',
                  to: routeTo || 'V',
                  mode: 'running-late',
                  guideText: 'Running late mode active: showing brisk walking ETA (~5.8 km/h) from nearest gate. Approximate straight-line guide (OSM footpaths missing).',
                  triggerFly: true,
                })
              }
              className={`text-xs px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 border transition-all ${
                routeMode === 'running-late'
                  ? 'bg-orange-600 text-white border-orange-400 shadow'
                  : 'bg-orange-500/15 hover:bg-orange-500/25 text-orange-300 border-orange-500/30'
              }`}
            >
              <Zap size={13} /> Running late
            </button>

            <button
              type="button"
              id="btn-after-dark"
              onClick={() =>
                onSetRoute({
                  from: 'GATE1',
                  to: routeTo || 'V',
                  mode: 'after-dark',
                  guideText: 'Safe route after dark: starts at Gate 1 (main highway entrance) with conservative walking speed. Note: Street-light locations are not verified in OSM.',
                })
              }
              className={`text-xs px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 border transition-all ${
                routeMode === 'after-dark'
                  ? 'bg-amber-600 text-white border-amber-400 shadow'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/30'
              }`}
            >
              <Moon size={13} /> Safe route after dark
            </button>

            <button
              type="button"
              onClick={() => {
                const url = buildCampusShareUrl({
                  role: 'student',
                  from: routeFrom || 'GATE1',
                  to: routeTo || 'V',
                  mode: routeMode,
                });
                onShareLink(url, 'Current Student Route');
              }}
              className="text-xs px-3 py-1.5 rounded-lg font-semibold bg-surface-800 hover:bg-surface-700 text-gray-200 border border-white/10 flex items-center gap-1.5"
            >
              <Share2 size={13} /> Share my route
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Home-to-campus commute planner */}
          <div className="bg-surface-900/70 border border-white/10 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                <TrainFront size={14} className="text-cyan-400" /> Home → Campus Commute Planner
              </h3>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Estimated
              </span>
            </div>

            <div className="flex gap-1.5">
              {([
                { id: 'transit', label: 'Bus / Train', icon: <Bus size={11} /> },
                { id: 'auto', label: 'Auto / Toto', icon: <Navigation size={11} /> },
                { id: 'driving', label: 'Bike / Car', icon: <Car size={11} /> },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCommuteMode(m.id)}
                  className={`flex-1 text-[10px] font-semibold px-2 py-1.5 rounded-lg border flex items-center justify-center gap-1 transition-colors ${
                    commuteMode === m.id
                      ? 'bg-brand-600 text-white border-brand-400'
                      : 'bg-surface-800 text-gray-400 border-white/10 hover:text-white'
                  }`}
                >
                  {m.icon} {m.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={homeQuery}
                onChange={(e) => setHomeQuery(e.target.value)}
                placeholder="e.g. Barasat Railway Station, Dum Dum..."
                className="flex-1 bg-surface-800 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
              />
              <button
                type="button"
                disabled={commuteLoading}
                onClick={() => handlePlanCommute()}
                className="btn-primary text-xs py-2 px-3 shrink-0"
              >
                {commuteLoading ? '...' : 'Plan'}
              </button>
            </div>

            {commuteError && (
              <p className="text-[11px] text-amber-300 flex items-center gap-1">
                <AlertTriangle size={12} /> {commuteError}
              </p>
            )}

            {commuteResult && (
              <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-lg p-3 text-xs space-y-1">
                <p className="font-bold text-white">
                  {commuteResult.originName} → {commuteResult.gateName}
                </p>
                <p className="text-cyan-300 font-semibold">
                  {commuteResult.distance} • ~{commuteResult.duration} (Estimated)
                </p>
                <p className="text-[10px] text-gray-400">{commuteResult.note}</p>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'SET_PAGE', payload: 'map' })}
                  className="mt-1 text-[10px] font-bold text-white bg-brand-600 hover:bg-brand-500 px-2.5 py-1 rounded inline-flex items-center gap-1"
                >
                  <MapPin size={10} /> Open road route on Live Map
                </button>
              </div>
            )}
          </div>

          {/* Saved Places: Department, Library, Canteen, Hostel */}
          <div className="bg-surface-900/70 border border-white/10 rounded-xl p-4 space-y-2.5">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Bookmark size={14} className="text-brand-400" /> Saved Places
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {state.savedCampusPlaces.map((place) => (
                <div
                  key={place.slot}
                  className="bg-surface-800/80 border border-white/10 rounded-lg p-2.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-white capitalize">{place.label}</span>
                    <button
                      type="button"
                      onClick={() => setEditingSlot(editingSlot === place.slot ? null : place.slot)}
                      className="text-[10px] text-brand-300 hover:text-white"
                    >
                      {editingSlot === place.slot ? 'Done' : 'Edit'}
                    </button>
                  </div>

                  {editingSlot === place.slot ? (
                    <select
                      className="w-full bg-surface-900 border border-white/10 rounded px-2 py-1 text-[10px] text-white"
                      value={place.buildingId || ''}
                      onChange={(e) => handleUpdateSavedSlot(place.slot, e.target.value)}
                    >
                      <option value="">Unconfirmed / None</option>
                      {(buildingsData as any[]).map((b) => (
                        <option key={b.id} value={b.id}>
                          Bldg {b.romanNumber}: {b.bhavanName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <>
                      <p className="text-[10px] text-gray-400 line-clamp-1">{place.note}</p>
                      <button
                        type="button"
                        disabled={!place.buildingId}
                        onClick={() =>
                          place.buildingId &&
                          onSetRoute({
                            from: routeFrom || 'GATE1',
                            to: place.buildingId,
                            selectedBuildingId: place.buildingId,
                            mode: routeMode,
                          })
                        }
                        className="w-full text-[10px] font-semibold px-2 py-1 rounded bg-brand-600/80 hover:bg-brand-600 disabled:bg-surface-700 disabled:text-gray-500 text-white transition-colors"
                      >
                        {place.buildingId ? `Route to Bldg ${place.buildingId}` : 'Pending location'}
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== FACULTY PANEL ====================
  if (role === 'faculty') {
    return (
      <div className="glass-card p-5 border border-purple-500/30 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-300">
              <Briefcase size={18} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Faculty Quick Actions</h2>
              <p className="text-[11px] text-gray-400">Default mode: Driving / Parking • Cabin finder, seminar room sharing & day route</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              id="btn-faculty-parking"
              onClick={() =>
                onSetRoute({
                  from: 'GATE1',
                  to: routeTo || 'V',
                  stops: ['GATE1', 'PARK1', routeTo || 'V'],
                  mode: 'parking',
                  guideText: 'Gate 1 → Parking (unconfirmed placeholder) → Building. Please confirm exact faculty parking locations with Brainware University.',
                })
              }
              className="text-xs px-3 py-1.5 rounded-lg font-bold bg-purple-600 hover:bg-purple-500 text-white flex items-center gap-1.5 shadow"
            >
              <Car size={13} /> Gate → Parking → Cabin
            </button>

            <button
              type="button"
              id="btn-faculty-day-route"
              onClick={() => onStartMultiStop(FACULTY_DAY_ROUTE_PRESET.slice(1), 'GATE1')}
              className="text-xs px-3 py-1.5 rounded-lg font-bold bg-indigo-600/80 hover:bg-indigo-500 text-white flex items-center gap-1.5"
            >
              <Building2 size={13} /> Multi-Building Day Route
            </button>
          </div>
        </div>

        {/* Unconfirmed parking notice */}
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-start gap-2 text-xs text-amber-200">
          <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Please confirm faculty parking locations</p>
            <p className="text-[11px] text-amber-200/80">
              Parking pins near Gate 1 (PARK1) and Gate 2 (PARK2) are unconfirmed placeholders. Once the university confirms exact coordinates, they can be updated in <code className="text-white">src/data/campusConfig.ts</code>.
            </p>
          </div>
        </div>

        {/* Share a Seminar Room or Auditorium route */}
        <div className="bg-surface-900/70 border border-white/10 rounded-xl p-4 space-y-2.5">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Share2 size={14} className="text-purple-400" /> Share Route to Auditorium or Seminar Rooms
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {SEMINAR_PRESETS.map((s) => (
              <div
                key={s.id}
                className="bg-surface-800/80 border border-white/10 rounded-lg p-2.5 flex flex-col justify-between gap-2"
              >
                <div>
                  <p className="text-xs font-bold text-white">{s.label}</p>
                  <p className="text-[10px] text-gray-400">{s.room}</p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSetRoute({
                        from: 'GATE1',
                        to: s.buildingId,
                        selectedBuildingId: s.buildingId,
                        guideText: `${s.label} — ${s.room}. Floor & room are data only, not an indoor map.`,
                      })
                    }
                    className="flex-1 text-[10px] font-semibold px-2 py-1 rounded bg-surface-700 hover:bg-surface-600 text-white"
                  >
                    Route
                  </button>
                  <button
                    type="button"
                    onClick={() => copyPresetLink(s.id, s.buildingId, s.label)}
                    className="flex-1 text-[10px] font-semibold px-2 py-1 rounded bg-brand-600 hover:bg-brand-500 text-white flex items-center justify-center gap-1"
                  >
                    {copiedId === s.id ? <Check size={10} /> : <Share2 size={10} />}
                    {copiedId === s.id ? 'Copied' : 'Share Link'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== VISITOR PANEL (NO LOGIN) ====================
  const tourBuildings = buildingsData as any[];
  const activeTourBldg = tourIndex !== null ? tourBuildings[tourIndex] : null;

  return (
    <div className="glass-card p-5 border border-emerald-500/30 rounded-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-300">
            <Users size={18} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">{t.whereDoIGo}</h2>
            <p className="text-[11px] text-emerald-300">{t.guestModeNote}</p>
          </div>
        </div>

        {/* Language switch for visitors */}
        <div className="flex items-center gap-1 bg-surface-900 p-1 rounded-lg border border-white/10">
          <Globe size={13} className="text-gray-400 ml-1" />
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => dispatch({ type: 'SET_LANGUAGE', payload: opt.code })}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-colors ${
                state.language === opt.code
                  ? 'bg-emerald-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Where do I go? quick buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        {VISITOR_DESTINATIONS.map((dest) => {
          const localizedLabel = (t as any)[dest.labelKey] || dest.defaultLabel;
          return (
            <button
              key={dest.id}
              type="button"
              onClick={() =>
                onSetRoute({
                  from: 'GATE1',
                  to: dest.buildingId,
                  selectedBuildingId: dest.buildingId,
                  guideText: `${localizedLabel}: ${dest.note} (${t.dataOnlyNote})`,
                  triggerFly: true,
                })
              }
              className="text-left p-3 rounded-xl bg-surface-800/80 hover:bg-emerald-950/50 border border-white/10 hover:border-emerald-500/40 transition-all space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-600/80 text-white">
                  Bldg {dest.buildingId}
                </span>
                {dest.unconfirmed && (
                  <span className="text-[9px] text-amber-300 font-semibold">Unconfirmed</span>
                )}
              </div>
              <p className="text-xs font-bold text-white leading-snug">{localizedLabel}</p>
              <p className="text-[10px] text-gray-400">
                {dest.floor} • {dest.room}
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Guided 3D Visitor Tour */}
        <div className="bg-surface-900/70 border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Compass size={14} className="text-cyan-400" /> {t.guidedTour}
              </h3>
              <p className="text-[10px] text-gray-400">{t.guidedTourDesc}</p>
            </div>
            {tourIndex === null ? (
              <button
                type="button"
                id="btn-start-visitor-tour"
                onClick={() => onTourStep(0)}
                className="btn-primary text-xs py-1.5 px-3 shrink-0"
              >
                <Play size={12} /> {t.startTour}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onTourStep(null)}
                className="btn-secondary text-xs py-1.5 px-3 shrink-0"
              >
                <Square size={12} /> {t.stopTour}
              </button>
            )}
          </div>

          {activeTourBldg && (
            <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  Stop {tourIndex! + 1}/{tourBuildings.length}: Building {activeTourBldg.romanNumber} — {activeTourBldg.bhavanName || activeTourBldg.name}
                </span>
              </div>
              <p className="text-[11px] text-gray-300 leading-relaxed">{activeTourBldg.description}</p>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={tourIndex === 0}
                  onClick={() => onTourStep(Math.max(0, tourIndex! - 1))}
                  className="text-xs px-2.5 py-1 rounded bg-surface-800 hover:bg-surface-700 disabled:opacity-40 text-white flex items-center gap-1"
                >
                  <ChevronLeft size={13} /> {t.prevStop}
                </button>
                <button
                  type="button"
                  disabled={tourIndex === tourBuildings.length - 1}
                  onClick={() => onTourStep(Math.min(tourBuildings.length - 1, tourIndex! + 1))}
                  className="text-xs px-2.5 py-1 rounded bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white flex items-center gap-1"
                >
                  {t.nextStop} <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Getting here (Kolkata, Sealdah, Dum Dum airport, Barasat station) */}
        <div className="bg-surface-900/70 border border-white/10 rounded-xl p-4 space-y-3">
          <div>
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <TrainFront size={14} className="text-emerald-400" /> {t.gettingHere}
            </h3>
            <p className="text-[10px] text-gray-400">{t.gettingHereDesc}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {TRANSIT_ORIGINS.map((origin) => {
              const label = (t as any)[origin.labelKey] || origin.name;
              return (
                <button
                  key={origin.id}
                  type="button"
                  onClick={() => handleGettingHere(origin)}
                  className="text-left p-2.5 rounded-lg bg-surface-800 hover:bg-surface-700 border border-white/10 text-xs transition-colors"
                >
                  <p className="font-bold text-white">{label}</p>
                  <p className="text-[10px] text-emerald-300 mt-0.5">
                    {gettingHereId === origin.id ? 'Routing...' : t.planOnMap}
                  </p>
                </button>
              );
            })}
          </div>
          {commuteResult && (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5 text-[11px] space-y-1">
              <p className="font-bold text-white">
                {commuteResult.originName} → {commuteResult.gateName}: {commuteResult.distance}, ~{commuteResult.duration}
              </p>
              <p className="text-[10px] text-gray-300">{commuteResult.note}</p>
              <button
                type="button"
                onClick={() => dispatch({ type: 'SET_PAGE', payload: 'map' })}
                className="text-[10px] font-bold text-white bg-emerald-600 hover:bg-emerald-500 px-2 py-0.5 rounded"
              >
                Open Live Map
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
