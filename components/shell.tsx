'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Flag,
  House,
  MoreHorizontal,
  Settings,
  SunMoon,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  DESTINATIONS,
  MOBILE_PRIMARY,
  destinationFor,
  destinationHref,
  type DestinationId,
} from '../lib/navigation';
import { repository } from '../lib/repository';
import { ThemeProvider, useTheme, type ThemeChoice } from './theme';

const ICONS: Record<DestinationId, LucideIcon> = {
  home: House,
  practice: ClipboardList,
  athletes: Users,
  planning: CalendarDays,
  intelligence: Activity,
  competition: Flag,
  operations: Settings,
};

// Persistent coach context shared across destinations (UX-001). Only the athlete is held for now;
// season, week and date are fixed for the fictional review snapshot.
interface CoachContext {
  athleteId: string;
  setAthleteId: (id: string) => void;
}
const Context = createContext<CoachContext>({ athleteId: 'avery', setAthleteId: () => {} });
export const useCoachContext = () => useContext(Context);

export const SNAPSHOT_LABEL = '2027 season · Week 7 · July 13 · Fictional review snapshot';

function profileAthleteId(pathname: string): string | null {
  const m = pathname.match(/^\/athletes\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : null;
}

function Crumb({ pathname }: { pathname: string }) {
  const profileId = profileAthleteId(pathname);
  const athlete = profileId ? repository.get(profileId) : undefined;
  const label = athlete
    ? 'Athletes / ' + athlete.name
    : pathname.startsWith('/reference/')
      ? 'Development tools'
      : destinationFor(pathname)?.label;
  return (
    <div className="crumb">
      North Atlanta XC <ChevronRight size={13} /> {label}
    </div>
  );
}

function AppearanceSelect() {
  const { choice, setChoice } = useTheme();
  return (
    <label>
      <SunMoon size={17} />
      <select
        aria-label="Appearance"
        value={choice}
        onChange={(e) => setChoice(e.target.value as ThemeChoice)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}

/** Page title block with the persistent athlete selector. */
export function PageIntro({ title }: { title: string }) {
  const { athleteId, setAthleteId } = useCoachContext();
  const pathname = usePathname();
  const router = useRouter();
  const onProfile = profileAthleteId(pathname) !== null;
  return (
    <section className="intro">
      <div>
        <small className="eyebrow">EOS CROSS COUNTRY / COMMERCIAL EXPERIENCE</small>
        <h1>{title}</h1>
        <p>{SNAPSHOT_LABEL}</p>
      </div>
      <select
        aria-label="Athlete"
        value={athleteId}
        onChange={(e) => {
          setAthleteId(e.target.value);
          if (onProfile) router.replace(`/athletes/${e.target.value}/${location.search}`);
        }}
      >
        {repository.list().map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </section>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [athleteId, setAthleteId] = useState('avery');
  const current = destinationFor(pathname);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);
  const profileId = profileAthleteId(pathname);
  const contextAthlete = profileId && repository.get(profileId) ? profileId : athleteId;

  return (
    <ThemeProvider>
      <Context.Provider value={{ athleteId: contextAthlete, setAthleteId }}>
        <div className="shell">
          <aside>
            <div className="brand">
              <b>
                EMPOWER<span> /</span>
              </b>
              <small>EXPERIENCE FRAMEWORK</small>
            </div>
            <nav id="coach-nav" className={menu ? 'open' : ''} aria-label="Coach destinations">
              <small>WORKSPACE</small>
              {DESTINATIONS.map(({ id, label, href }) => {
                const Icon = ICONS[id];
                const active = current?.id === id && !pathname.startsWith('/reference/');
                return (
                  <Link
                    key={id}
                    href={href}
                    className={active ? 'active' : ''}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setMenu(false)}
                  >
                    <Icon size={17} />
                    {label}
                    <ChevronRight size={14} />
                  </Link>
                );
              })}
            </nav>
            <div className="side-program">
              <b>NAXC</b>
              <small>WARRIORS · CROSS COUNTRY</small>
              <p>
                More Than Miles.
                <br />
                Championship Standards.
                <br />
                Character for Life.
              </p>
            </div>
            <div className="side-foot">
              <span className="dot" /> EEF-007R / LOCAL REVIEW
            </div>
          </aside>
          <main>
            <header>
              <Crumb pathname={pathname} />
              <AppearanceSelect />
            </header>
            {children}
            <div className="mobile-bottom" role="navigation" aria-label="Mobile navigation">
              {MOBILE_PRIMARY.map(({ id, label, href }) => {
                const Icon = ICONS[id];
                return (
                  <Link
                    key={id}
                    href={href ?? destinationHref(id)}
                    onClick={() => setMenu(false)}
                    aria-current={
                      current?.id === id && !pathname.startsWith('/reference/') ? 'page' : undefined
                    }
                  >
                    <Icon size={18} aria-hidden="true" />
                    {label}
                  </Link>
                );
              })}
              {/* The single mobile menu: opens all seven destinations as a sheet above this bar. */}
              <button aria-expanded={menu} aria-controls="coach-nav" onClick={() => setMenu((v) => !v)}>
                <MoreHorizontal size={18} aria-hidden="true" />
                More
              </button>
            </div>
            <footer>
              <Link href="/reference/design/">Design reference</Link>
              <Link href="/reference/charts/">Chart reference</Link>
              <CheckCircle2 size={14} /> EEF-007R · Engineering candidate · No live athlete records
            </footer>
          </main>
        </div>
      </Context.Provider>
    </ThemeProvider>
  );
}
