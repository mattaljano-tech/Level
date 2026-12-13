import { useMemo, useState } from 'react'
import { CheckRow, NumberInput, TextInput } from '../components/form'
import { DigitWheel } from '../components/DigitWheel'
import { Segmented, Wordmark, formatNumber } from '../components/ui'
import { EQUIPMENT_LABEL, type Equipment, type Focus, type SessionsPerWeek, type Sex } from '../data/types'
import { SessionsPicker } from '../components/SessionsPicker'
import { FocusPicker } from '../components/FocusPicker'
import { configureProgram } from '../logic/program'
import { db, type Profile } from '../db/db'
import { today } from '../logic/dates'
import { defaultProfileExtras, suggestedStartWeight, weightedProgramExercises } from '../logic/program'
import { PROGRAM } from '../data/program'

interface Draft {
  name: string
  sex: Sex | null
  age: number | null
  heightCm: number | null
  weightKg: number | null
  goalKg: number | null
  waistCm: number | null
  sessionsPerWeek: SessionsPerWeek
  focus: Focus
  equipment: Equipment[]
  dbMin: number | null
  dbMax: number | null
  kettlebellKg: number | null
  /** Vilka hjul användaren själv har rört – de andra följer förvalen */
  touched: Partial<Record<'heightCm' | 'weightKg' | 'goalKg', true>>
  /** Visa listan med startvikter – annars används appens förslag rakt av */
  ownWeights: boolean
  weights: Record<string, number | null>
}

const EMPTY: Draft = {
  name: '',
  sex: null,
  // Förval i mitten av målgruppen – man rullar en bit i stället för att skriva
  age: 40,
  heightCm: 172,
  weightKg: 85,
  goalKg: 77,
  waistCm: null,
  sessionsPerWeek: 3,
  focus: 'helhet',
  equipment: [],
  dbMin: null,
  dbMax: null,
  kettlebellKg: null,
  touched: {},
  ownWeights: false,
  weights: {},
}

/** Förval per kön, så att hjulen oftast bara behöver rullas lite */
const DEFAULTS: Record<Sex, { heightCm: number; weightKg: number }> = {
  kvinna: { heightCm: 166, weightKg: 78 },
  man: { heightCm: 180, weightKg: 92 },
}

/** Föreslagen målvikt: ungefär 8 % lägre, avrundat till hela kilo */
const suggestGoal = (kg: number) => Math.round(kg * 0.92)

const STEPS = ['intro', 'om', 'vikt', 'upplagg', 'utrustning', 'startvikter'] as const
type Step = (typeof STEPS)[number]

const inRange = (v: number | null, lo: number, hi: number) => v != null && v >= lo && v <= hi

export function Onboarding() {
  const [d, setD] = useState<Draft>(EMPTY)
  const [step, setStep] = useState<Step>('intro')
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<Draft>) => setD((p) => ({ ...p, ...patch }))
  // Passlistan och startvikterna följer valen: helkropp vid 2 pass, fokusövningar inlagda
  configureProgram({ sessionsPerWeek: d.sessionsPerWeek, focus: d.focus })
  const idx = STEPS.indexOf(step)

  const errors = useMemo(() => {
    const e: Partial<Record<keyof Draft, string>> = {}
    if (step === 'om') {
      if (!d.name.trim()) e.name = 'Skriv vad du heter.'
      if (!d.sex) e.sex = 'Välj ett alternativ.'
      if (!inRange(d.age, 16, 90)) e.age = 'Ange en ålder mellan 16 och 90.'
      if (!inRange(d.heightCm, 120, 230)) e.heightCm = 'Ange längd i cm, 120–230.'
    }
    if (step === 'vikt') {
      if (!inRange(d.weightKg, 35, 250)) e.weightKg = 'Ange vikt i kg.'
      if (!inRange(d.goalKg, 35, 250)) e.goalKg = 'Ange målvikt i kg.'
      else if (d.weightKg != null && d.goalKg! >= d.weightKg) e.goalKg = 'Målvikten ska vara lägre än nuvarande vikt.'
      if (d.waistCm != null && !inRange(d.waistCm, 40, 200)) e.waistCm = 'Ange midjemått i cm, eller lämna tomt.'
    }
    if (step === 'utrustning' && d.equipment.includes('hantlar')) {
      if (!inRange(d.dbMin, 0.5, 80) || !inRange(d.dbMax, 0.5, 80)) e.dbMin = 'Ange lättaste och tyngsta hanteln.'
      else if (d.dbMin! > d.dbMax!) e.dbMin = 'Lättaste kan inte vara tyngre än tyngsta.'
    }
    if (step === 'utrustning' && d.equipment.includes('kettlebell') && !inRange(d.kettlebellKg, 2, 64)) {
      e.kettlebellKg = 'Ange kettlebellens vikt.'
    }
    return e
  }, [d, step])

  const weighted = useMemo(() => weightedProgramExercises(), [])

  const goTo = (s: Step) => {
    setTried(false)
    setStep(s)
    window.scrollTo(0, 0)
  }

  const next = async () => {
    if (Object.keys(errors).length) {
      setTried(true)
      return
    }
    if (step === 'utrustning') {
      // Fyll i föreslagna startvikter innan sista steget
      const w: Record<string, number | null> = {}
      for (const ex of weighted) w[ex.id] = d.weights[ex.id] ?? suggestedStartWeight(ex.id, d.sex!, d.weightKg!)
      set({ weights: w })
    }
    if (step === 'startvikter') return finish()
    goTo(STEPS[idx + 1])
  }

  const finish = async () => {
    setSaving(true)
    const date = today()
    const startWeights: Record<string, number> | null = Object.fromEntries(Object.entries(d.weights).filter((e): e is [string, number] => e[1] != null && e[1] > 0))
    const profile: Profile = {
      id: 'me',
      name: d.name.trim(),
      sex: d.sex!,
      age: d.age!,
      heightCm: d.heightCm!,
      startWeightKg: d.weightKg!,
      goalWeightKg: d.goalKg!,
      sessionsPerWeek: d.sessionsPerWeek,
      focus: d.focus,
      equipment: d.equipment,
      dumbbells: d.equipment.includes('hantlar') ? { min: d.dbMin!, max: d.dbMax!, step: d.dbMin! < 5 ? 1 : 2 } : null,
      kettlebellKg: d.equipment.includes('kettlebell') ? d.kettlebellKg : null,
      startWeights,
      startDate: date,
      createdAt: Date.now(),
      ...defaultProfileExtras(),
    }
    await db.transaction('rw', db.profile, db.weighins, db.waist, async () => {
      await db.weighins.put({ date, kg: d.weightKg! })
      if (d.waistCm != null) await db.waist.put({ date, cm: d.waistCm })
      await db.profile.put(profile)
    })
  }

  const err = (k: keyof Draft) => (tried ? (errors[k] ?? null) : null)

  const toggleEquip = (e: Equipment, on: boolean) =>
    set({ equipment: on ? [...d.equipment, e] : d.equipment.filter((x) => x !== e) })

  const pace =
    d.weightKg != null ? `${formatNumber(d.weightKg * 0.005, 1)}–${formatNumber(d.weightKg * 0.01, 1)} kg per vecka` : null

  return (
    <div className="ob">
      {step !== 'intro' && (
        <>
          <div className="ob-progress" aria-hidden>
            {STEPS.slice(1).map((s, i) => (
              <span key={s} className={i < idx ? 'on' : ''} />
            ))}
          </div>
          <p className="ob-step">
            Steg {idx} av {STEPS.length - 1}
          </p>
        </>
      )}

      <div className="ob-body">
        {step === 'intro' && (
          <div className="ob-intro">
            <Wordmark size={96} />
            <h1 className="ob-title" style={{ marginTop: 'var(--s-6)' }}>
              Gå ned i vikt.
              <br />
              Behåll musklerna.
            </h1>
            <p className="ob-lead">
              Fyra korta styrkepass som turas om. Vikterna ökar i din takt, och vikten på vågen visas som ett snitt så att enstaka dagar inte stressar. Två minuter att komma igång – allt sparas bara på din telefon.
            </p>
          </div>
        )}

        {step === 'om' && (
          <>
            <h1 className="ob-title">Om dig</h1>
            <p className="ob-lead">Kön, ålder och längd används för att räkna energibehov och föreslå startvikter. Rulla siffrorna upp eller ned.</p>
            <TextInput label="Namn" value={d.name} onChange={(v) => set({ name: v })} autoComplete="given-name" error={err('name')} />
            <div className="field">
              <span className="field-label">Kön</span>
              <Segmented<Sex>
                block
                label="Kön"
                value={d.sex ?? ('' as Sex)}
                onChange={(v) =>
                  setD((p) => {
                    const def = DEFAULTS[v]
                    const weightKg = p.touched.weightKg ? p.weightKg : def.weightKg
                    return {
                      ...p,
                      sex: v,
                      heightCm: p.touched.heightCm ? p.heightCm : def.heightCm,
                      weightKg,
                      goalKg: p.touched.goalKg || weightKg == null ? p.goalKg : suggestGoal(weightKg),
                    }
                  })
                }
                options={[
                  { value: 'kvinna', label: 'Kvinna' },
                  { value: 'man', label: 'Man' },
                ]}
              />
              {err('sex') && <p className="field-error">{err('sex')}</p>}
            </div>
            <div className="wheel-pair">
              <DigitWheel label="Ålder" unit="år" min={16} max={90} value={d.age ?? 40} onChange={(v) => set({ age: v })} error={err('age')} />
              <DigitWheel
                label="Längd"
                unit="cm"
                min={120}
                max={230}
                value={d.heightCm ?? 172}
                onChange={(v) => set({ heightCm: v, touched: { ...d.touched, heightCm: true } })}
                error={err('heightCm')}
              />
            </div>
          </>
        )}

        {step === 'vikt' && (
          <>
            <h1 className="ob-title">Vikt och mål</h1>
            <p className="ob-lead">Appen visar alltid snittet för 7 dagar, så enstaka vägningar spelar mindre roll.</p>
            <div className="wheel-pair">
              <DigitWheel
                label="Nuvarande vikt"
                unit="kg"
                decimals={1}
                min={35}
                max={250}
                value={d.weightKg ?? 85}
                onChange={(v) =>
                  set({
                    weightKg: v,
                    // Målvikten följer med tills man själv har rört den
                    goalKg: d.touched.goalKg ? d.goalKg : suggestGoal(v),
                    touched: { ...d.touched, weightKg: true },
                  })
                }
                error={err('weightKg')}
              />
              <DigitWheel
                label="Målvikt"
                unit="kg"
                decimals={1}
                min={35}
                max={250}
                value={d.goalKg ?? 77}
                onChange={(v) => set({ goalKg: v, touched: { ...d.touched, goalKg: true } })}
                error={err('goalKg')}
              />
            </div>
            {pace && !err('goalKg') && <p className="field-hint">Rimlig takt för dig: {pace}.</p>}
            <div className="field">
              <NumberInput label="Midjemått (valfritt)" unit="cm" value={d.waistCm} onChange={(v) => set({ waistCm: v })} error={err('waistCm')} hint="Mät i höjd med naveln, utandad." />
            </div>
          </>
        )}

        {step === 'upplagg' && (
          <>
            <h1 className="ob-title">Hur mycket hinner du?</h1>
            <p className="ob-lead">
              Välj hur många pass du tror att du hinner en vanlig vecka. Passen turas om – missar du ett tar du bara nästa på tur. Du kan ändra när som helst.
            </p>
            <SessionsPicker value={d.sessionsPerWeek} onChange={(v) => set({ sessionsPerWeek: v })} />
            {d.sessionsPerWeek === 2 && <p className="field-hint">Med två pass i veckan tränar du hela kroppen varje gång – då hinner varje muskel tränas två gånger i veckan.</p>}
            <h2 className="label" style={{ marginTop: 'var(--s-6)', marginBottom: 'var(--s-3)' }}>
              Vad vill du prioritera?
            </h2>
            <FocusPicker value={d.focus} onChange={(v) => set({ focus: v })} />
            <div className="rows" style={{ marginTop: 'var(--s-5)' }}>
              {PROGRAM.map((s) => (
                <div className="row" key={s.id}>
                  <span className="row-main">
                    <span className="row-title">
                      Pass {s.id} – {s.title}
                    </span>
                    <span className="row-sub" style={{ display: 'block' }}>
                      {s.focus}
                    </span>
                  </span>
                </div>
              ))}
            </div>
            <p className="field-hint">Utöver styrkan: 2–3 lugna konditionspass och ett valfritt intervallpass i veckan.</p>
          </>
        )}

        {step === 'utrustning' && (
          <>
            <h1 className="ob-title">Utrustning hemma</h1>
            <p className="ob-lead">Inför varje pass väljer du gym eller hemma. Hemma får varje övning en variant som passar det du har.</p>
            <div className="rows">
              {(['hantlar', 'kettlebell', 'gummiband', 'chinsstang', 'bank'] as Equipment[]).map((e) => (
                <CheckRow key={e} label={EQUIPMENT_LABEL[e]} checked={d.equipment.includes(e)} onChange={(on) => toggleEquip(e, on)}>
                  {e === 'hantlar' && (
                    <>
                      <div className="field-pair">
                        <NumberInput label="Lättaste" unit="kg" value={d.dbMin} onChange={(v) => set({ dbMin: v })} />
                        <NumberInput label="Tyngsta" unit="kg" value={d.dbMax} onChange={(v) => set({ dbMax: v })} />
                      </div>
                      {err('dbMin') && <p className="field-error">{err('dbMin')}</p>}
                    </>
                  )}
                  {e === 'kettlebell' && (
                    <NumberInput label="Vikt" unit="kg" value={d.kettlebellKg} onChange={(v) => set({ kettlebellKg: v })} error={err('kettlebellKg')} />
                  )}
                </CheckRow>
              ))}
              <CheckRow label="Inget av ovanstående" sub="Hemmapassen görs med kroppsvikt." checked={d.equipment.length === 0} onChange={(on) => on && set({ equipment: [] })} />
            </div>
          </>
        )}

        {step === 'startvikter' && (
          <>
            <h1 className="ob-title">Startvikter</h1>
            <p className="ob-lead">
              Appen har valt försiktiga startvikter utifrån din kroppsvikt. Känns en vikt fel under passet trycker du bara på siffran och ändrar den – appen lär sig av det du lyfter.
            </p>
            <div className="rows" style={{ marginBottom: 'var(--s-5)' }}>
              <CheckRow
                label="Jag vet mina vikter – fyll i själv"
                sub="Bara om du har tränat förut. Annars kan du hoppa över det här."
                checked={d.ownWeights}
                onChange={(on) => set({ ownWeights: on })}
              />
            </div>
            {d.ownWeights &&
              PROGRAM.map((s) => {
                const items = weighted.filter((ex) => s.slots.some((sl) => sl.exercise === ex.id))
                if (!items.length) return null
                return (
                  <div className="weights-group" key={s.id}>
                    <h2 className="label">
                      Pass {s.id} – {s.title}
                    </h2>
                    {items.map((ex) => (
                      <WeightRow
                        key={ex.id}
                        label={ex.name}
                        perHand={ex.load === 'hantlar'}
                        value={d.weights[ex.id] ?? null}
                        onChange={(v) => set({ weights: { ...d.weights, [ex.id]: v } })}
                      />
                    ))}
                  </div>
                )
              })}
          </>
        )}
      </div>

      <div className="ob-actions">
        {idx > 0 && (
          <button type="button" className="btn btn--secondary" onClick={() => goTo(STEPS[idx - 1])}>
            Tillbaka
          </button>
        )}
        <button type="button" className="btn btn--primary" onClick={next} disabled={saving}>
          {step === 'intro' ? 'Kom igång' : step === 'startvikter' ? 'Starta' : 'Nästa'}
        </button>
      </div>
    </div>
  )
}

function WeightRow({ label, perHand, value, onChange }: { label: string; perHand: boolean; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="weight-row">
      <span className="field-label">
        {label}
        {perHand && <span className="row-sub" style={{ display: 'block' }}>per hand</span>}
      </span>
      <NumberInput hideLabel label={`${label}, startvikt`} unit="kg" value={value} onChange={onChange} />
    </div>
  )
}
