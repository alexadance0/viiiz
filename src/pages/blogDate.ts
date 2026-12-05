export const chartGuideDate = '2026-09-24'

const blogDateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatBlogDate(date: string) {
  return blogDateFormatter.format(new Date(date)).replace(/\sг\.$/, '')
}
