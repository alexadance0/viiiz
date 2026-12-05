import { readFile } from 'node:fs/promises'

const folder = new URL('../src/features/editor/model/data/', import.meta.url)
const readData = async (file) => JSON.parse(await readFile(new URL(`${file}.json`, folder), 'utf8'))
const [climate, music, kills, life, birth, economics, f1, snapshots] = await Promise.all([
  ...['perthClimate', 'usMusicRevenue1973_2025', 'zywooWeaponKills', 'lifeExpectancy2023',
    'usBornInSameState2024', 'timeSeriesExamples', 'f1ConstructorStandings'].map(readData),
  readFile(new URL('./settings-demo-sources.json', import.meta.url), 'utf8').then(JSON.parse),
])

function data(name, source, columns, rows) {
  const [xField, ...fields] = columns
  const yFields = fields.filter((field) => field !== 'Группа')
  return {
    name, source, xField, yFields,
    table: { name, columns, rows: rows.map((row) => Object.fromEntries(columns.map((key, index) => [key, row[index]]))) },
  }
}

export const examples = Object.fromEntries(Object.entries(snapshots).map(([id, snapshot]) => [
  id, data(snapshot.title, snapshot.source, snapshot.columns, snapshot.dates
    ? snapshot.rows.map(([year, ...values]) => [new Date(`${year}-01-01T00:00:00Z`), ...values])
    : snapshot.rows),
]))

const months = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']
const perthSource = 'Australian Bureau of Meteorology · Perth Metro'
const perthRows = climate.months.map((row, index) => [months[index], row.maximumTemperature, row.minimumTemperature])
export const weather = data('Температура в Перте, °C', perthSource, ['Месяц', 'Макс.', 'Мин.'], perthRows.filter((_, index) => index % 2 === 0))
export const rain = data('Осадки в Перте, мм', perthSource, ['Месяц', 'Осадки'], climate.months.map((row, index) => [months[index], row.rainfall]).filter((_, index) => index % 2 === 0))

const musicSource = 'RIAA · US Revenue Database'
const formats = { vinyl: 'Винил', cd: 'CD', downloads: 'Загрузки', streaming: 'Стриминг', cassette: 'Кассеты' }
const musicValue = (row, key) => row.adjusted[music.groups.indexOf(key)]
const musicYears = [2005, 2016].map((year) => music.years.find((row) => row.year === year))
export const musicFormats = data('Музыкальные форматы в США, млрд $', musicSource, ['Формат', '2005', '2016'],
  ['downloads', 'cd', 'vinyl', 'streaming'].map((key) => [formats[key], ...musicYears.map((row) => musicValue(row, key))]))
export const musicStream = data('Музыкальная выручка в США, млрд $', musicSource, ['Год', ...Object.values(formats)],
  music.years.map((row) => [new Date(`${row.year}-01-01T00:00:00Z`), ...Object.keys(formats).map((key) => musicValue(row, key))]))

export const weaponCounts = data('ZywOo: киллы по типам оружия', 'HLTV', ['Год', 'Винтовки', 'Снайперские', 'Пистолеты'],
  kills.filter((row) => ['2019', '2021', '2023', '2025'].includes(row.Год)).map((row) => [row.Год, row.Винтовки, row['Снайперские винтовки'], row.Пистолеты]))
export const yearlyKills = data('ZywOo: киллы из снайперских винтовок', 'HLTV', ['Год', 'Киллы'],
  kills.filter((row) => row.Год < '2026').map((row) => [Number(row.Год), row['Снайперские винтовки']]))
export const closeRanks = data('Кубок конструкторов F1: места команд', 'Formula 1', ['Сезон', 'Haas', 'Sauber'],
  f1.map((row) => [row.Сезон, row.Haas, row.Sauber]))

const countryNames = {
  USA: 'Соединённые Штаты Америки', CAF: 'Центральноафриканская Республика', ARE: 'Объединённые Арабские Эмираты',
  KOR: 'Республика Корея', GBR: 'Соединённое Королевство', NZL: 'Новая Зеландия',
}
export const countryLife = data('Продолжительность жизни, лет · 2023', 'Our World in Data', ['Страна', 'Лет'],
  life.observations.filter(([, code]) => countryNames[code]).map(([, code, value]) => [countryNames[code], value]))
export const birthState = data('Доля жителей, родившихся в своём штате, %', 'U.S. Census Bureau · ACS 2024', ['Штат', 'Доля'],
  birth.map((row) => [row.state, row.percent]))

const inflation = economics.usInflation.observations.filter(([day, value]) => day >= '2008-01-01' && day <= '2010-12-01' && value != null)
const inflationSource = 'U.S. Bureau of Labor Statistics · FRED'
export const usInflation = data('Инфляция в США, % год к году', inflationSource, ['Месяц', 'Инфляция'],
  inflation.map(([day, value]) => [new Date(`${day}T00:00:00Z`), value]))
export const quarterlyInflation = {
  ...usInflation,
  table: { ...usInflation.table, rows: usInflation.table.rows.filter(({ Месяц }) => Месяц.getUTCMonth() % 3 === 0) },
}
export const keyRate = data('Ключевая ставка Банка России, %', 'Банк России', ['Дата', 'Ключевая ставка'],
  economics.keyRate.observations.filter(([day], index, rows) => day >= '2021-01-01' && day <= '2025-12-31'
    && (day === '2021-01-01' || index === 0 || rows[index - 1][1] !== rows[index][1]))
    .map(([day, value]) => [new Date(`${day}T00:00:00Z`), value]))
