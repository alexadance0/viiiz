import { useState } from 'react'
import { Tabs } from '@heroui/react'
import type { ChartConfig } from '../core/types'
import { isDistributionChart, usesHorizontalAxes } from '../core/chartKinds'
import { formatChartNumber, formatXAxisNumber, formatYAxisNumber } from '../core/numberFormat'
import { NumberInput } from './NumberInput'
import { SettingLabel } from './SettingHelp'
import { SettingsCheckbox } from './SettingsCheckbox'
import './NumberFormatSettings.css'

const affixSymbols = [
  { label: 'Валюты', items: [['₽', 'Российский рубль'], ['€', 'Евро'], ['$', 'Доллар'], ['£', 'Фунт стерлингов'], ['¥', 'Иена / юань'], ['₸', 'Тенге'], ['₴', 'Гривна'], ['₺', 'Турецкая лира'], ['₹', 'Индийская рупия'], ['₩', 'Южнокорейская вона'], ['₿', 'Биткоин']] },
  { label: 'Символы', items: [['%', 'Процент'], ['‰', 'Промилле'], ['°', 'Градус'], ['±', 'Плюс-минус'], ['≈', 'Приблизительно'], ['≥', 'Больше или равно'], ['≤', 'Меньше или равно'], ['№', 'Номер'], ['×', 'Умножение'], ['−', 'Минус']] },
]

function AffixInput({ label, value, placeholder, onChange }: { label: 'Префикс' | 'Суффикс'; value: string; placeholder: string; onChange(value: string): void }) {
  const prefix = label === 'Префикс'
  return <div className="number-affix-field">
    <label><SettingLabel clip={prefix ? 'number-prefix' : 'number-suffix'} text={prefix
      ? 'Добавляет текст перед числом. Например, знак ₽ перед суммой. Значения в данных остаются прежними.'
      : 'Добавляет текст после числа. Например, знак % у доли или единицу измерения после значения.'}>{label}</SettingLabel><input aria-label={label} className="text-input" maxLength={40} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)}/></label>
    <select className="number-affix-symbol" aria-label={`Добавить символ: ${label.toLowerCase()}`} value="" onChange={(event) => onChange((value + event.target.value).slice(0, 40))}>
      <option value="" disabled>₽</option>
      {affixSymbols.map(({ label: group, items }) => <optgroup key={group} label={group}>{items.map(([symbol, name]) => <option key={symbol} value={symbol}>{symbol} — {name}</option>)}</optgroup>)}
    </select>
  </div>
}

const AffixFields = ({ prefix, suffix, onChange }: { prefix: string; suffix: string; onChange(values: { prefix?: string; suffix?: string }): void }) =>
  <div className="fred-grid number-affix-fields">
    <AffixInput label="Префикс" value={prefix} placeholder="₽" onChange={(prefix) => onChange({ prefix })}/>
    <AffixInput label="Суффикс" value={suffix} placeholder=" тыс." onChange={(suffix) => onChange({ suffix })}/>
  </div>

const AffixScopeSelect = ({ value, onChange }: { value: NonNullable<ChartConfig['yAxisAffixScope']>; onChange(value: NonNullable<ChartConfig['yAxisAffixScope']>): void }) =>
  <label className="number-affix-scope"><SettingLabel clip="number-affix-scope" text="Выбирает деления, у которых показывается префикс или суффикс. Чтобы сократить повторы, оставьте единицу только на краях шкалы.">Где показывать</SettingLabel><select aria-label="Где показывать" value={value} onChange={(event) => onChange(event.target.value as NonNullable<ChartConfig['yAxisAffixScope']>)}><option value="all">На всех делениях</option><option value="first">Только на первом</option><option value="last">Только на последнем</option><option value="edges">На первом и последнем</option></select></label>

interface NumberSettingsProps {
  config: ChartConfig
  onChange(config: ChartConfig): void
}

export function NumberFormatSettings({ config, onChange }: NumberSettingsProps) {
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const ranks = config.kind === 'bump'
  const hasSourceValues = !ranks || config.bumpMode !== 'rank'
  const operation = config.numberOperation ?? 'none'
  return <details className="settings-group number-format-settings">
    <summary>Формат чисел</summary>
    <div>
      <div className="number-format-pair">
        <label>Разделители<select value={config.numberLocale ?? 'ru-RU'} onChange={(event) => patch({ numberLocale: event.target.value as ChartConfig['numberLocale'] })}><option value="ru-RU">1 234,5</option><option value="en-US">1,234.5</option></select></label>
        {hasSourceValues && <label>{ranks ? 'Знаков после запятой в подсказке' : 'Знаков после запятой'}<select value={config.numberDecimals == null ? 'auto' : String(config.numberDecimals)} onChange={(event) => patch({ numberDecimals: event.target.value === 'auto' ? null : Number(event.target.value) })}><option value="auto">Автоматически</option>{[0, 1, 2, 3, 4].map((value) => <option value={value} key={value}>{value}</option>)}</select></label>}
      </div>
      <SettingsCheckbox isSelected={config.numberGrouping ?? true} onChange={(numberGrouping) => patch({ numberGrouping })}>Разделять группы разрядов</SettingsCheckbox>
      {(config.kind === 'moving-average-line' || config.kind === 'moving-average-scatter') &&
        <SettingsCheckbox isSelected={config.movingAverageDayOfYear ?? false} onChange={(movingAverageDayOfYear) => patch({ movingAverageDayOfYear })}>Показывать день года как дату</SettingsCheckbox>}
      <label className="number-format-row">Подпись для нуля<input className="text-input" maxLength={40} value={config.numberZeroLabel ?? ''} placeholder="0" onChange={(event) => patch({ numberZeroLabel: event.target.value || undefined })}/></label>

      {hasSourceValues && <section className="number-format-conversion">
        <h4>{ranks ? 'Преобразование исходных значений в подсказке' : 'Преобразование значений'}</h4>
        <div className="number-format-row">
          <select aria-label="Преобразование чисел" value={operation} onChange={(event) => patch({ numberOperation: event.target.value as ChartConfig['numberOperation'] })}>
            <option value="none">Без изменений</option>
            <option value="divide">Делить на</option>
            <option value="multiply">Умножать на</option>
          </select>
          <NumberInput aria-label="Коэффициент" disabled={operation === 'none'} min="0.0000001" step="any" value={config.numberFactor ?? 1} onValueChange={(numberFactor) => patch({ numberFactor: Math.abs(numberFactor) })}/>
        </div>
      </section>}
      <button type="button" className="reset-element" onClick={() => patch({
        numberLocale: 'ru-RU', numberDecimals: null, numberOperation: 'none', numberFactor: 1, numberGrouping: true, numberZeroLabel: undefined,
      })}>Сбросить формат чисел</button>
    </div>
  </details>
}

const previewPositions = ['first', 'middle', 'last'] as const
type AffixTab = 'value' | 'axis' | 'labels'

function AffixPreview({ label, value }: { label: string; value: string }) {
  return <div className="number-affix-preview">
    <span>Предпросмотр</span>
    <output aria-label={label}>{value}</output>
  </div>
}

export function XAxisAffixFields({ config, onChange, scale = 'Горизонтальная шкала' }: NumberSettingsProps & { scale?: string }) {
  const scope = config.xAxisAffixScope ?? 'all'
  return <>
    <AffixFields prefix={config.xAxisNumberPrefix ?? ''} suffix={config.xAxisNumberSuffix ?? ''} onChange={({ prefix, suffix }) => onChange({
      ...config, xAxisNumberPrefix: prefix ?? config.xAxisNumberPrefix, xAxisNumberSuffix: suffix ?? config.xAxisNumberSuffix,
    })}/>
    <AffixScopeSelect value={scope} onChange={(xAxisAffixScope) => onChange({ ...config, xAxisAffixScope })}/>
    <AffixPreview label={`Предпросмотр · ${scale}`} value={scope !== 'all'
      ? previewPositions.map((position, index) => formatXAxisNumber((index + 1) * 6, config, position)).join(' · ')
      : formatXAxisNumber(100, config)}/>
  </>
}

export function NumberAffixSettings({ config, onChange, hideXAxis = false }: NumberSettingsProps & { hideXAxis?: boolean }) {
  const [activeTab, setActiveTab] = useState<AffixTab>('value')
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const linked = config.valueLabelAffixesLinked ?? true
  const ranks = config.kind === 'bump'
  const hasSourceValues = !ranks || config.bumpMode !== 'rank'
  const showValueScope = !ranks && config.kind !== 'heatmap' && !isDistributionChart(config.kind)
  const horizontal = !usesHorizontalAxes(config)
  const otherScale = horizontal ? 'Горизонтальная шкала' : 'Вертикальная шкала'
  const valueScale = ranks ? 'Исходные значения в подсказке' : config.kind === 'heatmap' ? 'Цветовая шкала' : 'Шкала значений'
  const yScope = config.yAxisAffixScope ?? 'all'
  const xScope = config.xAxisAffixScope ?? 'all'
  const yCustom = Boolean(config.numberPrefix || config.numberSuffix || (showValueScope && yScope !== 'all'))
  const xCustom = Boolean(config.xAxisNumberPrefix || config.xAxisNumberSuffix || config.xAxisStartLabel || config.xAxisEndLabel || xScope !== 'all')
  const labelsCustom = Boolean(!linked || config.valueLabelPrefix || config.valueLabelSuffix)
  const tabs = [
    ...(hasSourceValues ? [{
      id: 'value' as const, title: valueScale, label: ranks ? 'Подсказка' : valueScale,
      reset: yCustom ? { numberPrefix: '', numberSuffix: '', yAxisAffixScope: 'all' } as const : undefined,
      content: <>
        <AffixFields prefix={config.numberPrefix ?? ''} suffix={config.numberSuffix ?? ''} onChange={({ prefix, suffix }) => patch({ numberPrefix: prefix ?? config.numberPrefix, numberSuffix: suffix ?? config.numberSuffix })}/>
        {showValueScope && <AffixScopeSelect value={yScope} onChange={(yAxisAffixScope) => patch({ yAxisAffixScope })}/>}
        <AffixPreview label="Предпросмотр шкалы значений" value={showValueScope && yScope !== 'all'
          ? previewPositions.map((position, index) => formatYAxisNumber(index * 1234.5, config, position)).join(' · ')
          : formatYAxisNumber(100, config)}/>
      </>,
    }] : []),
    ...(!hideXAxis ? [{
      id: 'axis' as const, title: otherScale, label: horizontal ? 'Гор. шкала' : 'Верт. шкала',
      reset: xCustom ? { xAxisNumberPrefix: '', xAxisNumberSuffix: '', xAxisAffixScope: 'all', xAxisStartLabel: undefined, xAxisEndLabel: undefined } as const : undefined,
      content: <XAxisAffixFields config={config} onChange={onChange} scale={otherScale}/>,
    }] : []),
    {
      id: 'labels' as const, title: 'Подписи значений', label: 'Подписи',
      reset: labelsCustom ? { valueLabelAffixesLinked: true, valueLabelPrefix: undefined, valueLabelSuffix: undefined } : undefined,
      content: <>
        <SettingsCheckbox ariaLabel="Как на шкале значений" isSelected={linked} onChange={(isLinked) => patch(isLinked ? { valueLabelAffixesLinked: true } : { valueLabelAffixesLinked: false, valueLabelPrefix: config.valueLabelPrefix ?? config.numberPrefix ?? '', valueLabelSuffix: config.valueLabelSuffix ?? config.numberSuffix ?? '' })}><SettingLabel clip="number-affix-link" text="При включении подписи данных повторяют префикс и суффикс шкалы. Выключите, чтобы задать для подписей свой текст.">Как на шкале значений</SettingLabel></SettingsCheckbox>
        {!linked && <AffixFields prefix={config.valueLabelPrefix ?? ''} suffix={config.valueLabelSuffix ?? ''} onChange={({ prefix, suffix }) => patch({ valueLabelPrefix: prefix ?? config.valueLabelPrefix, valueLabelSuffix: suffix ?? config.valueLabelSuffix })}/>}
        <AffixPreview label="Предпросмотр аффиксов" value={formatChartNumber(100, config)}/>
      </>,
    },
  ]
  const selected = tabs.find(({ id }) => id === activeTab) ?? tabs[0]
  const reset = selected.reset
  return <details className="settings-group number-affix-settings">
    <summary>Префиксы и суффиксы</summary>
    <div>
      <Tabs className="settings-tabs number-affix-tabs" selectedKey={selected.id} onSelectionChange={(key) => setActiveTab(key as AffixTab)}>
        <Tabs.ListContainer><Tabs.List aria-label="Где применяются префиксы и суффиксы">
          {tabs.map(({ id, label, title }) => <Tabs.Tab id={id} key={id} aria-label={title}><Tabs.Indicator/>{label}</Tabs.Tab>)}
        </Tabs.List></Tabs.ListContainer>
        {tabs.map(({ id, title, content }) => <Tabs.Panel id={id} key={id} shouldForceMount>
          <section className="number-affix-group" data-settings-search-reveal hidden={id !== selected.id} inert={id !== selected.id}>
            <h4 className="sr-only">{title}</h4>
            <button type="button" hidden data-settings-search-open onClick={() => setActiveTab(id)}/>
            {content}
          </section>
        </Tabs.Panel>)}
      </Tabs>
      {reset && <button type="button" className="number-affix-reset" onClick={() => patch(reset)}>Сбросить</button>}
    </div>
  </details>
}
