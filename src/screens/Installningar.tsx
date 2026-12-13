import { useRef, useState } from 'react'
import { CaretDown, CaretRight, CaretUp, DownloadSimple, UploadSimple } from '@phosphor-icons/react'
import { CheckRow, NumberInput, TextInput } from '../components/form'
import { Row, Section, Segmented, Wordmark } from '../components/ui'
import { EQUIPMENT_LABEL, type Equipment, type Sex } from '../data/types'
import { db, type Profile } from '../db/db'
import { deleteAll, importAll } from '../db/backup'
import { downloadBackup } from '../logic/device'
import { beep, unlockAudio } from '../logic/sound'
import { SessionsPicker } from '../components/SessionsPicker'
import { FocusPicker } from '../components/FocusPicker'
import { SpotifySettings } from '../components/spotify'
import { useProfile } from '../profile'
import { href } from '../router'
import { useSettings, type NavPlacement, type ThemePref } from '../settings'
import { aiReady, setCoachAi, setCoachEnabled, useCoachPrefs } from '../coach/store'
import { clearChat } from '../coach/chat'

const EQUIPMENT: Equipment[] = ['hantlar', 'kettlebell', 'gummiband', 'chinsstang', 'bank']

/** Sparar bara när värdet är giltigt – halvskrivna siffror skrivs inte till databasen */
function save(patch: Partial<Profile>) {
  return db.profile.update('me', patch)
}

const ok = (v: number | null, lo: number, hi: number): v is number => v != null && v >= lo && v <= hi

export function Installningar() {
  const { theme, nav, restSound, update } = useSettings()
  const p = useProfile()
  const [advanced, setAdvanced] = useState(false)
  const coach = useCoachPrefs()

  return (
    <>
      <h1 className="page-title">Inställningar</h1>

      <Section title="Profil">
        <NameField initial={p.name} />
        <div className="field">
          <span className="field-label">Kön</span>
          <Segmented<Sex>
            block
            label="Kön"
            value={p.sex}
            onChange={(v) => save({ sex: v })}
            options={[
              { value: 'kvinna', label: 'Kvinna' },
              { value: 'man', label: 'Man' },
            ]}
          />
        </div>
        <div className="field field-pair">
          <NumberInput label="Ålder" unit="år" decimals={0} value={p.age} onChange={(v) => ok(v, 16, 90) && save({ age: v })} />
          <NumberInput label="Längd" unit="cm" decimals={0} value={p.heightCm} onChange={(v) => ok(v, 120, 230) && save({ heightCm: v })} />
        </div>
        <div className="field">
          <NumberInput label="Målvikt" unit="kg" value={p.goalWeightKg} onChange={(v) => ok(v, 35, 250) && save({ goalWeightKg: v })} />
        </div>
      </Section>

      <Section title="Träning">
        <div className="field">
          <span className="field-label">Veckomål</span>
          <SessionsPicker value={p.sessionsPerWeek} onChange={(v) => save({ sessionsPerWeek: v })} />
          <p className="field-hint">Det du tror att du hinner en vanlig vecka. Passen turas om oavsett. Vid 2 pass tränar du hela kroppen varje gång.</p>
        </div>
        <div className="field">
          <span className="field-label">Vad vill du prioritera?</span>
          <FocusPicker value={p.focus ?? 'helhet'} onChange={(v) => save({ focus: v })} />
        </div>
        <div className="rows" style={{ marginTop: 'var(--s-4)' }}>
          <CheckRow
            label="Pip när vilan är slut"
            sub="Även vid bytena i intervallerna. Musiken fortsätter spela. På iPhone hörs det inte i ljudlöst läge."
            checked={restSound}
            onChange={(on) => {
              update({ restSound: on })
              if (on) {
                unlockAudio()
                beep()
              }
            }}
          />
        </div>
      </Section>

      <Section title="Utrustning hemma">
        <div className="rows">
          {EQUIPMENT.map((e) => (
            <CheckRow
              key={e}
              label={EQUIPMENT_LABEL[e]}
              checked={p.equipment.includes(e)}
              onChange={(on) => {
                const equipment = on ? [...p.equipment, e] : p.equipment.filter((x) => x !== e)
                const patch: Partial<Profile> = { equipment }
                if (e === 'hantlar' && on && !p.dumbbells) patch.dumbbells = { min: 2, max: 20, step: 2 }
                if (e === 'kettlebell' && on && !p.kettlebellKg) patch.kettlebellKg = 12
                save(patch)
              }}
            >
              {e === 'hantlar' && p.dumbbells && (
                <div className="field-pair">
                  <NumberInput label="Lättaste" unit="kg" value={p.dumbbells.min} onChange={(v) => ok(v, 0.5, 80) && save({ dumbbells: { ...p.dumbbells!, min: v } })} />
                  <NumberInput label="Tyngsta" unit="kg" value={p.dumbbells.max} onChange={(v) => ok(v, 0.5, 80) && save({ dumbbells: { ...p.dumbbells!, max: v } })} />
                </div>
              )}
              {e === 'kettlebell' && (
                <NumberInput label="Vikt" unit="kg" value={p.kettlebellKg} onChange={(v) => ok(v, 2, 64) && save({ kettlebellKg: v })} />
              )}
            </CheckRow>
          ))}
        </div>
      </Section>

      <Section title="Utseende">
        <div className="field">
          <span className="field-label">Tema</span>
          <Segmented<ThemePref>
            block
            label="Tema"
            value={theme}
            onChange={(v) => update({ theme: v })}
            options={[
              { value: 'dark', label: 'Mörkt' },
              { value: 'light', label: 'Ljust' },
              { value: 'system', label: 'System' },
            ]}
          />
        </div>
        <div className="field">
          <span className="field-label">Menyplacering</span>
          <Segmented<NavPlacement>
            block
            label="Menyplacering"
            value={nav}
            onChange={(v) => update({ nav: v })}
            options={[
              { value: 'bottom', label: 'Botten' },
              { value: 'side', label: 'Sida' },
            ]}
          />
          <p className="field-hint">Menyn på sidan passar bra om du håller telefonen i vänster hand.</p>
        </div>
      </Section>

      <DataSection />

      {/* Det mesta här behöver ingen röra – därför ihopfällt */}
      <section className="section">
        <button type="button" className="advanced-toggle" aria-expanded={advanced} onClick={() => setAdvanced((a) => !a)}>
          <span>
            <span className="row-title">Avancerat</span>
            <span className="row-sub" style={{ display: 'block' }}>
              Viktökning, vilotider, Spotify
            </span>
          </span>
          {advanced ? <CaretUp size={18} aria-hidden /> : <CaretDown size={18} aria-hidden />}
        </button>
        {advanced && (
          <div className="advanced-body">
            <div className="field field-pair">
              <NumberInput label="Viktökning överkropp" unit="kg" value={p.stepUpperKg} onChange={(v) => ok(v, 0.5, 10) && save({ stepUpperKg: v })} />
              <NumberInput label="Viktökning underkropp" unit="kg" value={p.stepLowerKg} onChange={(v) => ok(v, 0.5, 20) && save({ stepLowerKg: v })} />
            </div>
            <p className="field-hint">Så mycket tyngre det blir när du klarar alla lyft i alla set.</p>
            <div className="field field-pair">
              <NumberInput label="Vila tunga övningar" unit="s" decimals={0} value={p.restBaseSec} onChange={(v) => ok(v, 30, 600) && save({ restBaseSec: v })} />
              <NumberInput label="Vila lätta övningar" unit="s" decimals={0} value={p.restIsoSec} onChange={(v) => ok(v, 15, 300) && save({ restIsoSec: v })} />
            </div>
            <p className="field-hint">Tunga övningar är till exempel knäböj och bänkpress, lätta är till exempel sidolyft och lårcurl.</p>

            <h2 className="label" style={{ marginTop: 'var(--s-5)' }}>
              Spotify
            </h2>
            <SpotifySettings />

            <div className="rows" style={{ marginTop: 'var(--s-5)' }}>
              <Row title="Designsystem" sub="Färger, typografi och komponenter" href={href('installningar', 'design')} end={<CaretRight size={18} aria-hidden />} />
            </div>
          </div>
        )}
      </section>

      <Section title="Coach">
        <div className="rows">
          <CheckRow
            label="Visa coachen"
            sub="Korta tips nere till höger, byggda på din egen träning. Tipsen räknas i telefonen."
            checked={coach.enabled}
            onChange={setCoachEnabled}
          />
        </div>
        {coach.enabled && <CoachAiSettings />}
      </Section>

      <Section title="Om appen">
        <div className="rows">
          <Row title="Version" end={<span className="num">{__APP_VERSION__}</span>} />
        </div>
        <div className="about">
          <Wordmark size={40} />
          <span className="about-slogan">UP</span>
        </div>
      </Section>
    </>
  )
}

function CoachAiSettings() {
  const c = useCoachPrefs()
  const [hint, setHint] = useState<string | null>(null)
  const filled = /^https:\/\/\S+$/.test(c.url.trim()) && c.code.trim().length >= 4
  return (
    <div style={{ marginTop: 'var(--s-4)' }}>
      <p className="field-hint" style={{ marginBottom: 'var(--s-3)' }}>
        <strong>AI-chatten</strong> skickar din fråga, de senaste meddelandena och vilken sida du är på till LEVEL:s server, som frågar Claude (Anthropic). Bilder, namn och Spotify
        skickas aldrig. Servern sparar inget av det du skriver.
      </p>
      <TextInput label="Coachens adress" value={c.url} autoComplete="off" hint="Börjar med https://" onChange={(v) => setCoachAi({ url: v.trim() })} />
      <TextInput label="Din kod" value={c.code} autoComplete="off" onChange={(v) => setCoachAi({ code: v.trim() })} />
      <div className="rows" style={{ marginTop: 'var(--s-3)' }}>
        <CheckRow
          label="Slå på AI-chatten"
          sub={aiReady(c) ? 'På. Du kan chatta med coachen.' : 'Jag förstår vad som skickas och vill använda chatten.'}
          checked={c.aiOn}
          onChange={(on) => {
            if (on && !filled) {
              setHint('Fyll i adress och kod först.')
              return
            }
            setHint(null)
            setCoachAi({ aiOn: on })
            if (!on) clearChat()
          }}
        />
      </div>
      {hint && <p className="field-hint" style={{ color: 'var(--accent-text)' }}>{hint}</p>}
    </div>
  )
}

function NameField({ initial }: { initial: string }) {
  const [name, setName] = useState(initial)
  return (
    <TextInput
      label="Namn"
      value={name}
      onChange={(v) => {
        setName(v)
        if (v.trim()) save({ name: v.trim() })
      }}
      error={name.trim() ? null : 'Namnet kan inte vara tomt.'}
    />
  )
}

function DataSection() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmImport, setConfirmImport] = useState<File | null>(null)

  const doExport = async () => {
    await downloadBackup()
    setMsg('Exporten är sparad.')
  }

  const doImport = async (file: File) => {
    try {
      await importAll(file)
      setMsg('Datan är importerad.')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Importen misslyckades.')
    } finally {
      setConfirmImport(null)
    }
  }

  return (
    <Section title="Data">
      <p className="small muted" style={{ marginBottom: 'var(--s-3)' }}>
        All data finns bara på den här enheten. Exportera regelbundet om du vill ha en säkerhetskopia.
      </p>
      <div className="stack">
        <button type="button" className="btn btn--secondary btn--block" onClick={doExport}>
          <DownloadSimple size={20} aria-hidden /> Exportera data
        </button>
        <button type="button" className="btn btn--secondary btn--block" onClick={() => fileRef.current?.click()}>
          <UploadSimple size={20} aria-hidden /> Importera data
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) setConfirmImport(f)
            e.target.value = ''
          }}
        />
        {confirmImport && (
          <div className="notice">
            <p>Importen ersätter all nuvarande data med innehållet i {confirmImport.name}.</p>
            <div className="stack" style={{ marginTop: 'var(--s-3)' }}>
              <button type="button" className="btn btn--primary btn--block" onClick={() => doImport(confirmImport)}>
                Ersätt och importera
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setConfirmImport(null)}>
                Avbryt
              </button>
            </div>
          </div>
        )}

        {!confirmDelete ? (
          <button type="button" className="btn btn--ghost" onClick={() => setConfirmDelete(true)}>
            Radera all data
          </button>
        ) : (
          <div className="notice">
            <p>
              <strong>All data raderas från enheten</strong> – profil, pass, vägningar och bilder. Det går inte att ångra.
            </p>
            <div className="stack" style={{ marginTop: 'var(--s-3)' }}>
              <button
                type="button"
                className="btn btn--primary btn--block"
                onClick={async () => {
                  await deleteAll()
                  window.location.hash = ''
                  window.location.reload()
                }}
              >
                Radera allt
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setConfirmDelete(false)}>
                Avbryt
              </button>
            </div>
          </div>
        )}
        {msg && (
          <p className="small" role="status">
            {msg}
          </p>
        )}
      </div>
    </Section>
  )
}
