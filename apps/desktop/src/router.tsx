import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from './ui/layouts/app-layout';
import { OnboardingPage } from './ui/pages/onboarding';
import { DashboardPage } from './ui/pages/dashboard';
import { MatchListPage } from './ui/pages/match-list';
import { MatchDetailPage } from './ui/pages/match-detail';
import { TrendsPage } from './ui/pages/trends';
import { SettingsPage } from './ui/pages/settings';
import { ChampSelectPage } from './ui/pages/champ-select';
import { ProfilePage } from './ui/pages/profile';
import { ChampionDetailPage } from './ui/pages/champion-detail';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const router: any = createBrowserRouter([
  {
    path: '/',
    element: <OnboardingPage />,
  },
  {
    element: <AppLayout />,
    children: [
      { path: '/dashboard', element: <DashboardPage /> },
      { path: '/matches', element: <MatchListPage /> },
      { path: '/matches/:matchId', element: <MatchDetailPage /> },
      { path: '/trends', element: <TrendsPage /> },
      { path: '/profile', element: <ProfilePage /> },
      { path: '/profile/:puuid', element: <ProfilePage /> },
      { path: '/champions/:name', element: <ChampionDetailPage /> },
      { path: '/champ-select', element: <ChampSelectPage /> },
      { path: '/settings', element: <SettingsPage /> },
    ],
  },
]);
