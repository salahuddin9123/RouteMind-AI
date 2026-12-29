import React, { useState, useMemo } from 'react';
import { Route, Sparkles, Trash2, AlertTriangle, Clock, MapPin, Plus } from 'lucide-react';
import {
  ALL_WAYPOINTS,
  CAMPUS_GATES,
  OSM_FOOTPATH_AUDIT,
  estimateWalkLeg,
  getWaypointById,
  optimizeStopOrder,
} from '../data/campusConfig';
import buildingsData from '../data/buildings.json';

interface MultiStopPanelProps {
  startId: string;
  selectedStops: string[];
  onChangeStart: (id: string) => void;
  onToggleStop: (id: string) => void;
  onClearStops: () => void;
  onApplyOrder: (orderedIds: string[]) => void;
  pace: 'normal' | 'running-late' | 'after-dark';
}

export function MultiStopPanel({
  startId,
  selectedStops,
  onChangeStart,
  onToggleStop,
  onClearStops,
  onApplyOrder,
  pace,
}: MultiStopPanelProps) {
  const [matrixA, setMatrixA] = useState('GATE1');
  const [matrixB, setMatrixB] = useState('V');

  const optimized = useMemo(() => {
    if (selectedStops.length === 0) return null;
    return optimizeStopOrder(startId || 'GATE1', selectedStops, pace);
  }, [startId, selectedStops, pace]);

  const pairwise = useMemo(() => {
    const a = getWaypointById(matrixA);
    const b = getWaypointById(matrixB);
    if (!a || !b || matrixA === matrixB) return null;
    return {
      from: a,
      to: b,
      normal: estimateWalkLeg(a, b, 'normal'),
      fast: estimateWalkLeg(a, b, 'running-late'),
    };
  }, [matrixA, matrixB]);

  return (
    <div className="space-y-4">
      {/* Multi-stop Route Optimizer */}
      <div className="glass-card p-5 border border-brand-500/20 rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Route size={17} className="text-brand-400" /> Multi-Stop Route Optimizer
            </h2>
            <p className="text-xs text-gray-400">
              Select a start gate/building and 2+ stops — automatically suggests the shortest walking order.
            </p>
          </div>
          {selectedStops.length > 0 && (
            <button
              type="button"
              onClick={onClearStops}
              className="text-xs text-gray-400 hover:text-red-400 flex items-center gap-1"
            >
              <Trash2 size={12} /> Clear stops
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
          <div className="w-full sm:w-64">
            <label className="text-[11px] text-gray-400 block mb-1 font-medium">Start Point</label>
            <select
              value={startId}
              onChange={(e) => onChangeStart(e.target.value)}
              className="w-full bg-surface-800 border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
            >
              {CAMPUS_GATES.map((g) => (
                <option key={g.id} value={g.id}>{g.label}</option>
              ))}
              {(buildingsData as any[]).map((b) => (
                <option key={b.id} value={b.id}>Building {b.romanNumber}: {b.bhavanName}</option>
              ))}
            </select>
          </div>
          <p className="text-[11px] text-gray-400 pb-2">
            Tap buildings below to add/remove stops:
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(buildingsData as any[]).map((b) => {
            const active = selectedStops.includes(b.id);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onToggleStop(b.id)}
                className={`text-[11px] px-2.5 py-1.5 rounded-lg border font-semibold transition-all flex items-center gap-1 ${
                  active
                    ? 'bg-brand-600 text-white border-brand-400 shadow'
                    : 'bg-surface-800 hover:bg-surface-700 text-gray-300 border-white/10'
                }`}
              >
                <Plus size={11} className={active ? 'rotate-45 transition-transform' : ''} />
                {b.romanNumber} · {(b.bhavanName || b.name).replace(/\s*Bhavan\s*/i, '')}
              </button>
            );
          })}
        </div>

        {optimized && optimized.legs.length > 0 && (
          <div className="bg-brand-500/10 border border-brand-500/30 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Sparkles size={14} className="text-cyan-400" />
                Best Suggested Order ({optimized.orderedIds.length} waypoints)
              </div>
              <span className="text-xs font-bold text-cyan-300">
                Est. ~{optimized.totalMeters} m • ~{optimized.totalMinutes} min total
              </span>
            </div>

            <ol className="space-y-1.5 text-xs">
              {optimized.legs.map((leg, i) => (
                <li
                  key={`${leg.from.id}-${leg.to.id}-${i}`}
                  className="flex flex-wrap items-center justify-between gap-2 bg-surface-900/60 border border-white/5 rounded-lg px-3 py-2"
                >
                  <span className="text-white">
                    <span className="text-brand-300 font-bold mr-1.5">{i + 1}.</span>
                    {leg.from.shortLabel} → <strong>{leg.to.shortLabel}</strong>
                  </span>
                  <span className="text-[11px] text-gray-300">
                    ~{leg.meters} m • ~{leg.minutes} min
                  </span>
                </li>
              ))}
            </ol>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[10px] text-amber-300 flex items-center gap-1">
                <AlertTriangle size={11} /> Estimated (straight-line × 1.3; OSM campus footpaths missing)
              </span>
              <button
                type="button"
                onClick={() => onApplyOrder(optimized.orderedIds)}
                className="btn-primary text-xs py-1.5 px-3"
              >
                <MapPin size={12} /> Show Ordered Route on Map
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Walking Time Calculator between any two buildings */}
      <div className="glass-card p-5 border border-white/10 rounded-xl space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Clock size={15} className="text-cyan-400" /> Walking Time Between Any Two Campus Points
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={matrixA}
            onChange={(e) => setMatrixA(e.target.value)}
            className="bg-surface-800 border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
          >
            {ALL_WAYPOINTS.filter((w) => w.kind !== 'parking').map((w) => (
              <option key={`ma-${w.id}`} value={w.id}>{w.label}</option>
            ))}
          </select>
          <select
            value={matrixB}
            onChange={(e) => setMatrixB(e.target.value)}
            className="bg-surface-800 border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
          >
            {ALL_WAYPOINTS.filter((w) => w.kind !== 'parking').map((w) => (
              <option key={`mb-${w.id}`} value={w.id}>{w.label}</option>
            ))}
          </select>
        </div>

        {pairwise && (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-surface-900/70 border border-white/5 rounded-lg p-2.5">
              <p className="text-[10px] text-gray-400 uppercase font-bold">Est. Distance</p>
              <p className="text-sm font-bold text-white">~{pairwise.normal.estimatedMeters} m</p>
            </div>
            <div className="bg-surface-900/70 border border-white/5 rounded-lg p-2.5">
              <p className="text-[10px] text-gray-400 uppercase font-bold">Normal Walk</p>
              <p className="text-sm font-bold text-cyan-300">~{pairwise.normal.minutes} min</p>
            </div>
            <div className="bg-surface-900/70 border border-white/5 rounded-lg p-2.5">
              <p className="text-[10px] text-gray-400 uppercase font-bold">Running Late</p>
              <p className="text-sm font-bold text-orange-300">~{pairwise.fast.minutes} min</p>
            </div>
          </div>
        )}
      </div>

      {/* Honest OSM Footpath Audit */}
      <div className="glass-card p-4 border border-amber-500/30 bg-amber-500/5 rounded-xl space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
            <AlertTriangle size={14} /> OpenStreetMap Footpath Audit (Verified {OSM_FOOTPATH_AUDIT.checkedDate})
          </h3>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/30">
            0 internal footways mapped
          </span>
        </div>
        <p className="text-[11px] text-gray-300 leading-relaxed">
          Queried live OpenStreetMap Overpass API for bbox <code className="text-gray-200">{OSM_FOOTPATH_AUDIT.bbox}</code>. Found <strong>0</strong> `highway=footway/path/pedestrian` ways inside campus and <strong>{OSM_FOOTPATH_AUDIT.untaggedUniversityBuildingsFound}</strong> untagged `building=university` footprints. Because internal footpaths are missing, map lines are drawn as <strong>dashed approximate straight-line guides</strong> rather than guessed walkways.
        </p>
        <ul className="list-disc list-inside text-[11px] text-amber-200/90 space-y-0.5">
          {OSM_FOOTPATH_AUDIT.missingCorridors.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
