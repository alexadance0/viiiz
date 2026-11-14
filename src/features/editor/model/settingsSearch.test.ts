import { describe, expect, it } from 'vitest'
import { searchSettings, type SettingsSearchEntry } from './settingsSearch'
const entry = (id: string, title: string, path: string[] = [], categoryLabel = 'График', keywords = ''): SettingsSearchEntry => ({ id, title, path, category: id, categoryLabel, keywords, kind: 'control' })
const entries = [entry('color', 'Цвет'), entry('palette', 'Палитра'), entry('font', 'Шрифт', ['Заголовок'], 'Текст'), entry('size', 'Размер', ['Заголовок'], 'Текст', 'шрифт буквы'), entry('bg', 'Цвет фона', [], 'Холст'), entry('opacity', 'Непрозрачность области'), entry('min', 'Минимум', ['Правая шкала'], 'Оси и шкалы'), entry('max', 'Максимум', ['Левая шкала'], 'Оси и шкалы')]
describe('settings search', () => {
  it.each([['палтира', 'palette'], ['шрфит', 'font'], ['wdtn', 'color'], ['background', 'bg'], ['прозрачнее', 'opacity'], ['кегль заголовка', 'size'], ['минимум правой оси', 'min']])('finds %s', (query, id) => {
    expect(searchSettings(entries, query)[0]?.id).toBe(id)
  })
  it('ranks direct matches ahead of related context', () => {
    expect(searchSettings(entries, 'цвет')[0].id).toBe('color')
  })
  it('handles natural phrasing and Russian inflections', () => {
    expect(searchSettings(entries, 'хочу сделать буквы заголовка побольше')[0]?.id).toBe('size')
  })
  it('ignores intent verbs around a setting', () => {
    expect(searchSettings(entries, 'увеличить размер заголовка')[0]?.id).toBe('size')
  })
  it('keeps unrelated and empty searches empty', () => {
    for (const query of ['', '   ', 'как сделать', 'несуществующая настройка', 'динозавр']) expect(searchSettings(entries, query)).toEqual([])
  })
})
