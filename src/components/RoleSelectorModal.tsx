import React from 'react';
import { GraduationCap, Briefcase, Users, Route, Globe, ShieldCheck } from 'lucide-react';
import { useApp } from '../context';
import { TRANSLATIONS, LANGUAGE_OPTIONS } from '../data/i18n';
import type { UserRole } from '../types';

export function RoleSelectorModal() {
  const { state, dispatch } = useApp();
  const t = TRANSLATIONS[state.language];

  if (state.role !== null) return null;

  const chooseRole = (role: UserRole) => {
    dispatch({ type: 'SET_ROLE', payload: role });
    dispatch({ type: 'SET_PAGE', payload: 'campus' });
  };

  const roles: Array<{
    id: UserRole;
    title: string;
    desc: string;
    defaultMode: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    {
      id: 'student',
      title: t.roleStudent,
      desc: t.roleStudentDesc,
      defaultMode: 'Default: Walking',
      icon: <GraduationCap size={26} />,
      accent: 'from-blue-600/30 to-cyan-600/20 border-blue-500/40 hover:border-blue-400',
    },
    {
      id: 'faculty',
      title: t.roleFaculty,
      desc: t.roleFacultyDesc,
      defaultMode: 'Default: Driving / Parking',
      icon: <Briefcase size={26} />,
      accent: 'from-purple-600/30 to-indigo-600/20 border-purple-500/40 hover:border-purple-400',
    },
    {
      id: 'visitor',
      title: t.roleVisitor,
      desc: t.roleVisitorDesc,
      defaultMode: 'Default: Walking (Guest)',
      icon: <Users size={26} />,
      accent: 'from-emerald-600/30 to-teal-600/20 border-emerald-500/40 hover:border-emerald-400',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[1000] bg-surface-950/90 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-selector-title"
    >
      <div className="w-full max-w-3xl bg-surface-900 border border-white/10 rounded-2xl shadow-2xl p-6 md:p-8 space-y-6 animate-fade-in">
        {/* Top row: brand & language switch */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-brand-600 to-cyan-500 flex items-center justify-center text-white shadow-lg">
              <Route size={22} />
            </div>
            <div>
              <h1 id="role-selector-title" className="text-xl md:text-2xl font-bold text-white tracking-tight">
                {t.welcomeTitle}
              </h1>
              <p className="text-xs text-gray-400">{t.welcomeSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-surface-800 p-1 rounded-lg border border-white/10 self-start sm:self-auto">
            <Globe size={13} className="text-gray-400 ml-1.5 mr-1" />
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => dispatch({ type: 'SET_LANGUAGE', payload: opt.code })}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  state.language === opt.code
                    ? 'bg-brand-600 text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-white/10 pt-4">
          <p className="text-sm font-semibold text-gray-200 mb-4">{t.chooseRolePrompt}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                id={`role-btn-${r.id}`}
                onClick={() => chooseRole(r.id)}
                className={`text-left p-5 rounded-xl border bg-gradient-to-br ${r.accent} transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl flex flex-col justify-between gap-4`}
              >
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-surface-900/80 border border-white/10 flex items-center justify-center text-white">
                    {r.icon}
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-white">{r.title}</h2>
                    <p className="text-xs text-gray-300 mt-1 leading-relaxed">{r.desc}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-white/10 text-[11px] text-gray-200 font-semibold">
                  <span>{r.defaultMode}</span>
                  <span className="text-white">→</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-400 pt-2 border-t border-white/5">
          <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
          <span>100% key-free OpenStreetMap & OpenFreeMap 3D tiles. You can switch your role anytime from the top header.</span>
        </div>
      </div>
    </div>
  );
}
