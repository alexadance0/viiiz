import { Tabs } from '@heroui/react'
import type { ChartConfig } from '../core/types'
import { usesHorizontalAxes } from '../core/chartKinds'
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
      ? 'Добавляет текст перед числом. Например, знак $ перед суммой. Значения в данных остаются прежними.'
      : 'Добавляет текст после числа. Например, знак % у доли или единицу измерения после значения.'}>{label}</SettingLabel><input aria-label={label} className="text-input" maxLength={40} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)}/></label>
    <select aria-label={`Добавить символ: ${label.toLowerCase()}`} value="" onChange={(event) => onChange((value + event.target.value).slice(0, 40))}>
      <option value="" disabled>Символ…</option>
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
  const operation = config.numberOperation ?? 'none'
  return <details className="settings-group number-format-settings">
    <summary>Формат чисел</summary>
    <div>
      <section className="number-format-card">
        <div className="fred-grid">
          <label>Разделители<select value={config.numberLocale ?? 'ru-RU'} onChange={(event) => patch({ numberLocale: event.target.value as ChartConfig['numberLocale'] })}><option value="ru-RU">1 234,5</option><option value="en-US">1,234.5</option></select></label>
          <label>Знаков после запятой<select value={config.numberDecimals == null ? 'auto' : String(config.numberDecimals)} onChange={(event) => patch({ numberDecimals: event.target.value === 'auto' ? null : Number(event.target.value) })}><option value="auto">Автоматически</option>{[0, 1, 2, 3, 4].map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
        </div>
        <SettingsCheckbox isSelected={config.numberGrouping ?? true} onChange={(numberGrouping) => patch({ numberGrouping })}>Разделять группы разрядов</SettingsCheckbox>
        <label>Подпись для нуля<input className="text-input" maxLength={40} value={config.numberZeroLabel ?? ''} placeholder="0" onChange={(event) => patch({ numberZeroLabel: event.target.value || undefined })}/></label>
      </section>

      <section className="number-format-card">
        <h4>Преобразование значений</h4>
        <Tabs className="settings-tabs number-operation" selectedKey={operation} onSelectionChange={(key) => patch({ numberOperation: String(key) as ChartConfig['numberOperation'] })}>
          <Tabs.ListContainer><Tabs.List aria-label="Преобразование чисел">{([['none', 'Без изменений'], ['divide', 'Делить'], ['multiply', 'Умножать']] as const).map(([value, label]) => <Tabs.Tab id={value} key={value}><Tabs.Indicator/>{label}</Tabs.Tab>)}</Tabs.List></Tabs.ListContainer>
          <Tabs.Panel id="none">{null}</Tabs.Panel>
          <Tabs.Panel id="divide"><label>Делить на<NumberInput min="0.0000001" step="any" value={config.numberFactor ?? 1} onValueChange={(numberFactor) => patch({ numberFactor: Math.abs(numberFactor) })}/><small>Например, деление на 1 000 покажет 1 500 как 1,5.</small></label></Tabs.Panel>
          <Tabs.Panel id="multiply"><label>Умножать на<NumberInput min="0.0000001" step="any" value={config.numberFactor ?? 1} onValueChange={(numberFactor) => patch({ numberFactor: Math.abs(numberFactor) })}/></label></Tabs.Panel>
        </Tabs>
      </section>

      <button type="button" className="reset-element" onClick={() => patch({ numberLocale: 'ru-RU', numberDecimals: null, numberOperation: 'none', numberFactor: 1, numberGrouping: true, numberZeroLabel: undefined })}>Вернуть стандартный формат</button>
    </div>
  </details>
}

const previewPositions = ['first', 'middle', 'last'] as const

export function NumberAffixSettings({ config, onChange, hideXAxis = false }: NumberSettingsProps & { hideXAxis?: boolean }) {
  const patch = (values: Partial<ChartConfig>) => onChange({ ...config, ...values })
  const linked = config.valueLabelAffixesLinked ?? true
  const otherScale = usesHorizontalAxes(config) ? 'Вертикальная шкала' : 'Горизонтальная шкала'
  const yCustom = Boolean(config.numberPrefix || config.numberSuffix || (config.yAxisAffixScope && config.yAxisAffixScope !== 'all'))
  const xCustom = Boolean(config.xAxisNumberPrefix || config.xAxisNumberSuffix || config.xAxisStartLabel || config.xAxisEndLabel || (config.xAxisAffixScope && config.xAxisAffixScope !== 'all'))
  const resetValueScale = { numberPrefix: '', numberSuffix: '', yAxisAffixScope: 'all' } as const
  const resetOtherScale = { xAxisNumberPrefix: '', xAxisNumberSuffix: '', xAxisAffixScope: 'all', xAxisStartLabel: undefined, xAxisEndLabel: undefined } as const
  return <details className="settings-group number-affix-settings">
    <summary>Префиксы и суффиксы</summary>
    <div>
      <section className="number-affix-group">
        <div className="number-affix-heading">
          <h4>Шкала значений</h4>
          {yCustom && <button type="button" className="number-affix-reset" aria-label="Сбросить аффиксы шкалы значений" onClick={() => patch(resetValueScale)}>Сбросить</button>}
        </div>
        <AffixFields prefix={config.numberPrefix ?? ''} suffix={config.numberSuffix ?? ''} onChange={({ prefix, suffix }) => patch({ numberPrefix: prefix ?? config.numberPrefix, numberSuffix: suffix ?? config.numberSuffix })}/>
        <AffixScopeSelect value={config.yAxisAffixScope ?? 'all'} onChange={(yAxisAffixScope) => patch({ yAxisAffixScope })}/>
        {yCustom && <output className="number-affix-preview" aria-label="Предпросмотр шкалы значений">{previewPositions.map((position, index) => formatYAxisNumber(index * 1234.5, config, position)).join(' · ')}</output>}
      </section>
      {!hideXAxis && <section className="number-affix-group">
        <div className="number-affix-heading">
          <h4>{otherScale}</h4>
          {xCustom && <button type="button" className="number-affix-reset" aria-label={`Сбросить аффиксы · ${otherScale}`} onClick={() => patch(resetOtherScale)}>Сбросить</button>}
        </div>
        <AffixFields prefix={config.xAxisNumberPrefix ?? ''} suffix={config.xAxisNumberSuffix ?? ''} onChange={({ prefix, suffix }) => patch({ xAxisNumberPrefix: prefix ?? config.xAxisNumberPrefix, xAxisNumberSuffix: suffix ?? config.xAxisNumberSuffix })}/>
        <AffixScopeSelect value={config.xAxisAffixScope ?? 'all'} onChange={(xAxisAffixScope) => patch({ xAxisAffixScope })}/>
        {xCustom && <output className="number-affix-preview" aria-label={`Предпросмотр · ${otherScale}`}>{previewPositions.map((position, index) => formatXAxisNumber((index + 1) * 6, config, position)).join(' · ')}</output>}
      </section>}
      <section className="number-affix-group">
        <h4>Подписи значений</h4>
        <SettingsCheckbox ariaLabel="Как на шкале значений" isSelected={linked} onChange={(isLinked) => patch(isLinked ? { valueLabelAffixesLinked: true } : { valueLabelAffixesLinked: false, valueLabelPrefix: config.valueLabelPrefix ?? config.numberPrefix ?? '', valueLabelSuffix: config.valueLabelSuffix ?? config.numberSuffix ?? '' })}><SettingLabel clip="number-affix-link" text="При включении подписи данных повторяют префикс и суффикс шкалы. Выключите, чтобы задать для подписей свой текст.">Как на шкале значений</SettingLabel></SettingsCheckbox>
        {!linked && <AffixFields prefix={config.valueLabelPrefix ?? ''} suffix={config.valueLabelSuffix ?? ''} onChange={({ prefix, suffix }) => patch({ valueLabelPrefix: prefix ?? config.valueLabelPrefix, valueLabelSuffix: suffix ?? config.valueLabelSuffix })}/>}
        {(yCustom || !linked) && <output className="number-affix-preview" aria-label="Предпросмотр аффиксов">{formatChartNumber(1234.5, config)}</output>}
      </section>
      {(yCustom || (!hideXAxis && xCustom) || !linked || config.valueLabelPrefix || config.valueLabelSuffix) && <button type="button" className="reset-element" onClick={() => patch({
        ...resetValueScale, ...(!hideXAxis ? resetOtherScale : {}),
        valueLabelAffixesLinked: true, valueLabelPrefix: undefined, valueLabelSuffix: undefined,
      })}>Сбросить все аффиксы</button>}
    </div>
  </details>
}
