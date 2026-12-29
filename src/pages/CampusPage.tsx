import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import {
  Building2, Navigation, Users, MapPin, Search, Cloud,
  Info, Send, Bot, User, RefreshCw, ArrowUpDown, Crosshair,
  AlertCircle, Share2, Check, Zap, Moon, AlertTriangle
} from 'lucide-react';
import { useApp } from '../context';
import {
  fetchBrainwareCampusData, fetchLiveWeather, generateId,
  resolveCampusAiQuery
} from '../services';
import { CampusMap } from '../components/CampusMap';
import { RoomFinder } from '../components/RoomFinder';
import { RoleActionPanel } from '../components/RoleActionPanel';
import { MultiStopPanel } from '../components/MultiStopPanel';
import { ErrorBoundary } from '../components/ErrorBoundary';
import {
  CAMPUS_GATES,
  CAMPUS_PARKING,
  ROLE_CONFIGS,
  buildCampusShareUrl,
  estimateWalkLeg,
  getGateForBuilding,
  getWaypointById,
  optimizeStopOrder,
} from '../data/campusConfig';
import { TRANSLATIONS } from '../data/i18n';
import type { WeatherData, RoomEntry } from '../types';
import buildingsData from '../data/buildings.json';

export function CampusPage() {
  const { state, dispatch } = useApp();
  const t = TRANSLATIONS[state.language];
  const activeRole = state.role || 'student';

  const [isLoading, setIsLoading] = useState(false);
  const [routeFrom, setRouteFrom] = useState('GATE1');
  const [routeTo, setRouteTo] = useState('');
  const [routeMode, setRouteMode] = useState<'normal' | 'running-late' | 'after-dark' | 'parking' | 'tour'>('normal');
  const [multiStops, setMultiStops] = useState<string[]>([]);
  const [orderedStops, setOrderedStops] = useState<string[] | undefined>(undefined);
  const [activeGuideText, setActiveGuideText] = useState<string | null>(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [buildingSearchQuery, setBuildingSearchQuery] = useState('');
  const [buildingGateFilter, setBuildingGateFilter] = useState<'ALL' | 'Gate 1' | 'Gate 2'>('ALL');
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [flyThroughSignal, setFlyThroughSignal] = useState(0);
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);

  // Chatbot state
  const [chatMessages, setChatMessages] = useState<Array<{
    id: string;
    role: 'user' | 'assistant';
    text: string;
    matchedBuildingId?: string | null;
    time: string;
  }>>([
    {
      id: 'welcome-1',
      role: 'assistant',
      text: "Hello! I am Brainware AI, your campus navigation assistant. Room, building (I–IX), gate, and current route questions are answered locally with zero API keys.",
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatTyping, setIsChatTyping] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadCampus = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchBrainwareCampusData();
      dispatch({ type: 'SET_CAMPUS_DATA', payload: data });
      const weatherData = await fetchLiveWeather(22.73175, 88.49904);
      setWeather(weatherData);
    } catch (e) {
      console.error('[RouteMind AI] Failed to load campus data');
    } finally {
      setIsLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    if (!state.campusData) {
      loadCampus();
    } else if (!weather) {
      fetchLiveWeather(22.73175, 88.49904).then(setWeather);
    }
  }, [state.campusData, weather, loadCampus]);

  // Apply shared route loaded from URL or AI Planner page
  useEffect(() => {
    const incoming = state.activeCampusRoute;
    if (!incoming) return;
    if (incoming.from && incoming.from !== routeFrom) setRouteFrom(incoming.from);
    if (incoming.to && incoming.to !== routeTo) {
      setRouteTo(incoming.to);
      setSelectedBuildingId(incoming.to);
    }
    if (incoming.stops && incoming.stops.length >= 2) {
      setOrderedStops(incoming.stops);
    }
    if (incoming.mode && incoming.mode !== routeMode) {
      setRouteMode(incoming.mode);
    }
    if (incoming.roomLabel) {
      setActiveGuideText(`Shared destination: ${incoming.roomLabel}. ${t.dataOnlyNote}`);
    }
  }, [state.activeCampusRoute?.from, state.activeCampusRoute?.to, state.activeCampusRoute?.roomLabel]); // eslint-disable-line react-hooks/exhaustive-deps

  const originWp = useMemo(() => getWaypointById(routeFrom), [routeFrom]);
  const destWp = useMemo(() => getWaypointById(routeTo), [routeTo]);

  const routeMetrics = useMemo(() => {
    if (orderedStops && orderedStops.length >= 2) {
      const pace = routeMode === 'running-late' ? 'running-late' : routeMode === 'after-dark' ? 'after-dark' : 'normal';
      let meters = 0;
      let minutes = 0;
      for (let i = 0; i < orderedStops.length - 1; i++) {
        const a = getWaypointById(orderedStops[i]);
        const b = getWaypointById(orderedStops[i + 1]);
        if (a && b) {
          const leg = estimateWalkLeg(a, b, pace);
          meters += leg.estimatedMeters;
          minutes += leg.minutes;
        }
      }
      return { walkDistance: meters, walkMinutes: minutes, isMulti: true };
    }
    if (!originWp || !destWp || routeFrom === routeTo) return null;
    const pace = routeMode === 'running-late' ? 'running-late' : routeMode === 'after-dark' ? 'after-dark' : 'normal';
    const leg = estimateWalkLeg(originWp, destWp, pace);
    return { walkDistance: leg.estimatedMeters, walkMinutes: leg.minutes, isMulti: false };
  }, [originWp, destWp, routeFrom, routeTo, orderedStops, routeMode]);

  // Keep global activeCampusRoute synced for AI assistant
  useEffect(() => {
    dispatch({
      type: 'SET_ACTIVE_CAMPUS_ROUTE',
      payload: {
        from: routeFrom || undefined,
        to: routeTo || undefined,
        stops: orderedStops,
        mode: routeMode,
        distanceMeters: routeMetrics?.walkDistance,
        durationMinutes: routeMetrics?.walkMinutes,
      },
    });
  }, [routeFrom, routeTo, orderedStops, routeMode, routeMetrics?.walkDistance, routeMetrics?.walkMinutes, dispatch]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isChatTyping]);

  const handleShareLink = useCallback(async (url: string, label?: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setShareToast(`Copied share link${label ? ` for ${label}` : ''}!`);
    } catch {
      setShareToast(`Share link ready: ${url}`);
    }
    setTimeout(() => setShareToast(null), 4000);
  }, []);

  const handleSetRouteFromPanel = useCallback(
    (opts: {
      from?: string;
      to?: string;
      stops?: string[];
      mode?: 'normal' | 'running-late' | 'after-dark' | 'parking' | 'tour';
      selectedBuildingId?: string;
      guideText?: string;
      triggerFly?: boolean;
    }) => {
      if (opts.from) setRouteFrom(opts.from);
      if (opts.to) setRouteTo(opts.to);
      setOrderedStops(opts.stops);
      if (opts.mode) setRouteMode(opts.mode);
      if (opts.selectedBuildingId) setSelectedBuildingId(opts.selectedBuildingId);
      else if (opts.to) setSelectedBuildingId(opts.to);
      if (opts.guideText) setActiveGuideText(opts.guideText);
      if (opts.triggerFly) setFlyThroughSignal((n) => n + 1);
      document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
    },
    []
  );

  const handleStartMultiStop = useCallback((stopIds: string[], startId = 'GATE1') => {
    setRouteFrom(startId);
    setMultiStops(stopIds);
    const opt = optimizeStopOrder(startId, stopIds, 'normal');
    setOrderedStops(opt.orderedIds);
    if (opt.orderedIds.length > 1) {
      setRouteTo(opt.orderedIds[opt.orderedIds.length - 1]);
    }
    setRouteMode('normal');
    setActiveGuideText(
      `Optimized multi-stop order (${opt.orderedIds.length} waypoints): ${opt.orderedIds.join(' → ')} (~${opt.totalMeters} m, ~${opt.totalMinutes} min est.).`
    );
    document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleTourStep = useCallback((idx: number | null) => {
    setTourIndex(idx);
    if (idx === null) return;
    const list = buildingsData as any[];
    const b = list[idx];
    if (!b) return;
    const gate = getGateForBuilding(b.id);
    setRouteFrom(gate.id);
    setRouteTo(b.id);
    setOrderedStops(undefined);
    setRouteMode('tour');
    setSelectedBuildingId(b.id);
    setActiveGuideText(
      `Tour Stop ${idx + 1}/${list.length}: Building ${b.romanNumber} — ${b.bhavanName || b.name}. ${b.description}`
    );
    setFlyThroughSignal((n) => n + 1);
    document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleSendChat = async (questionText?: string) => {
    const rawText = questionText || chatInput;
    const textToSend = rawText.trim();
    if (!textToSend || isChatTyping) return;

    if (textToSend.length > 400) {
      setChatError('Question is too long (limit: 400 characters). Please be concise.');
      return;
    }
    setChatError(null);

    const userMsg = {
      id: generateId(),
      role: 'user' as const,
      text: textToSend,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatMessages((prev) => [...prev, userMsg]);
    if (!questionText) setChatInput('');
    setIsChatTyping(true);

    try {
      const context = {
        role: activeRole,
        activeCampusRoute: {
          from: routeFrom,
          to: routeTo,
          stops: orderedStops,
          mode: routeMode,
          distanceMeters: routeMetrics?.walkDistance,
          durationMinutes: routeMetrics?.walkMinutes,
        },
        campusData: state.campusData,
        weatherData: weather,
        routeComparison: state.routeComparison,
      };

      const res = await resolveCampusAiQuery(textToSend, context);

      setChatMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          role: 'assistant' as const,
          text: res.reply,
          matchedBuildingId: res.matchedBuildingId,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);

      if (res.matchedBuildingId) {
        setSelectedBuildingId(res.matchedBuildingId);
      }
    } catch {
      setChatMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          role: 'assistant' as const,
          text: "I can answer Brainware University building (I–IX), room, gate, and route questions locally with zero API keys.",
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsChatTyping(false);
    }
  };

  const campusData = state.campusData;
  const buildings = useMemo(() => campusData?.buildings || (buildingsData as any[]), [campusData]);
  const facilities = useMemo(() => campusData?.facilities || [], [campusData]);
  const trafficStatus = campusData?.trafficStatus || 'No verified live data';
  const floodStatus = campusData?.floodStatus || 'No verified live data';
  const lastUpdated = campusData?.lastUpdated || '';
  const liveSensorsActive = campusData?.liveSensorsActive || 0;

  const filteredBuildings = useMemo(() => {
    let list = buildings;
    if (buildingGateFilter === 'Gate 1') {
      list = list.filter((b) => b.nearestGate && b.nearestGate.includes('Gate 1'));
    } else if (buildingGateFilter === 'Gate 2') {
      list = list.filter((b) => b.nearestGate && b.nearestGate.includes('Gate 2'));
    }

    if (!buildingSearchQuery.trim()) return list;
    const q = buildingSearchQuery.trim().toLowerCase();
    const cleaned = q.replace(/^building\s*/i, '').replace(/^univ\.?\s*bldg\.?\s*/i, '').trim();

    return list.filter(
      (b) =>
        b.id.toLowerCase() === q ||
        b.id.toLowerCase() === cleaned ||
        String(b.number) === q ||
        String(b.number) === cleaned ||
        b.romanNumber.toLowerCase() === q ||
        b.romanNumber.toLowerCase() === cleaned ||
        b.name.toLowerCase().includes(q) ||
        b.bhavanName.toLowerCase().includes(q) ||
        b.fullName.toLowerCase().includes(q) ||
        (b.aliases && b.aliases.some((a: string) => a.toLowerCase().includes(q)))
    );
  }, [buildings, buildingSearchQuery, buildingGateFilter]);

  const handleRouteToRoom = (room: RoomEntry) => {
    const gate = getGateForBuilding(room.buildingNo);
    setRouteFrom(gate.id);
    setRouteTo(room.buildingNo);
    setOrderedStops(undefined);
    setSelectedBuildingId(room.buildingNo);
    setActiveGuideText(
      `Go to ${room.building} (Univ. Bldg. ${room.buildingNo}), ${room.floor} floor, room ${room.room}. ${t.dataOnlyNote}`
    );
    document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleFocusBuilding = (buildingNo: string) => {
    setSelectedBuildingId(buildingNo);
    document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleAddStopFromMap = (bId: string) => {
    setMultiStops((prev) => (prev.includes(bId) ? prev : [...prev, bId]));
    setShareToast(`Added Building ${bId} to multi-stop route optimizer below.`);
    setTimeout(() => setShareToast(null), 3000);
  };

  const roleSuggestions = ROLE_CONFIGS[activeRole].assistantSuggestions;

  if (isLoading && !state.campusData) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="spinner w-8 h-8" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6 animate-fade-in pb-24">
      {/* Share / Action Toast */}
      {shareToast && (
        <div className="fixed bottom-5 right-5 z-[900] bg-emerald-600 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2 border border-emerald-400/50 animate-fade-in">
          <Check size={14} /> {shareToast}
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-brand-600 to-cyan-600 border border-brand-500/30 flex items-center justify-center shadow-lg shadow-brand-500/20 text-white">
            <Building2 size={24} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-white tracking-tight">Brainware University</h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-amber-500/10 text-amber-300 border-amber-500/30">
                {liveSensorsActive > 0 ? `Sensors: ${liveSensorsActive}` : 'Estimated / No live sensors'}
              </span>
            </div>
            <p className="text-sm text-gray-400">Barasat, Kolkata • 398 Ramkrishnapur Rd • Buildings I–IX • Key-Free 3D Map</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const url = buildCampusShareUrl({
                role: activeRole,
                from: routeFrom,
                to: routeTo,
                stops: orderedStops,
                mode: routeMode,
              });
              handleShareLink(url, 'Campus Route');
            }}
            className="btn-secondary text-xs py-2 px-3"
          >
            <Share2 size={13} /> Share Route
          </button>

          {weather && weather.isAvailable && (
            <div className="glass-card px-3.5 py-2 flex items-center gap-2.5 border-brand-500/20">
              <Cloud className="text-blue-400" size={18} />
              <div>
                <p className="text-xs font-bold text-white">{weather.temperature}°C, {weather.condition}</p>
                <p className="text-[10px] text-gray-400">Rain: {weather.rain || 0} mm • Open-Meteo</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ROLE-BASED QUICK ACTION PANEL */}
      <RoleActionPanel
        routeFrom={routeFrom}
        routeTo={routeTo}
        routeMode={routeMode}
        onSetRoute={handleSetRouteFromPanel}
        onStartMultiStop={handleStartMultiStop}
        onShareLink={handleShareLink}
        tourIndex={tourIndex}
        onTourStep={handleTourStep}
      />

      {/* ROOM FINDER */}
      <ErrorBoundary
        fallbackTitle="Room Finder Display Notice"
        fallbackMessage="Room directory data is temporarily reloading. Click below to refresh."
      >
        <RoomFinder
          onRouteToRoom={handleRouteToRoom}
          onFocusBuilding={handleFocusBuilding}
          selectedBuildingId={selectedBuildingId}
        />
      </ErrorBoundary>

      {/* MAP & CAMPUS INTELLIGENCE SECTION */}
      <div id="campus-map-section" className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-1">
        <div className="lg:col-span-2 space-y-5">
          {/* Interactive 3D / 2D Campus Map */}
          <div className="h-[460px] md:h-[540px] rounded-xl overflow-hidden shadow-2xl border border-white/10 relative">
            <ErrorBoundary
              fallbackTitle="Campus Map Display Notice"
              fallbackMessage="Map engine reinitializing. Click below to refresh."
            >
              <CampusMap
                routeFrom={routeFrom}
                routeTo={routeTo}
                orderedStops={orderedStops}
                routeMode={routeMode}
                showParking={activeRole === 'faculty' || routeMode === 'parking'}
                onSelectOrigin={(id) => { setRouteFrom(id); setOrderedStops(undefined); }}
                onSelectDest={(id) => { setRouteTo(id); setOrderedStops(undefined); }}
                onAddStop={handleAddStopFromMap}
                onSelectBuilding={(id) => setSelectedBuildingId(id)}
                selectedBuildingId={selectedBuildingId}
                flyThroughSignal={flyThroughSignal}
              />
            </ErrorBoundary>
          </div>

          {/* Active text guide banner */}
          {activeGuideText && (
            <div className="bg-brand-950/60 border border-brand-500/40 rounded-xl px-4 py-3 flex items-start justify-between gap-3 text-xs text-gray-100">
              <div className="flex items-start gap-2">
                <Info size={15} className="text-cyan-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{activeGuideText}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveGuideText(null)}
                className="text-gray-400 hover:text-white text-xs"
              >
                ✕
              </button>
            </div>
          )}

          {/* Gate-Aware Building Routing Selector */}
          <div className="glass-card p-5 border border-brand-500/20 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <MapPin size={17} className="text-brand-400" /> Gate-Aware Campus Routing
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRouteMode(routeMode === 'running-late' ? 'normal' : 'running-late')}
                  className={`text-[10px] px-2 py-1 rounded-lg border font-bold flex items-center gap-1 ${
                    routeMode === 'running-late'
                      ? 'bg-orange-600 text-white border-orange-400'
                      : 'bg-surface-800 text-orange-300 border-white/10'
                  }`}
                >
                  <Zap size={11} /> Brisk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRouteMode(routeMode === 'after-dark' ? 'normal' : 'after-dark');
                    if (routeMode !== 'after-dark') setRouteFrom('GATE1');
                  }}
                  className={`text-[10px] px-2 py-1 rounded-lg border font-bold flex items-center gap-1 ${
                    routeMode === 'after-dark'
                      ? 'bg-amber-600 text-white border-amber-400'
                      : 'bg-surface-800 text-amber-300 border-white/10'
                  }`}
                >
                  <Moon size={11} /> After Dark
                </button>
              </div>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-3">
              <div className="flex-1 w-full">
                <label className="text-xs text-gray-400 mb-1 block font-medium">Start (Gate 1, Gate 2, or Building)</label>
                <select
                  id="building-origin-select"
                  className="w-full bg-surface-800 border border-white/10 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
                  value={routeFrom}
                  onChange={(e) => { setRouteFrom(e.target.value); setOrderedStops(undefined); }}
                >
                  <optgroup label="Campus Gates">
                    {CAMPUS_GATES.map((g) => (
                      <option key={g.id} value={g.id}>{g.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Parking (Unconfirmed)">
                    {CAMPUS_PARKING.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Buildings I–IX">
                    {buildings.map((b: any) => (
                      <option key={`from-${b.id}`} value={b.id}>
                        Building {b.romanNumber}: {b.bhavanName || b.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <button
                type="button"
                title="Swap Origin and Destination"
                aria-label="Swap Origin and Destination"
                onClick={() => {
                  const prevFrom = routeFrom;
                  setRouteFrom(routeTo);
                  setRouteTo(prevFrom);
                  setOrderedStops(undefined);
                }}
                className="p-2.5 mt-4 rounded-lg bg-surface-800 hover:bg-surface-700 text-gray-400 hover:text-brand-400 border border-white/10"
              >
                <ArrowUpDown size={15} />
              </button>

              <div className="flex-1 w-full">
                <label className="text-xs text-gray-400 mb-1 block font-medium">Destination Building</label>
                <select
                  id="building-dest-select"
                  className="w-full bg-surface-800 border border-white/10 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
                  value={routeTo}
                  onChange={(e) => { setRouteTo(e.target.value); setOrderedStops(undefined); setSelectedBuildingId(e.target.value); }}
                >
                  <option value="">Select Destination (Building I–IX)</option>
                  {buildings.map((b: any) => (
                    <option key={`to-${b.id}`} value={b.id}>
                      Building {b.romanNumber}: {b.bhavanName || b.name} ({b.nearestGate})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {routeMetrics && (
              <div className="border border-brand-500/30 bg-brand-500/10 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-white text-sm">
                    {orderedStops && orderedStops.length >= 2
                      ? orderedStops.join(' → ')
                      : `${originWp?.shortLabel || routeFrom} → ${destWp?.shortLabel || routeTo}`}
                  </h3>
                  <span className="text-[10px] bg-amber-500/20 text-amber-200 px-2 py-0.5 rounded-full border border-amber-500/30 font-semibold flex items-center gap-1">
                    <AlertTriangle size={10} /> Est. straight-line guide (OSM footpaths missing)
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center pt-2 border-t border-brand-500/10">
                  <div className="bg-surface-800/80 p-2.5 rounded-lg border border-white/5">
                    <p className="text-gray-400 text-[10px] uppercase font-bold">Est. Distance</p>
                    <p className="text-white font-semibold text-sm">~{routeMetrics.walkDistance} m</p>
                  </div>
                  <div className="bg-surface-800/80 p-2.5 rounded-lg border border-white/5">
                    <p className="text-gray-400 text-[10px] uppercase font-bold">
                      {routeMode === 'running-late' ? 'Brisk ETA' : 'Est. Walk Time'}
                    </p>
                    <p className="text-cyan-300 font-semibold text-sm">~{routeMetrics.walkMinutes} min</p>
                  </div>
                  <div className="bg-surface-800/80 p-2.5 rounded-lg border border-white/5">
                    <p className="text-gray-400 text-[10px] uppercase font-bold">Mode</p>
                    <p className="text-emerald-300 font-semibold text-xs capitalize">{routeMode}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Multi-Stop Optimizer, Pairwise Walking Matrix & OSM Footpath Audit */}
          <MultiStopPanel
            startId={routeFrom || 'GATE1'}
            selectedStops={multiStops}
            onChangeStart={(id) => setRouteFrom(id)}
            onToggleStop={(id) => setMultiStops((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))}
            onClearStops={() => { setMultiStops([]); setOrderedStops(undefined); }}
            onApplyOrder={(ids) => {
              setOrderedStops(ids);
              if (ids.length >= 2) {
                setRouteFrom(ids[0]);
                setRouteTo(ids[ids.length - 1]);
              }
              setFlyThroughSignal((n) => n + 1);
              document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
            }}
            pace={routeMode === 'running-late' ? 'running-late' : routeMode === 'after-dark' ? 'after-dark' : 'normal'}
          />

          {/* Campus Buildings Directory */}
          <div className="glass-card p-5 border border-white/10 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Building2 size={17} className="text-brand-400" /> Campus Directory (Buildings I – IX)
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Single source of truth from <code className="text-gray-300">src/data/buildings.json</code>
                </p>
              </div>
              <div className="flex items-center gap-1.5 bg-surface-900/80 p-1 rounded-lg border border-white/5 text-xs">
                {(['ALL', 'Gate 1', 'Gate 2'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setBuildingGateFilter(g)}
                    className={`px-2.5 py-1 rounded transition-colors ${
                      buildingGateFilter === g ? 'bg-brand-600 text-white font-semibold' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {g === 'ALL' ? 'All (9)' : g}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                id="building-search-input"
                type="text"
                value={buildingSearchQuery}
                onChange={(e) => setBuildingSearchQuery(e.target.value)}
                placeholder="Search by Roman numeral (IX), number (9), or name (Vivekananda)..."
                className="w-full bg-surface-900 border border-white/10 rounded-xl pl-9 pr-9 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredBuildings.map((b: any) => (
                <div
                  key={b.id}
                  onClick={() => setSelectedBuildingId(b.id)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                    selectedBuildingId === b.id
                      ? 'bg-brand-950/40 border-brand-500'
                      : 'bg-surface-800/60 hover:bg-surface-800 border-white/5 hover:border-brand-500/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-brand-600 text-white">
                      Building {b.romanNumber}
                    </span>
                    <span className="text-[10px] text-gray-400">{b.floors || '?'} floors</span>
                  </div>
                  <h3 className="font-bold text-white text-xs">{b.bhavanName || b.name}</h3>
                  <p className="text-[11px] text-gray-400 mt-1 leading-relaxed">{b.description}</p>
                  <div className="flex items-center justify-between pt-2 mt-2 border-t border-white/5 text-[11px]">
                    <span className="text-cyan-300 font-medium">{b.nearestGate}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedBuildingId(b.id);
                          document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="text-[10px] px-2 py-1 rounded bg-surface-700 hover:bg-surface-600 text-gray-200 flex items-center gap-1"
                      >
                        <Crosshair size={10} /> Focus
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const gate = getGateForBuilding(b.id);
                          setRouteFrom(gate.id);
                          setRouteTo(b.id);
                          setOrderedStops(undefined);
                          setSelectedBuildingId(b.id);
                          document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="text-[10px] px-2 py-1 rounded bg-brand-600 hover:bg-brand-500 text-white font-semibold"
                      >
                        Route To
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sidebar: Honest Data Status + Role-Aware AI Assistant */}
        <div className="space-y-6">
          {/* Honest Data Overview */}
          <div className="glass-card p-5 border border-white/10 rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <h2 className="text-sm font-bold text-white">Status & Data Honesty</h2>
              <button onClick={loadCampus} title="Refresh status" className="text-gray-400 hover:text-white">
                <RefreshCw size={13} />
              </button>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="space-y-0.5">
                <span className="text-gray-400 text-[10px] uppercase font-bold block">Live Traffic</span>
                <span className="text-amber-300 font-medium">{trafficStatus}</span>
              </div>
              <div className="space-y-0.5">
                <span className="text-gray-400 text-[10px] uppercase font-bold block">Flood / Campus Drainage</span>
                <span className="text-amber-300 font-medium">{floodStatus}</span>
              </div>
              <div className="space-y-0.5">
                <span className="text-gray-400 text-[10px] uppercase font-bold block">Gate & Canteen Occupancy</span>
                <span className="text-amber-300 font-medium">
                  {liveSensorsActive > 0
                    ? `Live sensor data (${liveSensorsActive} active)`
                    : 'No verified live data — Estimated schedule model below'}
                </span>
              </div>
              {lastUpdated && (
                <div className="text-[10px] text-gray-500 pt-2 border-t border-white/5">
                  Checked: {new Date(lastUpdated).toLocaleTimeString()}
                </div>
              )}
            </div>
          </div>

          {/* Gate & Canteen (clearly labelled Estimated) */}
          <div className="glass-card p-5 border border-white/5 rounded-xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/5 pb-2">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Users size={15} className="text-brand-400" /> Gates & Dining
              </h2>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Estimated
              </span>
            </div>
            {facilities.map((f: any) => (
              <div key={f.id} className="bg-surface-800/60 p-3 rounded-lg border border-white/5 text-xs space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-white">{f.name}</span>
                  <span className="text-[10px] text-amber-300 font-semibold">
                    {f.source?.includes('IoT') ? 'Live sensor' : 'Estimated'}
                  </span>
                </div>
                <p className="text-[11px] text-gray-300">
                  Typical level: <strong>{f.crowdLevel}</strong> {f.occupancy != null ? `(~${f.occupancy}%)` : ''} • {f.queueCondition}
                </p>
                <p className="text-[10px] text-gray-500">Usual peak: {f.usuallyBusy}</p>
              </div>
            ))}
          </div>

          {/* Role-Aware AI Assistant */}
          <div className="glass-card border border-brand-500/30 rounded-xl p-4 flex flex-col h-[420px] shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/10 mb-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-brand-500 to-cyan-500 flex items-center justify-center text-white">
                  <Bot size={15} />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white">Brainware AI Assistant</h3>
                  <p className="text-[10px] text-gray-400">
                    Role: <span className="text-cyan-300 capitalize font-semibold">{activeRole}</span> • Local rooms & route aware
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto scroll-area space-y-2.5 pr-1 mb-2">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex items-start gap-1.5 text-xs ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
                >
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                    msg.role === 'user' ? 'bg-brand-600 text-white' : 'bg-surface-700 text-brand-300'
                  }`}>
                    {msg.role === 'user' ? <User size={10} /> : <Bot size={10} />}
                  </div>
                  <div className={`p-2.5 rounded-lg max-w-[88%] leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-brand-600/30 border border-brand-500/30 text-white'
                      : 'bg-surface-800 border border-white/5 text-gray-200'
                  }`}>
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                    {msg.matchedBuildingId && (
                      <button
                        type="button"
                        onClick={() => {
                          const gate = getGateForBuilding(msg.matchedBuildingId!);
                          setRouteFrom(gate.id);
                          setRouteTo(msg.matchedBuildingId!);
                          setSelectedBuildingId(msg.matchedBuildingId!);
                          setOrderedStops(undefined);
                          document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="mt-2 text-[10px] bg-brand-600 hover:bg-brand-500 text-white px-2.5 py-1 rounded font-semibold flex items-center gap-1"
                      >
                        <Navigation size={10} /> Show on map
                      </button>
                    )}
                    <span className="text-[8px] text-gray-500 block text-right mt-1">{msg.time}</span>
                  </div>
                </div>
              ))}
              {isChatTyping && (
                <div className="text-[11px] text-brand-400 italic pl-6">Thinking...</div>
              )}
              <div ref={chatEndRef} />
            </div>

            {chatError && (
              <div className="mb-1 text-[10px] text-amber-300 flex items-center gap-1">
                <AlertCircle size={11} /> {chatError}
              </div>
            )}

            <div className="flex gap-1 overflow-x-auto pb-1 mb-1.5 scroll-area">
              {roleSuggestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleSendChat(prompt)}
                  className="text-[10px] whitespace-nowrap bg-surface-800 hover:bg-surface-700 border border-white/10 text-gray-300 px-2 py-0.5 rounded shrink-0"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => { setChatInput(e.target.value); if (chatError) setChatError(null); }}
                onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                placeholder="Ask about room 504, VC office, current route..."
                className="flex-1 bg-surface-900 border border-white/10 rounded px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
              />
              <button
                type="button"
                onClick={() => handleSendChat()}
                disabled={!chatInput.trim() || isChatTyping}
                className="btn-primary p-2 text-xs"
                aria-label="Send message"
              >
                <Send size={12} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
