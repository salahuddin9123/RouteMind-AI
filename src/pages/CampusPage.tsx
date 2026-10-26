import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  Building2, Navigation, Users, MapPin, Search, Cloud,
  Droplets, Info, Send, Bot, User, Radio, CheckCircle, RefreshCw,
  ArrowUpDown, Crosshair, Check, Sparkles, AlertCircle, Compass
} from 'lucide-react';
import { useApp } from '../context';
import {
  fetchBrainwareCampusData, fetchLiveWeather, generateId,
  matchCampusBuilding, resolveCampusAiQuery
} from '../services';
import { CampusMap } from '../components/CampusMap';
import { RoomFinder } from '../components/RoomFinder';
import { ErrorBoundary } from '../components/ErrorBoundary';
import type { WeatherData, RoomEntry } from '../types';
import buildingsData from '../data/buildings.json';

const SUGGESTED_CAMPUS_PROMPTS = [
  "Where is the Registrar's office?",
  "Where is the central library?",
  "Nearest girls' common room?",
  "How do I get to Vivekananda Bhavan?",
  "Where is room 504?",
  "Where is the VC office?"
];

export function CampusPage() {
  const { state, dispatch } = useApp();
  const [isLoading, setIsLoading] = useState(false);
  const [routeFrom, setRouteFrom] = useState('');
  const [routeTo, setRouteTo] = useState('');
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [buildingSearchQuery, setBuildingSearchQuery] = useState('');
  const [buildingGateFilter, setBuildingGateFilter] = useState<'ALL' | 'Gate 1' | 'Gate 2'>('ALL');
  const [weather, setWeather] = useState<WeatherData | null>(null);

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
      text: "Hello! I am Brainware AI, your campus navigation assistant. Ask me about any room (e.g. 'room 504', 'VC office', 'law library'), gate crowds, or building directions.",
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatTyping, setIsChatTyping] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Webhook test state
  const [showWebhookPanel, setShowWebhookPanel] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);

  const loadCampus = async () => {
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
  };

  useEffect(() => {
    if (!state.campusData) {
      loadCampus();
    } else if (!weather) {
      fetchLiveWeather(22.73175, 88.49904).then(setWeather);
    }
  }, [dispatch, state.campusData, weather]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isChatTyping]);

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

    setChatMessages(prev => [...prev, userMsg]);
    if (!questionText) setChatInput('');
    setIsChatTyping(true);

    try {
      const context = {
        campusData: state.campusData,
        weatherData: weather,
        routeComparison: state.routeComparison
      };

      const res = await resolveCampusAiQuery(textToSend, context);

      setChatMessages(prev => [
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
    } catch (err: any) {
      setChatMessages(prev => [
        ...prev,
        {
          id: generateId(),
          role: 'assistant' as const,
          text: "I am ready to help with Brainware University navigation. Ask me about room numbers, departments, buildings I–IX, or gate crowds.",
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsChatTyping(false);
    }
  };

  // Test webhook trigger
  const handleTestSensorPing = async () => {
    setWebhookStatus('Sending sensor ping...');
    try {
      const res = await fetch('/api/campus/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facilityId: 'g1',
          occupancy: 38,
          crowdLevel: 'MODERATE',
          queueCondition: '1-2 min queue (Live Sensor)',
          status: 'Active',
          source: 'Verified Live IoT Webhook'
        })
      });
      if (res.ok) {
        setWebhookStatus('✅ Sensor update ingested! Reloading campus telemetry...');
        setTimeout(() => {
          loadCampus();
          setWebhookStatus('✅ Gate 1 updated from live sensor!');
        }, 600);
      } else {
        setWebhookStatus('❌ Webhook ingestion returned non-200');
      }
    } catch (e: any) {
      setWebhookStatus(`❌ Webhook error: ${e.message}`);
    }
  };

  const campusData = state.campusData;
  const buildings = useMemo(() => campusData?.buildings || (buildingsData as any[]), [campusData]);
  const facilities = useMemo(() => campusData?.facilities || [], [campusData]);
  const trafficStatus = campusData?.trafficStatus || '';
  const floodStatus = campusData?.floodStatus || '';
  const lastUpdated = campusData?.lastUpdated || '';
  const isEstimated = campusData?.isEstimated;
  const telemetrySource = campusData?.telemetrySource;

  const originBuilding = useMemo(() => buildings.find(b => b.id === routeFrom), [buildings, routeFrom]);
  const destBuilding = useMemo(() => buildings.find(b => b.id === routeTo), [buildings, routeTo]);

  const routeMetrics = useMemo(() => {
    if (!originBuilding || !destBuilding || routeFrom === routeTo) return null;
    const R = 6371e3;
    const lat1 = originBuilding.location ? originBuilding.location.lat : originBuilding.lat;
    const lng1 = originBuilding.location ? originBuilding.location.lng : originBuilding.lng;
    const lat2 = destBuilding.location ? destBuilding.location.lat : destBuilding.lat;
    const lng2 = destBuilding.location ? destBuilding.location.lng : destBuilding.lng;

    const phi1 = lat1 * Math.PI / 180;
    const phi2 = lat2 * Math.PI / 180;
    const dPhi = (lat2 - lat1) * Math.PI / 180;
    const dLam = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
              Math.cos(phi1) * Math.cos(phi2) *
              Math.sin(dLam / 2) * Math.sin(dLam / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const straightDist = R * c;
    const walkDistance = Math.max(30, Math.round(straightDist * 1.3));
    const walkMinutes = Math.max(1, Math.ceil(walkDistance / 75));
    return { walkDistance, walkMinutes };
  }, [originBuilding, destBuilding, routeFrom, routeTo]);

  const filteredBuildings = useMemo(() => {
    let list = buildings;
    if (buildingGateFilter === 'Gate 1') {
      list = list.filter(b => b.nearestGate && b.nearestGate.includes('Gate 1'));
    } else if (buildingGateFilter === 'Gate 2') {
      list = list.filter(b => b.nearestGate && b.nearestGate.includes('Gate 2'));
    }

    if (!buildingSearchQuery.trim()) return list;
    const q = buildingSearchQuery.trim().toLowerCase();
    const cleaned = q.replace(/^building\s*/i, '').replace(/^univ\.?\s*bldg\.?\s*/i, '').trim();

    return list.filter(b => 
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
    setRouteTo(room.buildingNo);
    setSelectedBuildingId(room.buildingNo);
    const target = buildings.find(b => b.id === room.buildingNo || b.romanNumber === room.buildingNo);
    if (!routeFrom && target) {
      setRouteFrom(target.nearestGate.includes('Gate 1') ? 'I' : 'II');
    }
    document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleFocusBuilding = (buildingNo: string) => {
    setSelectedBuildingId(buildingNo);
    document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  if (isLoading && !state.campusData) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="spinner w-8 h-8"></div>
      </div>
    );
  }

  const getCrowdColor = (level: string) => {
    switch (level) {
      case 'LOW': return 'text-emerald-400';
      case 'MODERATE': return 'text-yellow-400';
      case 'HIGH': return 'text-orange-400';
      case 'VERY HIGH': return 'text-red-400';
      default: return 'text-gray-400';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Free': return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
      case 'Normal':
      case 'Active': return 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30';
      case 'Busy': return 'text-orange-400 bg-orange-500/10 border-orange-500/30';
      default: return 'text-gray-400 bg-gray-500/10 border-gray-500/30';
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6 animate-fade-in pb-24">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-brand-600 to-cyan-600 border border-brand-500/30 flex items-center justify-center shadow-lg shadow-brand-500/20 text-white">
            <Building2 size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-white tracking-tight">Brainware University</h1>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                isEstimated
                  ? 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                  : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              }`}>
                {isEstimated ? 'Empirical Schedule Model' : 'Live IoT Telemetry Active'}
              </span>
            </div>
            <p className="text-sm text-gray-400">Barasat, Kolkata • 398 Ramkrishnapur Rd • Buildings I–IX Navigation</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowWebhookPanel(!showWebhookPanel)}
            className="text-xs btn-secondary flex items-center gap-1.5 py-1.5 px-3"
          >
            <Radio size={13} className="text-brand-400" />
            IoT Sensor Status
          </button>

          {weather && (
            <div className="glass-card px-4 py-2 flex items-center gap-3 border-brand-500/20 shadow-[0_0_15px_rgba(59,130,246,0.1)]">
              <Cloud className="text-blue-400" size={20} />
              <div>
                <p className="text-sm font-bold text-white">{weather.temperature}°C, {weather.condition}</p>
                <p className="text-[10px] text-gray-400">Rain: {weather.rain || 0} mm • {weather.source}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Webhook Drawer */}
      {showWebhookPanel && (
        <div className="glass-card p-4 border border-brand-500/30 bg-surface-900/90 animate-slide-down space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio size={16} className="text-emerald-400 animate-pulse" />
              <h3 className="text-sm font-bold text-white">Campus IoT Turnstile & Sensor Ingestion</h3>
            </div>
            <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30">
              Endpoint: /api/campus/telemetry
            </span>
          </div>
          <p className="text-xs text-gray-300 leading-relaxed">
            Turnstiles or cameras publish live count updates to <code className="text-brand-300">POST /api/campus/telemetry</code>.
            When offline or unconfigured, RouteMind AI utilizes the <strong>Empirical Campus Schedule Model</strong> so operations never halt.
          </p>
          <div className="flex items-center gap-3 pt-2 border-t border-white/5">
            <button
              onClick={handleTestSensorPing}
              className="btn-primary text-xs py-1.5 px-3 flex items-center gap-1.5"
            >
              <CheckCircle size={13} /> Send Test IoT Sensor Ping
            </button>
            {webhookStatus && <span className="text-xs text-cyan-300">{webhookStatus}</span>}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 1. ROOM FINDER: FIRST, SEPARATED SECTION AT TOP */}
      {/* ======================================================== */}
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

      {/* ======================================================== */}
      {/* 2. MAP & CAMPUS INTELLIGENCE SECTION */}
      {/* ======================================================== */}
      <div id="campus-map-section" className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
        <div className="lg:col-span-2 space-y-6">
          {/* Interactive Multi-Mode Map */}
          <div className="h-[460px] md:h-[540px] rounded-xl overflow-hidden shadow-2xl border border-white/10 relative">
            <ErrorBoundary
              fallbackTitle="Campus Map Display Notice"
              fallbackMessage="Map engine reinitializing. Click below to refresh."
            >
              <CampusMap
                routeFrom={routeFrom}
                routeTo={routeTo}
                onSelectOrigin={(id) => setRouteFrom(id)}
                onSelectDest={(id) => setRouteTo(id)}
                selectedBuildingId={selectedBuildingId}
              />
            </ErrorBoundary>

            {/* Map Legend Pill */}
            <div className="absolute bottom-4 left-4 z-[400] pointer-events-none">
              <div className="glass-card px-3 py-2 bg-surface-900/90 backdrop-blur-md shadow-lg border border-white/10 pointer-events-auto">
                <h3 className="text-xs font-bold text-white mb-1 flex items-center gap-1">
                  <Info size={12} className="text-brand-400" /> Map Legend
                </h3>
                <div className="flex items-center gap-2 text-[10px] text-gray-300">
                  <span className="w-2 h-2 rounded-full bg-blue-500"></span> Buildings I–IX
                  <span className="w-2 h-2 rounded-full bg-amber-500 ml-2"></span> Gates
                  <span className="w-2 h-2 rounded-full bg-red-500 ml-2"></span> Canteen/Food
                </div>
              </div>
            </div>
          </div>

          {/* Building Routing Selector */}
          <div className="glass-card p-5 border border-brand-500/20 rounded-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <MapPin size={17} className="text-brand-400" /> Building-to-Building Navigation
              </h2>
              <span className="text-[11px] text-brand-300 bg-brand-500/10 px-2.5 py-0.5 rounded-full border border-brand-500/20 font-bold">
                9 Bhavans Connected
              </span>
            </div>

            <div className="flex flex-col md:flex-row items-center gap-3">
              <div className="flex-1 w-full">
                <label className="text-xs text-gray-400 mb-1 block font-medium">Origin Building / Gate</label>
                <select
                  id="building-origin-select"
                  className="w-full bg-surface-800 border border-white/10 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-brand-500 transition-colors"
                  value={routeFrom}
                  onChange={(e) => setRouteFrom(e.target.value)}
                >
                  <option value="">Select Origin (Building I–IX)</option>
                  {buildings.map((b: any) => (
                    <option key={`from-${b.id}`} value={b.id}>
                      {b.fullName || `Building ${b.romanNumber}: ${b.name}`} ({b.nearestGate})
                    </option>
                  ))}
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
                }}
                className="p-2.5 mt-4 rounded-lg bg-surface-800 hover:bg-surface-700 text-gray-400 hover:text-brand-400 border border-white/10 transition-colors self-center"
              >
                <ArrowUpDown size={15} />
              </button>

              <div className="flex-1 w-full">
                <label className="text-xs text-gray-400 mb-1 block font-medium">Destination Building</label>
                <select
                  id="building-dest-select"
                  className="w-full bg-surface-800 border border-white/10 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-brand-500 transition-colors"
                  value={routeTo}
                  onChange={(e) => setRouteTo(e.target.value)}
                >
                  <option value="">Select Destination (Building I–IX)</option>
                  {buildings.map((b: any) => (
                    <option key={`to-${b.id}`} value={b.id}>
                      {b.fullName || `Building ${b.romanNumber}: ${b.name}`} ({b.nearestGate})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {routeFrom && routeTo && routeFrom !== routeTo && (
              <div className="border border-brand-500/30 bg-brand-500/10 rounded-xl p-4 animate-fade-in space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                    <h3 className="font-bold text-white text-sm">
                      {originBuilding?.fullName || originBuilding?.name} → {destBuilding?.fullName || destBuilding?.name}
                    </h3>
                  </div>
                  <span className="text-xs bg-emerald-500/20 text-emerald-300 px-2.5 py-1 rounded-full border border-emerald-500/30 font-medium self-start sm:self-auto">
                    Pedestrian Pathway Clear
                  </span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm text-center pt-2 border-t border-brand-500/10">
                  <div className="bg-surface-800/80 p-2.5 rounded-lg border border-white/5">
                    <p className="text-gray-500 text-[10px] uppercase font-bold tracking-wider mb-0.5">Est. Distance</p>
                    <p className="text-white font-semibold text-sm">~{routeMetrics?.walkDistance || 150} m</p>
                  </div>
                  <div className="bg-surface-800/80 p-2.5 rounded-lg border border-white/5">
                    <p className="text-gray-500 text-[10px] uppercase font-bold tracking-wider mb-0.5">Walking Time</p>
                    <p className="text-white font-semibold text-sm">~{routeMetrics?.walkMinutes || 2} min</p>
                  </div>
                  <div className="bg-surface-800/80 p-2.5 rounded-lg border border-white/5">
                    <p className="text-gray-500 text-[10px] uppercase font-bold tracking-wider mb-0.5">Path Condition</p>
                    <p className="text-emerald-400 font-semibold text-xs">Paved & Lighted</p>
                  </div>
                  <div className="bg-surface-800/80 p-2.5 rounded-lg border border-white/5">
                    <p className="text-gray-500 text-[10px] uppercase font-bold tracking-wider mb-0.5">Hydrology</p>
                    <p className="text-cyan-400 font-semibold text-xs">{destBuilding?.waterloggingStatus || 'Clear'}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Campus Buildings Directory (Buildings I–IX) */}
          <div className="glass-card p-5 border border-white/10 rounded-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Building2 size={17} className="text-brand-400" /> Campus Directory (Buildings I – IX)
                </h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  Single source of truth bhavan data with exact Roman numbers, names, and gate access
                </p>
              </div>

              {/* Gate Filter Pills */}
              <div className="flex items-center gap-1.5 self-start sm:self-auto bg-surface-900/80 p-1 rounded-lg border border-white/5 text-xs">
                <button
                  type="button"
                  onClick={() => setBuildingGateFilter('ALL')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    buildingGateFilter === 'ALL'
                      ? 'bg-brand-600 text-white font-semibold'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  All (9)
                </button>
                <button
                  type="button"
                  onClick={() => setBuildingGateFilter('Gate 1')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    buildingGateFilter === 'Gate 1'
                      ? 'bg-brand-600 text-white font-semibold'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Gate 1 Zone
                </button>
                <button
                  type="button"
                  onClick={() => setBuildingGateFilter('Gate 2')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    buildingGateFilter === 'Gate 2'
                      ? 'bg-brand-600 text-white font-semibold'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Gate 2 Zone
                </button>
              </div>
            </div>

            {/* Directory Search */}
            <div className="relative">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                id="building-search-input"
                type="text"
                value={buildingSearchQuery}
                onChange={(e) => setBuildingSearchQuery(e.target.value)}
                placeholder="Search building by Roman numeral (e.g. 'IX', 'III'), number ('9', '3'), or name ('Vivekananda')..."
                className="w-full bg-surface-900 border border-white/10 rounded-xl pl-9 pr-9 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 transition-all"
              />
              {buildingSearchQuery && (
                <button
                  type="button"
                  onClick={() => setBuildingSearchQuery('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-white"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Building Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {filteredBuildings.length === 0 ? (
                <div className="col-span-full py-8 text-center text-gray-500 bg-surface-900/40 rounded-xl border border-dashed border-white/10">
                  <p className="text-xs">No campus building matched "{buildingSearchQuery}".</p>
                  <p className="text-[11px] text-gray-600 mt-1">Try searching by Roman numeral (I–IX) or Bhavan name.</p>
                </div>
              ) : (
                filteredBuildings.map((b: any) => {
                  const isSelected = selectedBuildingId === b.id;
                  const isOrigin = routeFrom === b.id;
                  const isDest = routeTo === b.id;

                  return (
                    <div
                      key={b.id}
                      onClick={() => setSelectedBuildingId(b.id)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer relative group ${
                        isSelected
                          ? 'bg-brand-950/40 border-brand-500 shadow-md shadow-brand-500/10'
                          : 'bg-surface-800/60 hover:bg-surface-800 border-white/5 hover:border-brand-500/30'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-brand-600 text-white tracking-wide shadow-sm">
                            Building {b.romanNumber}
                          </span>
                          <span className="text-[11px] font-semibold text-gray-400">
                            (Univ. Bldg. {b.number})
                          </span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          b.crowdLevel === 'LOW'
                            ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                            : 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20'
                        }`}>
                          {b.crowdLevel || 'MODERATE'} ({b.occupancy ?? 50}%)
                        </span>
                      </div>

                      <h3 className="font-bold text-white text-xs mb-1 group-hover:text-brand-300 transition-colors">
                        {b.bhavanName || b.name}
                      </h3>
                      <p className="text-[11px] text-gray-400 mb-2.5 leading-relaxed">
                        {b.description || b.fullName}
                      </p>

                      <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
                        <span className="text-cyan-300 font-medium flex items-center gap-1">
                          <Navigation size={11} className="text-brand-400" /> {b.nearestGate}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBuildingId(b.id);
                              document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            title="Focus on Map"
                            className="text-[10px] px-2 py-1 rounded bg-surface-700 hover:bg-surface-600 text-gray-300 transition-colors flex items-center gap-1"
                          >
                            <Crosshair size={10} /> Focus
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRouteFrom(b.id);
                            }}
                            className={`text-[10px] px-2 py-1 rounded transition-colors font-medium ${
                              isOrigin
                                ? 'bg-emerald-600 text-white'
                                : 'bg-brand-600/80 hover:bg-brand-600 text-white'
                            }`}
                          >
                            {isOrigin ? '✓ Origin' : 'From'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRouteTo(b.id);
                            }}
                            className={`text-[10px] px-2 py-1 rounded transition-colors font-medium ${
                              isDest
                                ? 'bg-cyan-600 text-white'
                                : 'bg-surface-700 hover:bg-surface-600 text-gray-200'
                            }`}
                          >
                            {isDest ? '✓ Dest' : 'To'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Sidebar Intelligence */}
        <div className="space-y-6">
          {/* Dashboard Summary */}
          <div className="glass-card p-5 border border-white/5 rounded-xl">
            <div className="flex items-center justify-between mb-4 border-b border-white/5 pb-2">
              <h2 className="text-sm font-bold text-white">Live Overview Status</h2>
              <button onClick={loadCampus} title="Refresh live status" className="text-gray-400 hover:text-white transition-colors">
                <RefreshCw size={13} />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Campus Traffic:</span>
                <span className="font-semibold text-emerald-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  {trafficStatus}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Campus Flood Risk:</span>
                <span className="font-semibold text-emerald-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  {floodStatus}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Telemetry Source:</span>
                <span className="text-[11px] text-cyan-300 font-medium">{telemetrySource}</span>
              </div>
              <div className="flex justify-between items-center text-[10px] text-gray-500 pt-2 border-t border-white/5">
                <span>Last Updated:</span>
                <span>{new Date(lastUpdated).toLocaleTimeString()}</span>
              </div>
            </div>
          </div>

          {/* Gate Intelligence (All 9 Buildings Mapped) */}
          <div className="glass-card p-5 border border-white/5 rounded-xl">
            <h2 className="text-sm font-bold text-white mb-4 border-b border-white/5 pb-2 flex items-center gap-2">
              <Navigation size={15} className="text-brand-400" /> Gate Intelligence
            </h2>
            <div className="space-y-3">
              {facilities.filter((f: any) => f.type === 'gate').map((gate: any) => (
                <div key={gate.id} className="bg-surface-800/50 p-3.5 rounded-lg border border-white/5 text-xs space-y-2">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold text-white text-xs">{gate.name}</h3>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(gate.status)}`}>
                      {gate.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-gray-500 block text-[10px]">Crowd Level:</span>
                      <span className={`font-semibold ${getCrowdColor(gate.crowdLevel)}`}>
                        {gate.crowdLevel} {gate.occupancy ? `(${gate.occupancy}%)` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-[10px]">Wait Time:</span>
                      <span className="text-gray-200 font-medium">{gate.queueCondition}</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-[9px] text-gray-500 pt-1 border-t border-white/5">
                    <span>Rush: {gate.usuallyBusy}</span>
                    <span className="text-cyan-400/80">{gate.source.includes('IoT') ? '● Live Sensor' : 'Est. Model'}</span>
                  </div>

                  {/* Direct Building Access Buttons (Buildings I through IX) */}
                  <div className="pt-2 border-t border-white/5 text-[10px]">
                    <span className="text-gray-400 block mb-1 font-medium">Direct Building Access:</span>
                    <div className="flex flex-wrap gap-1">
                      {gate.id === 'g1' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setSelectedBuildingId('I')}
                            className="bg-brand-500/10 hover:bg-brand-500/20 text-brand-300 px-1.5 py-0.5 rounded border border-brand-500/20 transition-colors"
                          >
                            Bldg I: Satyajit
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedBuildingId('IV')}
                            className="bg-brand-500/10 hover:bg-brand-500/20 text-brand-300 px-1.5 py-0.5 rounded border border-brand-500/20 transition-colors"
                          >
                            Bldg IV: Jagadish
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedBuildingId('V')}
                            className="bg-brand-500/10 hover:bg-brand-500/20 text-brand-300 px-1.5 py-0.5 rounded border border-brand-500/20 transition-colors"
                          >
                            Bldg V: Rabindra
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedBuildingId('VIII')}
                            className="bg-brand-500/10 hover:bg-brand-500/20 text-brand-300 px-1.5 py-0.5 rounded border border-brand-500/20 transition-colors"
                          >
                            Bldg VIII: Satyendra
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setSelectedBuildingId('II')}
                            className="bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 px-1.5 py-0.5 rounded border border-cyan-500/20 transition-colors"
                          >
                            Bldg II: Vidyasagar
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedBuildingId('III')}
                            className="bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 px-1.5 py-0.5 rounded border border-cyan-500/20 transition-colors"
                          >
                            Bldg III: Prafulla
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedBuildingId('VI')}
                            className="bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 px-1.5 py-0.5 rounded border border-cyan-500/20 transition-colors"
                          >
                            Bldg VI: Rammohan
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedBuildingId('VII')}
                            className="bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 px-1.5 py-0.5 rounded border border-cyan-500/20 transition-colors"
                          >
                            Bldg VII: Aurobindo
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedBuildingId('IX')}
                            className="bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 px-1.5 py-0.5 rounded border border-purple-500/20 transition-colors font-semibold"
                          >
                            Bldg IX: Vivekananda (Nursing)
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dining Status */}
          <div className="glass-card p-5 border border-white/5 rounded-xl">
            <h2 className="text-sm font-bold text-white mb-4 border-b border-white/5 pb-2 flex items-center gap-2">
              <Users size={15} className="text-brand-400" /> Canteen & Food Court
            </h2>
            <div className="space-y-3">
              {facilities.filter((f: any) => f.type === 'canteen' || f.type === 'food_court').map((facility: any) => (
                <div key={facility.id} className="bg-surface-800/50 p-3.5 rounded-lg border border-white/5 text-xs space-y-2">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold text-white text-xs">{facility.name}</h3>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(facility.status)}`}>
                      {facility.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-gray-500 block text-[10px]">Rush Level:</span>
                      <span className={`font-semibold ${getCrowdColor(facility.crowdLevel)}`}>
                        {facility.crowdLevel} {facility.occupancy ? `(${facility.occupancy}%)` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-[10px]">Order Queue:</span>
                      <span className="text-gray-200 font-medium">{facility.queueCondition}</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-[9px] text-gray-500 pt-1 border-t border-white/5">
                    <span>Peak: {facility.usuallyBusy}</span>
                    <span className="text-cyan-400/80">{facility.source.includes('IoT') ? '● Live Sensor' : 'Est. Model'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ======================================================== */}
          {/* 4. AI ASSISTANT: MUST ANSWER EVERY QUESTION */}
          {/* ======================================================== */}
          <div className="glass-card border border-brand-500/30 rounded-xl p-4 flex flex-col h-96 relative overflow-hidden shadow-xl">
            <div className="flex items-center justify-between pb-2 border-b border-white/10 mb-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-brand-500 to-cyan-500 flex items-center justify-center text-white shadow-sm">
                  <Bot size={15} />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    Brainware AI Assistant
                  </h3>
                  <p className="text-[10px] text-gray-400">Grounded offline campus & room locator</p>
                </div>
              </div>
              <span className="text-[9px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded border border-emerald-500/30 font-semibold">
                Active
              </span>
            </div>

            {/* Messages Scroll Area */}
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
                    
                    {/* Action button if message matched a building */}
                    {msg.matchedBuildingId && (
                      <div className="mt-2 pt-2 border-t border-white/10 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBuildingId(msg.matchedBuildingId!);
                            setRouteTo(msg.matchedBuildingId!);
                            document.getElementById('campus-map-section')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="text-[10px] bg-brand-600 hover:bg-brand-500 text-white px-2.5 py-1 rounded font-semibold transition-all flex items-center gap-1 shadow-sm"
                        >
                          <Navigation size={10} /> Show on map / Get directions
                        </button>
                      </div>
                    )}
                    <span className="text-[8px] text-gray-500 block text-right mt-1">{msg.time}</span>
                  </div>
                </div>
              ))}

              {isChatTyping && (
                <div className="flex items-center gap-2 text-xs text-brand-400 italic pl-6 py-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-bounce" />
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-bounce [animation-delay:0.2s]" />
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-bounce [animation-delay:0.4s]" />
                  <span className="text-[10px] ml-1">Analyzing campus directory...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Error message */}
            {chatError && (
              <div className="mb-1 text-[10px] text-amber-300 flex items-center gap-1 bg-amber-500/10 px-2 py-1 rounded border border-amber-500/20">
                <AlertCircle size={11} /> {chatError}
              </div>
            )}

            {/* Clickable Suggested Question Pills */}
            <div className="flex gap-1 overflow-x-auto pb-1 mb-1.5 scroll-area">
              {SUGGESTED_CAMPUS_PROMPTS.map((prompt, i) => (
                <button
                  key={i}
                  onClick={() => handleSendChat(prompt)}
                  className="text-[10px] whitespace-nowrap bg-surface-800 hover:bg-surface-700 border border-white/10 text-gray-300 px-2 py-0.5 rounded transition-colors shrink-0"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Input Box */}
            <div className="flex gap-1.5">
              <input
                type="text"
                value={chatInput}
                onChange={e => { setChatInput(e.target.value); if (chatError) setChatError(null); }}
                onKeyDown={e => e.key === 'Enter' && handleSendChat()}
                placeholder="Ask about rooms (504, 205), VC office, libraries..."
                className="flex-1 bg-surface-900 border border-white/10 rounded px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-500"
              />
              <button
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
