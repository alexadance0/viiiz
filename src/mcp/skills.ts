import { relevant, type Situation } from './principles'
import { z } from 'zod'
import annotations from '../../skills/viiiz-annotations/SKILL.md?raw'
import trend from '../../skills/viiiz-trend/SKILL.md?raw'
import comparison from '../../skills/viiiz-comparison/SKILL.md?raw'
import structure from '../../skills/viiiz-structure/SKILL.md?raw'
import color from '../../skills/viiiz-color/SKILL.md?raw'
import typography from '../../skills/viiiz-typography/SKILL.md?raw'
import composition from '../../skills/viiiz-composition/SKILL.md?raw'
import reference from '../../skills/viiiz-reference/SKILL.md?raw'

import editorial from '../../skills/viiiz-editorial/SKILL.md?raw'
import scenarios from '../../skills/viiiz-scenarios/SKILL.md?raw'

const guides = { editorial, scenarios, trend, comparison, structure, color, typography, composition, reference, annotations }
type Skill = keyof typeof guides
export const skillInput = z.array(z.enum(Object.keys(guides) as [Skill,...Skill[]])).max(3).optional()
  .describe('Only relevant design guides. Use reference for screenshots, annotations for leaders, typography for copy and color for palette roles.')
export function designSkills(goal:string, requested?:Skill[], situation:Situation={}) {
  const match:Record<string,Skill>={trend:'trend',ranking:'comparison',change:'comparison',comparison:'comparison',parts:'structure'}
  const selected=requested ?? (match[goal] ? [match[goal]] : [])
  const rules=relevant({goal,...situation})
  const primary=selected.find(k=>['structure','trend','comparison','composition','reference'].includes(k))
  return Object.fromEntries([...new Set(selected)].map(key=>{
    const body=guides[key].split('---').slice(2).join('---').trim()
    const notes=key===primary?rules.map(p=>p.id+' — '+[p.advice,p.visual?.apply,p.exception].filter(Boolean).join(' ')):[]
    return [key,[body,...notes].join('\n')]
  }))
}

export function editorialGuides() {
  return designSkills('', ['editorial','scenarios','typography','color'])
}
