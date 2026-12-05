/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  User,
  RefreshCw,
  Check,
  PlusCircle,
  Activity,
  CreditCard,
  BookOpen,
  BarChart3,
  Database,
  Cloud,
  Menu,
  X,
  Sparkles,
  School,
  Calendar,
  ShieldCheck,
  FileText,
  UserCog,
  Users,
  Laptop,
  Gavel
} from 'lucide-react';
import { Profesor } from '../types/convivencia';
import { AuthService } from '../services/authService';
import { StorageService } from '../services/storageService';
import iesLogo from '../assets/images/logo_rectangular_iesbi.png';

interface HeaderProps {
  currentView: string;
  onNavigate: (view: string) => void;
  currentUser: Profesor;
  onSwitchUser?: (profesor: Profesor) => void;
  profesoresDisponibles?: Profesor[];
  pendingSyncCount: number;
  onManualSync?: () => Promise<void>;
  onOpenDriveModal: () => void;
  onOpenSecurityModal?: () => void;
  onOpenManualModal?: () => void;
  onOpenProfileModal?: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onNavigate,
  currentUser,
  pendingSyncCount,
  onManualSync,
  onOpenDriveModal,
  onOpenSecurityModal,
  onOpenManualModal,
  onOpenProfileModal,
  onLogout,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);

  const isAdmin = AuthService.isAdmin(currentUser);
  const isShared = AuthService.isSharedSession();
  const navItems = AuthService.getAllowedNavItems(currentUser);

  // Hueco abajo para que la barra inferior del móvil no tape el final de la página
  useEffect(() => {
    document.body.classList.add('con-barra-inferior');
    return () => document.body.classList.remove('con-barra-inferior');
  }, []);


  // Icons matching each view
  const getViewIcon = (id: string, isHighlighted: boolean) => {
    switch (id) {
      case 'imponer':
        return <PlusCircle className={`w-3.5 h-3.5 ${isHighlighted ? 'text-white' : 'text-sky-600'}`} />;
      case 'mis_partes':
        return <FileText className="w-3.5 h-3.5 text-sky-600" />;
      case 'feed':
        return <Activity className="w-3.5 h-3.5 text-sky-600" />;
      case 'carnet':
        return <CreditCard className="w-3.5 h-3.5 text-sky-600" />;
      case 'pac':
        return <BookOpen className="w-3.5 h-3.5 text-sky-600" />;
      case 'analitica':
        return <BarChart3 className="w-3.5 h-3.5 text-sky-600" />;
      case 'etl':
        return <Database className="w-3.5 h-3.5 text-sky-600" />;
      case 'sanciones':
        return <Gavel className="w-3.5 h-3.5 text-sky-600" />;
      case 'tutoria':
        return <Users className="w-3.5 h-3.5 text-sky-600" />;
      default:
        return <FileText className="w-3.5 h-3.5 text-sky-600" />;
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs transition-all">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between min-h-16 py-1.5 gap-3 flex-wrap">
          
          {/* ========================================================================= */}
          {/* ZONE 1: Warm, friendly branding & School Identity */}
          {/* ========================================================================= */}
          <div className="flex items-center">
            {/* Official School Logo (already contains IES Blas Infante) */}
            <button
              onClick={() => onNavigate(isAdmin ? 'feed' : 'imponer')}
              className="flex items-center text-left group cursor-pointer focus:outline-hidden py-1"
              title="Ir al panel principal - IES Blas Infante"
            >
              <img
                src={iesLogo}
                alt="IES Blas Infante"
                className="h-11 sm:h-12 w-auto object-contain group-hover:scale-105 transition-transform shrink-0"
              />
            </button>

            {/* Badge de Curso Escolar Activo */}
            <div className="hidden md:flex items-center ml-2.5 pl-2.5 border-l border-slate-200">
              <button
                type="button"
                onClick={() => isAdmin && onNavigate('etl')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold transition-all ${
                  isAdmin 
                    ? 'bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200/80 cursor-pointer shadow-2xs' 
                    : 'bg-slate-50 text-slate-600 border border-slate-200/60 cursor-default'
                }`}
                title={isAdmin ? "Cursos escolares (el cambio de curso se hace en el Panel del centro)" : `Curso Escolar ${StorageService.getCursoActual()}`}
              >
                <Calendar className="w-3.5 h-3.5 text-sky-600" />
                <span>Curso {StorageService.getCursoActual()}</span>
              </button>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* ZONE 3: Friendly Actions & User Profile Area */}
          {/* ========================================================================= */}
          <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
            
            {/* Friendly Drive Storage indicator button: visible para administración y botón de refresco en vivo para todos */}
            <div className="flex items-center gap-1">
              {isAdmin && (
                <button
                  onClick={onOpenDriveModal}
                  title="Almacenamiento y sincronización en Google Drive (@g.educaand.es)"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-950 bg-sky-50 hover:bg-sky-100/80 border border-sky-200 rounded-xl transition-all cursor-pointer shadow-2xs"
                >
                  <div className="relative flex items-center">
                    <Cloud className="w-4 h-4 text-sky-600" />
                    <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-emerald-500 rounded-full ring-1 ring-white" />
                  </div>
                  <span className="hidden sm:inline font-semibold">Google Drive</span>
                  {pendingSyncCount > 0 ? (
                    <span className="font-mono text-amber-800 bg-amber-100 px-1.5 py-0.2 rounded text-[10px] font-bold">
                      +{pendingSyncCount}
                    </span>
                  ) : (
                    <span className="hidden sm:inline text-emerald-700 text-[10px] font-bold bg-emerald-100/70 px-1.5 py-0.2 rounded border border-emerald-200">
                      Sincronizado
                    </span>
                  )}
                </button>
              )}

              {!isAdmin && pendingSyncCount > 0 && (
                <span
                  className="font-mono text-amber-800 bg-amber-100 border border-amber-200 px-2 py-1 rounded-lg text-[10px] font-bold"
                  title="Cambios guardados en este navegador que aún no ha confirmado Google Drive. Se envían solos; no cierre la sesión hasta que desaparezca."
                >
                  Guardando… ({pendingSyncCount})
                </span>
              )}

              {onManualSync && (
                <button
                  type="button"
                  disabled={isSyncingNow}
                  onClick={async () => {
                    setIsSyncingNow(true);
                    try {
                      await onManualSync();
                    } finally {
                      setTimeout(() => setIsSyncingNow(false), 600);
                    }
                  }}
                  title="Refrescar datos en tiempo real desde la base de datos de Google Drive (sin caché)"
                  aria-label="Actualizar datos"
                  className="hidden sm:flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-slate-600 hover:text-sky-800 bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 rounded-xl transition-all cursor-pointer shadow-2xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingNow ? 'animate-spin text-sky-600' : ''}`} />
                  <span className="hidden xl:inline text-[11px]">Actualizar</span>
                </button>
              )}
            </div>

            {/* Friendly Security & RGPD Audit button: solo visible para profesorado administrador */}
            {isAdmin && onOpenSecurityModal && (
              <button
                onClick={onOpenSecurityModal}
                title="Batería de Tests de Seguridad y Protección de Datos (RGPD)"
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-emerald-950 bg-emerald-50/70 hover:bg-emerald-100/70 border border-emerald-200/80 rounded-xl transition-all cursor-pointer shadow-2xs"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline font-semibold">Tests RGPD</span>
              </button>
            )}

            {/* Friendly Manual Button (accessible to all teachers and staff) */}
            {onOpenManualModal && (
              <button
                onClick={onOpenManualModal}
                title="Manual de funcionamiento del sistema (Docente y Equipo Directivo)"
                aria-label="Manual"
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-sky-950 bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 rounded-xl transition-all cursor-pointer shadow-2xs"
              >
                <BookOpen className="w-3.5 h-3.5 text-sky-700" />
                <span className="hidden sm:inline">Manual</span>
              </button>
            )}

            {/* Nombre, perfil y «Cerrar sesión» están en la franja de la intranet (src/nucleo/MenuUsuario.tsx) */}

            {/* Mobile Menu Hamburger Button */}
            <div className="lg:hidden">
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                aria-label="Abrir menú"
              >
                <span className="flex flex-col items-center leading-none">
                  {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                  <span className="text-[10px] font-semibold mt-0.5">Más</span>
                </span>
              </button>
            </div>
          </div>
        </div>

            {/* ========================================================================= */}
            {/* ZONE 2: Clean, intuitive navigation bar (Desktop) */}
            {/* ========================================================================= */}
            <nav className="hidden lg:flex flex-wrap items-center justify-center gap-1.5 py-2 border-t border-slate-100">
              {navItems.map((item) => {
                const isActive = currentView === item.id;
                const isImponer = item.id === 'imponer';

                // Friendly distinct treatment for "+ Nuevo Parte"
                if (isImponer) {
                  return (
                    <button
                      key={item.id}
                      onClick={() => onNavigate(item.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-98 ${
                        isActive
                          ? 'bg-sky-700 text-white ring-2 ring-sky-400 ring-offset-1'
                          : 'bg-sky-700 hover:bg-sky-800 text-white hover:shadow-xs'
                      }`}
                      title={item.description}
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-white" />
                      <span>+ Nuevo Parte</span>
                    </button>
                  );
                }

                return (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'text-sky-950 bg-sky-100/90 font-bold border border-sky-200/80 shadow-2xs'
                        : 'text-slate-600 hover:text-sky-900 hover:bg-slate-100/80'
                    }`}
                    title={item.description}
                  >
                    {getViewIcon(item.id, false)}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
      </div>

      {/* ========================================================================= */}
      {/* Friendly Mobile Navigation Drawer */}
      {/* ========================================================================= */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 shadow-lg animate-in slide-in-from-top-2 duration-150 space-y-2">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1">
            Secciones disponibles:
          </div>
          
          <div className="grid grid-cols-1 gap-1.5">
            {navItems.map((item) => {
              const isActive = currentView === item.id;
              const isImponer = item.id === 'imponer';

              if (isImponer) {
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className="flex items-center gap-2 w-full p-2.5 rounded-xl bg-sky-700 text-white font-bold text-xs shadow-xs"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>+ Nuevo Parte de Incidencia</span>
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center justify-between w-full p-2.5 rounded-xl text-xs transition-colors ${
                    isActive
                      ? 'bg-sky-50 text-sky-950 font-bold border border-sky-200'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {getViewIcon(item.id, false)}
                    <span>{item.label}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-normal">
                    {item.description}
                  </span>
                </button>
              );
            })}

            <div className="grid grid-cols-2 gap-1.5 sm:hidden mt-2">
              {onManualSync && (
                <button onClick={async () => { setMobileMenuOpen(false); setIsSyncingNow(true); try { await onManualSync(); } finally { setIsSyncingNow(false); } }}
                  className="flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700">
                  <RefreshCw className="w-4 h-4" /> Actualizar datos
                </button>
              )}
              {onOpenManualModal && (
                <button onClick={() => { setMobileMenuOpen(false); onOpenManualModal(); }}
                  className="flex items-center justify-center gap-2 p-3 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700">
                  <BookOpen className="w-4 h-4" /> Manual
                </button>
              )}
            </div>

            {onOpenProfileModal && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenProfileModal();
                }}
                className="flex items-center gap-2 w-full p-2.5 rounded-xl bg-slate-50 hover:bg-sky-50 text-sky-950 font-bold text-xs border border-slate-200 mt-2"
              >
                <UserCog className="w-4 h-4 text-sky-700" />
                <span>Gestionar mis datos (Perfil Docente)</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Barra inferior en el móvil: las secciones principales siempre a mano, con texto.
          Va fuera de la cabecera (portal) porque su efecto de desenfoque impediría que quedase fija abajo. */}
      {createPortal(<nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-[0_-2px_8px_rgba(0,0,0,0.06)] print:hidden"
        aria-label="Secciones de Convivencia" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex">
          {navItems.slice(0, navItems.length > 4 ? 3 : 4).map((item) => {
            const activo = currentView === item.id;
            return (
              <button key={item.id} onClick={() => { onNavigate(item.id); setMobileMenuOpen(false); window.scrollTo({ top: 0 }); }}
                className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] text-[11px] font-semibold ${
                  item.id === 'imponer' ? (activo ? 'text-white bg-sky-700' : 'text-white bg-sky-700') : activo ? 'text-sky-800 bg-sky-50' : 'text-slate-600'}`}
                aria-current={activo ? 'page' : undefined}>
                {item.id === 'imponer' ? <PlusCircle className="w-5 h-5" /> : getViewIcon(item.id, false)}
                <span className="truncate max-w-full px-1">{etiquetaCorta(item.id, item.label)}</span>
              </button>
            );
          })}
          {navItems.length > 4 && (
            <button onClick={() => { setMobileMenuOpen(!mobileMenuOpen); window.scrollTo({ top: 0 }); }}
              className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] text-[11px] font-semibold text-slate-600">
              <Menu className="w-5 h-5" />
              <span>Más</span>
            </button>
          )}
        </div>
      </nav>, document.body)}
    </header>
  );
};

/** Nombres cortos para la barra inferior del móvil. */
function etiquetaCorta(id: string, label: string): string {
  const cortas: Record<string, string> = {
    imponer: 'Nuevo parte', mis_partes: 'Mis partes', pac: 'Aula PAC', tutoria: 'Mi tutoría', feed: 'Partes de hoy',
    carnet: 'Carnet', analitica: 'Estadísticas', sanciones: 'Sanciones', etl: 'Cursos',
  };
  return cortas[id] || label;
}
