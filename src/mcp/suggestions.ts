import type { ChartInput } from './chart'

// Only send fixed instructions. Table values and user-authored labels never
// become part of the follow-up message.
export function suggestions(input: ChartInput) {
  const {kind,composition,emphasis,callouts,settings}=input
  const actions:string[]=[]
  const many=(input.roles?.y?.length ?? input.yLabels?.length ?? 1)>1
  if(composition) {
    actions.push('Сравнить максимумы на панелях','Подписать крайние значения')
  } else if(kind==='line') {
    if(many && !emphasis) actions.push('Выделить лидера в конце периода')
    if(!callouts?.some(n=>n.type==='text')) actions.push('Подписать максимум')
    actions.push('Показать изменение за период')
  } else if(kind.includes('normalized')) {
    actions.push('Выделить крупнейшую долю','Подписать доли от 10%')
  } else if(kind==='horizontal-bar' || kind==='bar') {
    if(!many && !emphasis) actions.push('Выделить максимум')
    if(settings?.showValues===false) actions.push('Подписать значения')
    else if(!many) actions.push('Показать медиану')
  } else if(kind==='scatter' || kind==='bubble') {
    actions.push('Подписать крайние точки','Показать медиану по вертикальной оси')
  }
  return actions.slice(0,2)
}
