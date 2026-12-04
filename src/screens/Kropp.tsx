import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Camera } from '@phosphor-icons/react'
import { NumberInput } from '../components/form'
import { Kpi, Row, Section, formatNumber } from '../components/ui'
import { db, type Photo } from '../db/db'
import { useLive } from '../hooks/useLive'
import { addDays, parseDate, today } from '../logic/dates'
import { energyNeed } from '../logic/energy'
import { downscale } from '../logic/photos'
import { proteinRange } from '../logic/progression'
import { rollingAverage } from '../logic/stats'
import { useProfile } from '../profile'
import { href } from '../router'

const dateLabel = (d: string) => parseDate(d).toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' })

/** Vikt och kropp: vägningar, energibehov, protein, midjemått och progressbilder */
export function Kropp() {
  const profile = useProfile()
  const now = today()
  const weighins = useLive(() => db.weighins.toArray(), []) ?? []
  const waist = useLive(() => db.waist.toArray(), []) ?? []
  const photos = useLive(() => db.photos.toArray(), []) ?? []

  const series = useMemo(() => rollingAverage(weighins, addDays(now, -6), now), [weighins, now])
  const currentKg = series.length ? series[series.length - 1].avg : profile.startWeightKg
  const energy = energyNeed({ sex: profile.sex, kg: currentKg, heightCm: profile.heightCm, age: profile.age, sessionsPerWeek: profile.sessionsPerWeek })
  const [pLo, pHi] = proteinRange(profile.goalWeightKg)

  const recentWeigh = [...weighins].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7)
  const recentWaist = [...waist].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
  const lastWaistDate = recentWaist[0]?.date
  const waistDue = !lastWaistDate || lastWaistDate <= addDays(now, -7)
  const [waistCm, setWaistCm] = useState<number | null>(null)

  return (
    <>
      <a className="btn btn--ghost" href={href('hem')} style={{ marginLeft: 'calc(var(--s-3) * -1)' }}>
        <ArrowLeft size={18} aria-hidden /> Hem
      </a>
      <h1 className="page-title" style={{ marginTop: 'var(--s-2)' }}>
        Vikt och kropp
      </h1>

      <Section title="Energi och protein">
        <div className="energy">
          <div>
            <div className="label">Underhåll</div>
            <div className="kpi-value">
              {formatNumber(energy.maintenance)}
              <span className="kpi-unit">kcal</span>
            </div>
          </div>
          <div>
            <div className="label">För viktnedgång</div>
            <div className="kpi-value" style={{ color: 'var(--accent-text)' }}>
              {formatNumber(energy.target)}
              <span className="kpi-unit">kcal</span>
            </div>
          </div>
        </div>
        <p className="small muted" style={{ marginTop: 'var(--s-3)' }}>
          Ungefär 20 % under underhåll, räknat på din vikt ({formatNumber(currentKg, 1)} kg), längd, ålder och {profile.sessionsPerWeek} pass i veckan. Appen loggar inga kalorier – se siffran som en riktning.
          {energy.cappedAtBmr && ' Förslaget går aldrig under din grundomsättning.'}
        </p>
        <p className="small" style={{ marginTop: 'var(--s-2)' }}>
          Protein: <strong className="num">
            {pLo}–{pHi} g
          </strong>{' '}
          per dag (1,6–2,0 g per kg målvikt). Det skyddar musklerna när du äter lite mindre.
        </p>
      </Section>

      <Section title="Vägningar">
        {recentWeigh.length === 0 ? (
          <p className="small muted">Inga vägningar än. Väg dig på startsidan.</p>
        ) : (
          <div className="rows">
            {recentWeigh.map((w) => (
              <Row
                key={w.date}
                title={dateLabel(w.date)}
                end={
                  <>
                    <span className="row-num">{formatNumber(w.kg, 1)} kg</span>
                    <button type="button" className="link-btn" onClick={() => db.weighins.delete(w.date)} aria-label={`Ta bort vägning ${dateLabel(w.date)}`}>
                      Ta bort
                    </button>
                  </>
                }
              />
            ))}
          </div>
        )}
        <p className="small muted" style={{ marginTop: 'var(--s-2)' }}>
          Väg dig gärna på morgonen efter toabesöket. Enstaka dagar spelar ingen roll – appen visar alltid snittet för 7 dagar.
        </p>
      </Section>

      <Section title="Midjemått">
        <p className="small muted" style={{ marginBottom: 'var(--s-3)' }}>
          {waistDue ? 'En gång i veckan räcker. Mät i höjd med naveln, utandad.' : `Senast mätt ${dateLabel(lastWaistDate!)}. Nästa gång om några dagar.`}
        </p>
        <div className="weighin" style={{ marginTop: 0 }}>
          <div style={{ flex: 1 }}>
            <NumberInput hideLabel label="Midjemått idag" unit="cm" value={waistCm} onChange={setWaistCm} placeholder={recentWaist[0] ? formatNumber(recentWaist[0].cm, 1) : 'cm'} />
          </div>
          <button
            type="button"
            className="btn btn--secondary deck-done-btn"
            onClick={async () => {
              if (waistCm != null && waistCm >= 40 && waistCm <= 200) {
                await db.waist.put({ date: now, cm: waistCm })
                setWaistCm(null)
              }
            }}
          >
            Spara
          </button>
        </div>
        {recentWaist.length > 0 && (
          <div className="rows" style={{ marginTop: 'var(--s-3)' }}>
            {recentWaist.map((w, i) => {
              const prev = recentWaist[i + 1]
              const diff = prev ? w.cm - prev.cm : null
              return (
                <Row
                  key={w.date}
                  title={dateLabel(w.date)}
                  sub={diff != null && diff !== 0 ? `${diff < 0 ? '−' : '+'}${formatNumber(Math.abs(diff), 1)} cm` : undefined}
                  end={<span className="row-num">{formatNumber(w.cm, 1)} cm</span>}
                />
              )
            })}
          </div>
        )}
      </Section>

      <PhotoSection photos={photos} />

      <Section title="Översikt">
        <div className="kpis">
          <Kpi label="Start" value={formatNumber(profile.startWeightKg, 1)} unit="kg" />
          <Kpi label="Nu (7 d)" value={series.length ? formatNumber(currentKg, 1) : '–'} unit="kg" />
          <Kpi label="Mål" value={formatNumber(profile.goalWeightKg, 1)} unit="kg" />
        </div>
        <a className="link-btn" href={href('analys')} style={{ display: 'inline-block', marginTop: 'var(--s-3)' }}>
          Kurvor och utveckling under Analys
        </a>
      </Section>
    </>
  )
}

function PhotoSection({ photos }: { photos: Photo[] }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sorted = [...photos].sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0))

  return (
    <Section title="Progressbilder">
      <p className="small muted" style={{ marginBottom: 'var(--s-3)' }}>
        Bilderna sparas bara på den här telefonen. Ta dem i samma ljus och vinkel, till exempel var fjärde vecka.
      </p>
      <button type="button" className="btn btn--secondary btn--block" onClick={() => fileRef.current?.click()} disabled={busy}>
        <Camera size={20} aria-hidden /> {busy ? 'Sparar…' : 'Lägg till bild'}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          setBusy(true)
          setError(null)
          try {
            const blob = await downscale(f)
            await db.photos.add({ date: today(), blob })
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Bilden kunde inte sparas.')
          } finally {
            setBusy(false)
          }
        }}
      />
      {error && <p className="field-error">{error}</p>}
      {sorted.length > 0 && (
        <div className="photo-grid" style={{ marginTop: 'var(--s-3)' }}>
          {sorted.map((p) => (
            <PhotoThumb key={p.id} photo={p} />
          ))}
        </div>
      )}
    </Section>
  )
}

function PhotoThumb({ photo }: { photo: Photo }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = URL.createObjectURL(photo.blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [photo.blob])
  return (
    <div className="photo">
      {url && <img src={url} alt={`Progressbild ${dateLabel(photo.date)}`} />}
      <span className="photo-date">{dateLabel(photo.date)}</span>
      <button type="button" className="photo-del" aria-label="Ta bort bilden" onClick={() => photo.id != null && db.photos.delete(photo.id)}>
        ×
      </button>
    </div>
  )
}
