import type { JSX } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useState, useEffect, useRef } from 'react';
import { useAppStore } from '../../lib/store';
import { api } from '../../lib/api';
import { ErrorBoundary } from '../components/error-boundary';

interface HealthData {
  status: string;
  version: string;
  stats: { matches: number; players: number; analyses: number };
}

interface SyncStatus {
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastResult: { synced: number; analyzed: number } | null;
}

const NAV_ICONS: Record<string, JSX.Element> = {
  '/dashboard': (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75" />
    </svg>
  ),
  '/profile': (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
    </svg>
  ),
  '/matches': (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
    </svg>
  ),
  '/trends': (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
    </svg>
  ),
  '/champ-select': (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
    </svg>
  ),
  '/settings': (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 010 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 010-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
};

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Inicio' },
  { to: '/profile', label: 'Perfil' },
  { to: '/matches', label: 'Historial' },
  { to: '/trends', label: 'Progreso' },
  { to: '/champ-select', label: 'Pregame' },
  { to: '/settings', label: 'Ajustes' },
];

function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    void Notification.requestPermission();
  }
}

function showNotification(title: string, body: string) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/icons/128x128.png' });
  }
}

export function AppLayout() {
  const player = useAppStore((s) => s.activePlayer);
  const setActivePlayer = useAppStore((s) => s.setActivePlayer);
  const recentAccounts = useAppStore((s) => s.recentAccounts);
  const navigate = useNavigate();
  const [showAccounts, setShowAccounts] = useState(false);
  const [startupTimeout, setStartupTimeout] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === 'true');
  const lastSeenSyncAt = useRef<string | null>(null);

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: () => api.get<HealthData>('/health'),
    refetchInterval: 10_000,
    retry: 5,
    retryDelay: 2000,
  });

  const { data: syncStatus } = useQuery({
    queryKey: ['sync-status-layout'],
    queryFn: () => api.get<SyncStatus>('/sync/status'),
    refetchInterval: 30_000,
    retry: false,
    enabled: !!health,
  });

  // Request notification permission once on mount
  useEffect(() => {
    requestNotificationPermission();
  }, []);

  // Notify when auto-sync finds new analyzed matches
  useEffect(() => {
    if (!syncStatus?.lastSyncAt) return;
    if (lastSeenSyncAt.current === syncStatus.lastSyncAt) return;
    lastSeenSyncAt.current = syncStatus.lastSyncAt;

    const analyzed = syncStatus.lastResult?.analyzed ?? 0;
    const synced = syncStatus.lastResult?.synced ?? 0;
    if (analyzed > 0) {
      showNotification(
        'LoL Coach — nuevas partidas',
        `${analyzed} partida${analyzed > 1 ? 's' : ''} analizadas automáticamente.`,
      );
    } else if (synced > 0) {
      showNotification(
        'LoL Coach — nuevas partidas',
        `${synced} partida${synced > 1 ? 's' : ''} descargadas.`,
      );
    }
  }, [syncStatus?.lastSyncAt, syncStatus?.lastResult]);

  useEffect(() => {
    const t = setTimeout(() => setStartupTimeout(true), 20_000);
    return () => clearTimeout(t);
  }, []);

  // Startup loading screen
  if (!health) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center space-y-4">
          {!startupTimeout ? (
            <>
              <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-text-muted text-sm">Iniciando servicio...</p>
            </>
          ) : (
            <>
              <p className="text-error font-medium">El servicio no responde</p>
              <p className="text-text-muted text-xs max-w-xs">
                Asegúrate de que Node.js está instalado y el servicio puede arrancar en el puerto 7654.
              </p>
              <button
                onClick={() => window.location.reload()}
                className="bg-accent text-black px-4 py-2 rounded text-sm font-medium"
              >
                Reintentar
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  function handleSwitchAccount() {
    setActivePlayer(null);
    navigate('/');
  }

  const serviceOk = health.status === 'ok';

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem('sidebar-collapsed', String(next));
  }

  return (
    <div className="flex h-screen">
      <aside className={`${collapsed ? 'w-14' : 'w-52'} bg-surface border-r border-border flex flex-col transition-all duration-200 flex-shrink-0`}>
        {/* Header */}
        <div className="h-14 border-b border-border flex items-center justify-between px-3 flex-shrink-0">
          {!collapsed && <span className="text-accent font-bold text-lg">LoL Coach</span>}
          <div className="flex items-center gap-2 ml-auto">
            <div
              className={`w-2 h-2 rounded-full flex-shrink-0 ${serviceOk ? 'bg-green-400' : 'bg-red-500'} ${syncStatus?.isSyncing ? 'animate-pulse' : ''}`}
              title={serviceOk ? (syncStatus?.isSyncing ? 'Sincronizando...' : 'Servicio activo') : 'Error en servicio'}
            />
            <button
              onClick={toggleCollapsed}
              className="text-text-muted hover:text-text transition-colors p-1 rounded hover:bg-surface-2"
              title={collapsed ? 'Expandir sidebar' : 'Colapsar sidebar'}
            >
              <svg className={`w-4 h-4 transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
              </svg>
            </button>
          </div>
        </div>

        {/* Player info */}
        {player && !collapsed && (
          <div className="px-3 py-2 border-b border-border">
            <p className="text-sm font-medium truncate">
              {player.riotGameName}<span className="text-text-muted">#{player.riotTagLine}</span>
            </p>
            <p className="text-xs text-text-muted">{player.region}</p>
          </div>
        )}

        <nav className="flex-1 p-2">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2 rounded text-sm mb-1 transition-colors ${
                  collapsed ? 'justify-center' : ''
                } ${
                  isActive
                    ? 'bg-accent text-black font-medium'
                    : 'text-text-muted hover:text-text hover:bg-surface-2'
                }`
              }
            >
              {NAV_ICONS[item.to]}
              {!collapsed && item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-border space-y-1">
          {player && !collapsed && (
            <>
              <button
                onClick={() => setShowAccounts((v) => !v)}
                className="w-full text-left text-xs text-text-muted hover:text-text px-2 py-1 rounded hover:bg-surface-2 flex items-center justify-between"
              >
                <span>Cambiar cuenta</span>
                <span>{showAccounts ? '▴' : '▾'}</span>
              </button>
              {showAccounts && (
                <div className="space-y-1 pt-1">
                  {recentAccounts
                    .filter((a) => a.puuid !== player.puuid)
                    .map((acc) => (
                      <button
                        key={acc.puuid}
                        onClick={() => { setActivePlayer(acc); setShowAccounts(false); navigate('/dashboard'); }}
                        className="w-full text-left text-xs px-2 py-1.5 rounded hover:bg-surface-2 text-text-muted hover:text-text truncate"
                      >
                        {acc.riotGameName}#{acc.riotTagLine}
                        <span className="ml-1 opacity-50">{acc.region}</span>
                      </button>
                    ))}
                  <button
                    onClick={handleSwitchAccount}
                    className="w-full text-left text-xs px-2 py-1.5 rounded hover:bg-surface-2 text-accent"
                  >
                    + Añadir cuenta
                  </button>
                </div>
              )}
            </>
          )}
          {health.version && !collapsed && (
            <p className="text-xs text-text-muted px-2">v{health.version}</p>
          )}
        </div>
      </aside>

      <main className="flex-1 overflow-auto p-6">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}
