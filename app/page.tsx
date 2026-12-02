import { redirect } from 'next/navigation';
import DashboardShell from './components/DashboardShell';
import { hasAuthenticatedSession } from './lib/server/auth';

export const runtime = 'nodejs';

export default async function HomePage() {
  if (!(await hasAuthenticatedSession())) {
    redirect('/login');
  }

  return <DashboardShell />;
}
