import { CaretRight } from '@phosphor-icons/react'
import { Row, Section, Segmented } from '../components/ui'
import { href } from '../router'
import { useSettings, type NavPlacement, type ThemePref } from '../settings'

export function Installningar() {
  const { theme, nav, update } = useSettings()

  return (
    <>
      <h1 className="page-title">Inställningar</h1>

      <Section title="Utseende">
        <div className="rows">
          <div className="row row--stacked">
            <span className="row-title">Tema</span>
            <div style={{ marginTop: 'var(--s-2)' }}>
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
          </div>
          <div className="row row--stacked">
            <span className="row-title">Menyplacering</span>
            <span className="row-sub">Sidorail passar bra om du håller telefonen i vänster hand.</span>
            <div style={{ marginTop: 'var(--s-2)' }}>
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
            </div>
          </div>
        </div>
      </Section>

      <Section title="Om appen">
        <div className="rows">
          <Row title="Designsystem" sub="Färger, typografi och komponenter" href={href('installningar', 'design')} end={<CaretRight size={18} aria-hidden />} />
          <Row title="Version" end={<span className="num">{__APP_VERSION__}</span>} />
        </div>
      </Section>
    </>
  )
}
