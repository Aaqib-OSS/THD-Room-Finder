import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { AppBar, Button, ConfirmDialog, SegmentedControl, Snackbar, Switch } from '../../components';
import { IconChevronDown, IconChevronRight, IconExternal, IconGitHub, IconGlobe, IconInfo } from '../../components/icons';
import { focusNotifier } from '../../data/focusNotifier';
import type { NotifyPermission } from '../../data/focusNotifier';
import { exportHistory } from '../../domain/focusHistory';
import { useFocusHistory } from '../focus/FocusHistoryContext';
import { RhythmSheet } from '../focus/RhythmSheet';
import { SoundSheet } from '../focus/SoundSheet';
import { soundName, useSoundPreference } from '../focus/soundPreference';
import type { SoundPlace } from '../focus/soundPreference';
import { useRhythmPreference } from '../focus/rhythmPreference';
import { useQuietPreference } from '../focus/useFocusSignals';
import { rhythmLine, rhythmName } from '../focus/sessionView';
import { SetupSheet } from './SetupSheet';
import { useStudyProfile } from './StudyProfileContext';
import type { Accent, Theme } from '../../lib/theme';
import { useTheme } from '../../lib/theme';
import { useMapPrefs } from '../../lib/mapPrefs';
import { useI18n } from '../../i18n';
import { Page } from '../shared/ui';
import { OPERATOR, shortUrl, websiteIn } from '../legal/operator';

/**
 * Settings behind the Profile gear (D2): a plain grouped list, one setting per
 * row, at least 56 px tall. Values wrap rather than truncate, so German fits.
 * Study profile and account appear when the focus service is configured.
 * Focus holds the default rhythm (ADR 0004); the focus history group exports,
 * imports and clears the device-only history.
 */
const card = {
  background: 'var(--md-surface)',
  borderRadius: 'var(--radius-l)',
  boxShadow: 'var(--md-shadow-1)',
  padding: '4px 16px',
  display: 'flex',
  flexDirection: 'column',
} as const;

/**
 * A group of settings. With a `summary` it starts folded: one row with the
 * group's name and what is set now, which opens the rows on a press. Settings
 * then opens as a short list a student can take in at once, with the things
 * changed rarely (focus, appearance, history) one press away.
 */
export function SettingsGroup({ title, summary, children }: { title: string; summary?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const body = useId();
  if (summary === undefined) {
    return (
      <section aria-label={title} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        <h2
          style={{
            margin: 0,
            padding: '0 var(--space-1)',
            fontSize: 'var(--title-small-size)',
            fontWeight: 500,
            color: 'var(--md-primary)',
          }}
        >
          {title}
        </h2>
        <div style={card}>{children}</div>
      </section>
    );
  }
  return (
    <section aria-label={title} style={card}>
      <h2 style={{ margin: 0, font: 'inherit' }}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={body}
          onClick={() => setOpen((o) => !o)}
          style={{
            width: '100%',
            minHeight: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            padding: '10px 0',
            background: 'none',
            border: 'none',
            font: 'inherit',
            color: 'inherit',
            textAlign: 'left',
            cursor: 'pointer',
          }}
        >
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 'var(--body-large-size)', color: 'var(--md-on-surface)' }}>{title}</span>
            {!open && (
              <span style={{ display: 'block', fontSize: 'var(--body-medium-size)', color: 'var(--md-on-surface-variant)' }}>
                {summary}
              </span>
            )}
          </span>
          <span
            style={{
              display: 'flex',
              color: 'var(--md-on-surface-variant)',
              transform: open ? 'rotate(180deg)' : 'none',
            }}
          >
            <IconChevronDown />
          </span>
        </button>
      </h2>
      {open && (
        <div id={body} style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid var(--md-outline-variant)' }}>
          {children}
        </div>
      )}
    </section>
  );
}

/** A whole row that is a link: an icon, a label with a line under it, and where it leads. */
function LinkRow({ icon, label, sub, to, href, divider = false }: {
  icon: ReactNode;
  label: string;
  sub: string;
  /** A screen in the app, or … */
  to?: string;
  /** … another site, opened in a new tab. */
  href?: string;
  divider?: boolean;
}) {
  const style = {
    minHeight: 56,
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    padding: '10px 0',
    color: 'inherit',
    textDecoration: 'none',
    borderTop: divider ? '1px solid var(--md-outline-variant)' : 'none',
  } as const;
  const content = (
    <>
      <span style={{ display: 'flex', color: 'var(--md-on-surface-variant)' }}>{icon}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 'var(--body-large-size)', color: 'var(--md-on-surface)' }}>{label}</span>
        <span style={{ display: 'block', fontSize: 'var(--body-medium-size)', color: 'var(--md-on-surface-variant)' }}>{sub}</span>
      </span>
      <span style={{ display: 'flex', color: 'var(--md-on-surface-variant)' }}>
        {to ? <IconChevronRight size={20} /> : <IconExternal size={20} />}
      </span>
    </>
  );
  return to ? (
    <Link to={to} style={style}>{content}</Link>
  ) : (
    <a href={href} target="_blank" rel="noreferrer" style={style}>{content}</a>
  );
}

export function SettingsRow({ label, sub, children, divider = false }: {
  label: string;
  sub?: ReactNode;
  children?: ReactNode;
  divider?: boolean;
}) {
  return (
    <div
      style={{
        minHeight: 56,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px 16px',
        padding: '10px 0',
        borderTop: divider ? '1px solid var(--md-outline-variant)' : 'none',
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 'var(--body-large-size)', color: 'var(--md-on-surface)' }}>{label}</div>
        {sub && <div style={{ fontSize: 'var(--body-medium-size)', color: 'var(--md-on-surface-variant)' }}>{sub}</div>}
      </div>
      {children}
    </div>
  );
}

function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/** Export, import and clear the focus history (#38); signed in, it syncs (#89). */
function HistoryGroup({ onMessage }: { onMessage: (m: string) => void }) {
  const { t } = useI18n();
  const { entries, syncedWith, importFile, clear } = useFocusHistory();
  const canSync = useStudyProfile().available;
  const [confirm, setConfirm] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const added = await importFile(await readText(file));
      onMessage(
        t(
          added === 1 ? '1 session imported' : `${added} sessions imported`,
          added === 1 ? '1 Session importiert' : `${added} Sessions importiert`,
        ),
      );
    } catch {
      onMessage(t("That file isn't a focus history export.", 'Diese Datei ist kein exportierter Fokus-Verlauf.'));
    }
    if (input.current) input.current.value = '';
  };

  return (
    <SettingsGroup
      title={t('Focus history', 'Fokus-Verlauf')}
      summary={t(entries.length === 1 ? '1 session' : `${entries.length} sessions`, entries.length === 1 ? '1 Session' : `${entries.length} Sessions`)}
    >
      <SettingsRow
        label={
          syncedWith
            ? t('Synced with your account', 'Mit deinem Konto synchronisiert')
            : t('Stored on this device only', 'Nur auf diesem Gerät gespeichert')
        }
        sub={
          syncedWith
            ? t(
                `${entries.length} sessions, on every device you sign in on. Only dates and minutes sync; rooms stay on this device.`,
                `${entries.length} Sessions, auf jedem Gerät, auf dem du angemeldet bist. Nur Datum und Minuten werden synchronisiert; Räume bleiben auf diesem Gerät.`,
              )
            : canSync
              ? t(
                  `${entries.length} sessions. Sign in to keep them on all your devices, or export them before you switch phones.`,
                  `${entries.length} Sessions. Melde dich an, um sie auf all deinen Geräten zu haben, oder exportiere sie, bevor du das Handy wechselst.`,
                )
              : t(
                  `${entries.length} sessions. Export them before you switch phones.`,
                  `${entries.length} Sessions. Exportiere sie, bevor du das Handy wechselst.`,
                )
        }
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '4px 0 12px' }}>
        <Button
          variant="tonal"
          disabled={entries.length === 0}
          onClick={() =>
            downloadText(exportHistory(entries, new Date()), `thd-focus-history-${new Date().toISOString().slice(0, 10)}.json`)
          }
        >
          {t('Export', 'Exportieren')}
        </Button>
        <Button variant="tonal" onClick={() => input.current?.click()}>
          {t('Import', 'Importieren')}
        </Button>
        <Button
          variant="text"
          disabled={entries.length === 0}
          onClick={() => setConfirm(true)}
          style={{ color: 'var(--md-error)' }}
        >
          {t('Clear history', 'Verlauf löschen')}
        </Button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          aria-label={t('Import focus history file', 'Datei mit Fokus-Verlauf importieren')}
          onChange={(e) => onFile(e.target.files?.[0])}
          style={{ display: 'none' }}
        />
      </div>
      <ConfirmDialog
        open={confirm}
        tone="danger"
        title={t('Clear focus history?', 'Fokus-Verlauf löschen?')}
        body={
          syncedWith
            ? t(
                'Every session is removed from this device and your account, and your focus graph starts empty. Other devices keep their copy until you clear it there too. Export first if you want to keep it.',
                'Alle Sessions werden von diesem Gerät und aus deinem Konto entfernt und dein Fokus-Verlauf beginnt leer. Andere Geräte behalten ihre Kopie, bis du sie dort auch löschst. Exportiere ihn vorher, wenn du ihn behalten willst.',
              )
            : t(
                'Every session on this device is removed and your focus graph starts empty. Export first if you want to keep it.',
                'Alle Sessions auf diesem Gerät werden entfernt und dein Fokus-Verlauf beginnt leer. Exportiere ihn vorher, wenn du ihn behalten willst.',
              )
        }
        confirmLabel={t('Clear', 'Löschen')}
        cancelLabel={t('Cancel', 'Abbrechen')}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false);
          try {
            await clear();
            onMessage(t('Focus history cleared', 'Fokus-Verlauf gelöscht'));
          } catch {
            onMessage(t("Couldn't reach your account. Nothing was cleared; try again online.", 'Dein Konto war nicht erreichbar. Nichts wurde gelöscht; versuch es online noch einmal.'));
          }
        }}
      />
    </SettingsGroup>
  );
}

/** Study profile and account rows (#18, D2). */
function ProfileGroups({ onMessage }: { onMessage: (m: string) => void }) {
  const { t, locale } = useI18n();
  const profile = useStudyProfile();
  const [setup, setSetup] = useState(false);
  const [confirm, setConfirm] = useState(false);
  if (!profile.available) return null;
  const id = profile.identity;
  const signedIn = Boolean(profile.email);
  const sheet = <SetupSheet open={setup} onClose={() => setSetup(false)} onDone={onMessage} />;

  if (!signedIn || !id) {
    return (
      <SettingsGroup title={t('Study profile', 'Studienprofil')}>
        <SettingsRow
          label={t('Set Up Study Profile', 'Studienprofil einrichten')}
          sub={t(
            'Share sessions with your batch. Public needs a study profile.',
            'Teile Sessions mit deinem Jahrgang. Öffentlich braucht ein Studienprofil.',
          )}
        >
          <Button variant="tonal" onClick={() => setSetup(true)}>
            {t('Set Up', 'Einrichten')}
          </Button>
        </SettingsRow>
        {sheet}
      </SettingsGroup>
    );
  }

  const programmeName = profile.programme
    ? locale === 'de'
      ? profile.programme.nameDe
      : profile.programme.nameEn
    : t('Other / not listed', 'Anderer / nicht gelistet');
  return (
    <>
      <SettingsGroup title={t('Study profile', 'Studienprofil')}>
        <SettingsRow label={t('Programme', 'Studiengang')} sub={programmeName} />
        <SettingsRow label={t('Batch', 'Jahrgang')} sub={profile.batch ?? t('Private only', 'Nur privat')} divider />
        <SettingsRow label={t('Display name', 'Anzeigename')} sub={id.displayName ?? t('Not set', 'Nicht gesetzt')} divider />
        <SettingsRow
          label={t('Default mode', 'Standardmodus')}
          sub={
            id.defaultVisibility === 'public'
              ? t(`Public: ${profile.batch} sees you and can join.`, `Öffentlich: ${profile.batch} sieht dich und kann beitreten.`)
              : t('Private: others see that someone is focusing here, not who.', 'Privat: Andere sehen, dass hier jemand lernt – aber nicht wer.')
          }
          divider
        />
        <div style={{ padding: '4px 0 12px' }}>
          <Button variant="tonal" onClick={() => setSetup(true)}>
            {t('Edit Study Profile', 'Studienprofil bearbeiten')}
          </Button>
        </div>
        {sheet}
      </SettingsGroup>
      <SettingsGroup title={t('Account', 'Konto')}>
        <SettingsRow label={t('Signed in as', 'Angemeldet als')} sub={profile.email} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '4px 0 12px' }}>
          <Button variant="tonal" onClick={() => profile.signOut()}>
            {t('Sign Out', 'Abmelden')}
          </Button>
          <Button variant="text" onClick={() => setConfirm(true)} style={{ color: 'var(--md-error)' }}>
            {t('Delete Profile', 'Profil löschen')}
          </Button>
        </div>
        <ConfirmDialog
          open={confirm}
          tone="danger"
          title={t('Delete study profile?', 'Studienprofil löschen?')}
          body={t(
            'Your profile and any public session are removed. Your focus graph stays on this device.',
            'Dein Profil und laufende öffentliche Sessions werden entfernt. Dein Fokus-Verlauf bleibt auf diesem Gerät.',
          )}
          confirmLabel={t('Delete', 'Löschen')}
          cancelLabel={t('Cancel', 'Abbrechen')}
          onCancel={() => setConfirm(false)}
          onConfirm={async () => {
            setConfirm(false);
            try {
              await profile.remove();
              onMessage(t('Study profile deleted', 'Studienprofil gelöscht'));
            } catch {
              onMessage(t("Couldn't delete the profile. Try again online.", 'Profil konnte nicht gelöscht werden. Versuche es online erneut.'));
            }
          }}
        />
      </SettingsGroup>
    </>
  );
}

function Swatch({ accent, dark }: { accent: Accent; dark: boolean }) {
  // The swatch shows the ramp's strongest step for that graph colour. Accent
  // ramps resolve per theme only where data-theme and data-accent meet.
  return (
    <span
      aria-hidden="true"
      data-theme={dark ? 'dark' : 'light'}
      data-accent={accent === 'violet' ? undefined : accent}
      style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--md-graph-4)', display: 'inline-block' }}
    />
  );
}

/** Focus: the rhythm new sessions start with, the sounds per place
 *  (ADR 0012) and notifications (ADR 0004). */
function FocusGroup() {
  const { t } = useI18n();
  const [rhythm, setRhythm] = useRhythmPreference();
  const [open, setOpen] = useState(false);
  const [sounds, setSound] = useSoundPreference();
  const [soundFor, setSoundFor] = useState<SoundPlace | null>(null);
  const notifier = focusNotifier();
  const [permission, setPermission] = useState<NotifyPermission | null>(null);
  const [quiet, setQuiet] = useQuietPreference();
  const { batch } = useStudyProfile();
  const [exact, setExact] = useState(true);

  useEffect(() => {
    const check = () => {
      notifier.permission().then(setPermission, () => setPermission('denied'));
      notifier.exactAlarms().then(setExact, () => setExact(true));
    };
    check();
    // Coming back from the system settings.
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [notifier]);

  return (
    <SettingsGroup title={t('Focus', 'Fokus')} summary={rhythmName(rhythm, t)}>
      <SettingsRow label={t('Rhythm', 'Rhythmus')} sub={`${rhythmName(rhythm, t)} · ${rhythmLine(rhythm, t)}`}>
        <Button variant="text" onClick={() => setOpen(true)}>
          {t('Change', 'Ändern')}
        </Button>
      </SettingsRow>
      <SettingsRow label={t('Sounds at home', 'Töne zu Hause')} sub={soundName(sounds.home, t)} divider>
        <Button variant="text" onClick={() => setSoundFor('home')}>
          {t('Change', 'Ändern')}
        </Button>
      </SettingsRow>
      <SettingsRow label={t('Sounds on campus', 'Töne auf dem Campus')} sub={soundName(sounds.campus, t)} divider>
        <Button variant="text" onClick={() => setSoundFor('campus')}>
          {t('Change', 'Ändern')}
        </Button>
      </SettingsRow>
      {batch && (
        <div style={{ borderTop: '1px solid var(--md-outline-variant)' }}>
          <Switch
            checked={quiet}
            onChange={setQuiet}
            label={t('Quiet', 'Ruhig')}
            sub={t(
              `Rooms where ${batch} is studying rank like any claimed room, for when you'd rather be alone.`,
              `Räume, in denen ${batch} lernt, erscheinen wie belegte Räume – wenn du lieber allein lernst.`,
            )}
          />
        </div>
      )}
      {notifier.kind !== 'none' && permission && (
        <SettingsRow
          label={t('Notifications', 'Benachrichtigungen')}
          divider
          sub={
            permission === 'granted'
              ? notifier.kind === 'android'
                ? t('A countdown while you focus, also on the lock screen', 'Ein Countdown während du lernst, auch auf dem Sperrbildschirm')
                : t('Shown when you leave the app during a session', 'Erscheint, wenn du die App während einer Session verlässt')
              : permission === 'denied'
                ? t('Off. Turn them on in your system or browser settings.', 'Aus. Schalte sie in den System- oder Browser-Einstellungen ein.')
                : t('Off', 'Aus')
          }
        >
          {permission === 'prompt' && (
            <Button variant="text" onClick={() => void notifier.request().then(setPermission)}>
              {t('Turn On', 'Einschalten')}
            </Button>
          )}
        </SettingsRow>
      )}
      {notifier.kind === 'android' && permission === 'granted' && !exact && (
        <SettingsRow
          label={t('Alerts on the minute', 'Hinweise auf die Minute')}
          divider
          sub={t(
            'Without this, break and block alerts can come a few minutes late.',
            'Ohne diese Erlaubnis kommen Pausen- und Block-Hinweise evtl. ein paar Minuten zu spät.',
          )}
        >
          <Button variant="text" onClick={() => void notifier.openExactAlarmSettings()}>
            {t('Allow', 'Erlauben')}
          </Button>
        </SettingsRow>
      )}
      <RhythmSheet
        open={open}
        title={t('Default rhythm', 'Standard-Rhythmus')}
        value={rhythm}
        onClose={() => setOpen(false)}
        onPick={setRhythm}
      />
      <SoundSheet
        open={soundFor !== null}
        place={soundFor ?? 'home'}
        value={sounds[soundFor ?? 'home']}
        onClose={() => setSoundFor(null)}
        onPick={(s) => soundFor && setSound(soundFor, s)}
      />
    </SettingsGroup>
  );
}

/**
 * About, at the end of the list (#248): the repository for help, ideas and
 * contributing, the project's website, and the page that says what the app is and what it
 * stores. Under it, the version, small.
 */
function AboutGroup() {
  const { t, locale } = useI18n();
  const website = websiteIn(OPERATOR.website, locale);
  return (
    <>
      <SettingsGroup title={t('About', 'Über die App')}>
        <LinkRow
          icon={<IconGitHub />}
          label="GitHub"
          sub={t('Help, ideas, contributing', 'Hilfe, Ideen, Mitmachen')}
          href={OPERATOR.contributing}
        />
        <LinkRow
          icon={<IconInfo />}
          label={t('About and privacy', 'Über die App und Datenschutz')}
          sub={t('Not an official THD app', 'Keine offizielle App der THD')}
          to="/profile/about"
          divider
        />
        <LinkRow
          icon={<IconGlobe />}
          label={t('Website', 'Website')}
          sub={shortUrl(website)}
          href={website}
          divider
        />
      </SettingsGroup>
      <div
        style={{
          paddingBottom: 'var(--space-4)',
          textAlign: 'center',
          fontSize: 'var(--body-small-size)',
          color: 'var(--md-on-surface-variant)',
        }}
      >
        THD Room Finder {__APP_VERSION__}
      </div>
    </>
  );
}

export function SettingsScreen({ children }: { children?: ReactNode }) {
  const navigate = useNavigate();
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme, accent, setAccent } = useTheme();
  const { showGlyphs, setShowGlyphs } = useMapPrefs();
  const [snack, setSnack] = useState('');
  const dark =
    theme === 'dark' ||
    (theme === 'system' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);

  const accents: { id: Accent; label: string }[] = [
    { id: 'violet', label: t('Violet', 'Violett') },
    { id: 'orchid', label: t('Orchid', 'Orchidee') },
    { id: 'graphite', label: t('Graphite', 'Graphit') },
  ];

  return (
    <>
      <AppBar
        mode="back" backLabel={t('Back', 'Zurück')}
        title={t('Settings', 'Einstellungen')}
        onBack={() => navigate('/profile')}
        style={{ position: 'sticky', top: 0, zIndex: 10 }}
      />
      <Page>
        {children}
        <ProfileGroups onMessage={setSnack} />
        <FocusGroup />
        <SettingsGroup
          title={t('Appearance', 'Darstellung')}
          summary={`${{ system: t('System', 'System'), light: t('Light', 'Hell'), dark: t('Dark', 'Dunkel') }[theme]} · ${locale === 'de' ? 'Deutsch' : 'English'}`}
        >
          <SettingsRow label={t('Theme', 'Design')}>
            <SegmentedControl<Theme>
              tone="primary"
              label={t('Theme', 'Design')}
              value={theme}
              onChange={setTheme}
              options={[
                { id: 'system', label: t('System', 'System') },
                { id: 'light', label: t('Light', 'Hell') },
                { id: 'dark', label: t('Dark', 'Dunkel') },
              ]}
            />
          </SettingsRow>
          <SettingsRow label={t('Language', 'Sprache')} divider>
            <SegmentedControl
              tone="primary"
              label={t('Language', 'Sprache')}
              value={locale}
              onChange={setLocale}
              options={[
                { id: 'en', label: 'English' },
                { id: 'de', label: 'Deutsch' },
              ]}
            />
          </SettingsRow>
          <SettingsRow label={t('Focus graph colour', 'Farbe des Fokus-Verlaufs')} divider>
            <SegmentedControl<Accent>
              tone="primary"
              label={t('Focus graph colour', 'Farbe des Fokus-Verlaufs')}
              value={accent}
              onChange={setAccent}
              options={accents.map((a) => ({ id: a.id, label: a.label, icon: <Swatch accent={a.id} dark={dark} /> }))}
            />
          </SettingsRow>
          <div style={{ borderTop: '1px solid var(--md-outline-variant)' }}>
            <Switch
              checked={showGlyphs}
              onChange={setShowGlyphs}
              label={t('Map amenities', 'Karten-Symbole')}
              sub={t('Café and study spots on the campus map', 'Café und Lernplätze auf der Campus-Karte')}
            />
          </div>
        </SettingsGroup>
        <HistoryGroup onMessage={setSnack} />
        <AboutGroup />
      </Page>
      <Snackbar message={snack} onClose={() => setSnack('')} bottom={96} />
    </>
  );
}
