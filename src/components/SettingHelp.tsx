import { Tooltip } from '@heroui/react'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import './SettingHelp.css'

export type SettingClip = 'category-order' | 'legend-mode' | 'legend-standard' | 'label-gap' | 'bar-label-gap'
  | 'label-leaders' | 'label-fit' | 'label-contrast' | 'label-overlap' | 'bar-width' | 'bar-gap'
  | 'bar-radius' | 'bar-sort' | 'bar-sort-basis' | 'log-scale' | 'long-labels' | 'zero-line'
  | 'grid-labels' | 'number-prefix' | 'number-suffix' | 'number-affix-scope' | 'number-affix-link'
  | 'multiples-gap' | 'multiples-proportions' | 'multiples-margins' | 'multiples-align' | 'multiples-spacing' | 'multiples-waffles' | 'multiples-legend'
  | 'multiples-value-scale' | 'multiples-x-scale' | 'multiples-scale-labels' | 'multiples-category-labels'
  | 'canvas-theme' | 'violin-shape' | 'violin-summary' | 'violin-whiskers' | 'violin-side'
  | 'density-smoothing' | 'histogram-bins' | 'raincloud-points' | 'stream-baseline' | 'stream-order'
  | 'moving-average' | 'heatmap-scale'

function mediaQuery(query: string) {
  return {
    subscribe(onChange: () => void) {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    matches: () => window.matchMedia(query).matches,
  }
}

const motionPreference = mediaQuery('(prefers-reduced-motion: reduce)')
const narrowViewport = mediaQuery('(max-width: 760px)')

function SettingDemo({ clip }: { clip: SettingClip }) {
  const reducedMotion = useSyncExternalStore(motionPreference.subscribe, motionPreference.matches, () => true)
  const [failed, setFailed] = useState(false)
  const source = `${import.meta.env.BASE_URL}settings-demos/${clip}`
  return reducedMotion || failed
    ? <img className="setting-demo" src={`${source}.webp`} alt="" width="640" height="408"/>
    : <video className="setting-demo" src={`${source}.webm`} poster={`${source}.webp`} autoPlay loop muted playsInline aria-hidden="true" onError={() => setFailed(true)}/>
}

type HelpProps = { text: string; clip?: SettingClip }

export function SettingHelp({ text, clip }: HelpProps) {
  const [open, setOpen] = useState(false)
  const narrow = useSyncExternalStore(narrowViewport.subscribe, narrowViewport.matches, () => false)
  return <Tooltip delay={300} closeDelay={180} isOpen={open} onOpenChange={setOpen} shouldCloseOnPress={false}>
    <Tooltip.Trigger render={(props) => <span {...props}/>} className="setting-hint" aria-label="Показать подсказку"
      onFocus={(event) => {
        const trigger = event.currentTarget
        // Tab may scroll the inspector into view, which dismisses the overlay.
        requestAnimationFrame(() => {
          if (trigger.matches(':focus-visible')) setOpen(true)
        })
      }}
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); setOpen(!open) }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          event.stopPropagation()
          setOpen(!open)
        }
      }}>?</Tooltip.Trigger>
    <Tooltip.Content className="setting-help-popover" placement={narrow ? 'top' : 'left'} offset={8} containerPadding={8}>
      <p>{text}</p>
      {clip && <SettingDemo key={clip} clip={clip}/>}
    </Tooltip.Content>
  </Tooltip>
}

export function SettingLabel({ children, text, clip }: HelpProps & { children: ReactNode }) {
  return <span className="setting-label-text"><span>{children}</span><SettingHelp text={text} clip={clip}/></span>
}
