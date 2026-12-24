export type EditorStep = 'source' | 'data' | 'chart' | 'design'

export const editorSteps: { id: EditorStep; number: string; label: string; accent: string }[] = [
  { id: 'source', number: '1', label: 'Загрузка', accent: '#36a476' },
  { id: 'data', number: '2', label: 'Проверка данных', accent: '#e033ab' },
  { id: 'chart', number: '3', label: 'Тип графика', accent: '#f56000' },
  { id: 'design', number: '4', label: 'Настройка', accent: '#4568e1' },
]
