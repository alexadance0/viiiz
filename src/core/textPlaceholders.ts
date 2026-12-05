import type { ChartAnnotation } from './types'

export const chartTextPlaceholders = {
  title: 'Заголовок графика',
  subtitle: 'Подзаголовок графика',
  note: 'Комментарий к графику',
  source: 'Источник: данные пользователя',
  xAxisTitle: 'Подпись оси X',
  yAxisTitle: 'Подпись оси Y',
} as const

export const annotationPlaceholder = 'Текст аннотации'

export const hasAnnotationPlaceholder = (annotation: ChartAnnotation) =>
  (annotation.html ?? annotation.fragments.map((fragment) => fragment.text).join('')) === annotationPlaceholder
