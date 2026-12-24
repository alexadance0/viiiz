// Fixed-size, decorative plots for the sandboxed chooser. The adjacent label
// carries the precise values. Never build markup from the user's column names.
export const miniatures = `
function draw(canvas,choice,kind,data){
  if(!data?.series?.length)return
  const ctx=canvas.getContext('2d')
  canvas.hidden=false
  const dark=matchMedia('(prefers-color-scheme:dark)').matches
  const palette=dark?['#79b9ff','#ff997c','#56d3bb','#c5a6ff','#f4be5c']:['#0864ad','#cd512a','#188577','#8661b0','#bc8119']
  const muted=dark?'#73737e':'#c3c8d0'
  const focus=data.series.findIndex(s=>s.name===choice.series)
  const seriesColor=i=>palette[i]??('hsl('+Math.round(i*137.508%360)+' 62% '+(dark?'70%':'41%')+')')
  const color=i=>focus<0||i===focus?seriesColor(i):muted
  if(choice.transform){
    const ranked=data.series.map((s,i)=>({i,v:choice.transform==='delta'?s.values.at(-1)-s.values[0]:s.values.at(-1)})).sort((a,b)=>b.v-a.v)
    const lo=Math.min(0,...ranked.map(p=>p.v)),hi=Math.max(0,...ranked.map(p=>p.v))
    const pos=v=>4+92*(v-lo)/(hi-lo||1)
    ctx.setTransform(3,0,0,3,0,0)
    ctx.clearRect(0,0,100,44)
    ctx.fillStyle=muted;ctx.fillRect(pos(0)-.35,2,.7,40)
    const step=40/ranked.length
    ranked.forEach(({i,v},j)=>{
      ctx.fillStyle=seriesColor(i)
      const cy=2+step*(j+.5)
      if(kind==='dot-plot'){
        ctx.beginPath();ctx.arc(pos(v),cy,Math.min(2,step*.42),0,Math.PI*2);ctx.fill()
      }else ctx.fillRect(pos(0),cy-step*.34,pos(v)-pos(0),step*.68)
    })
    return
  }
  const values=data.series.flatMap(s=>s.values.filter(Number.isFinite))
  const low=Math.min(0,...values),high=Math.max(0,...values)
  const norm=v=>(v-low)/(high-low||1)
  const minX=Math.min(...data.x), maxX=Math.max(...data.x)
  const x=i=>3+94*(data.x[i]-minX)/(maxX-minX||1)
  const y=v=>41-38*norm(v)
  const dot=(a,b,r)=>{ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);ctx.fill()}
  ctx.setTransform(3,0,0,3,0,0)
  ctx.clearRect(0,0,100,44)
  ctx.lineJoin=ctx.lineCap='round'
  ctx.strokeStyle=muted;ctx.lineWidth=.6
  ctx.beginPath();ctx.moveTo(2,y(0));ctx.lineTo(98,y(0));ctx.stroke()
  const main=data.series[0].values
  if(kind==='scatter'){
    ctx.fillStyle=seriesColor(Math.max(0,focus))
    main.forEach((v,i)=>{if(v!=null)dot(x(i),y(v),1.7)})
  }else if(kind==='histogram'||kind==='boxplot'){
    const a=main.filter(Number.isFinite).sort((a,b)=>a-b)
    const pos=v=>(v-a[0])/(a[a.length-1]-a[0]||1)
    ctx.fillStyle=seriesColor(Math.max(0,focus))
    if(kind==='histogram'){
      const bins=Array(10).fill(0)
      for(const v of a)bins[Math.min(9,Math.floor(pos(v)*10))]++
      bins.forEach((v,i)=>ctx.fillRect(2+i*9.6,41,8.5,-38*v/Math.max(...bins)))
    }else{
      const q=p=>3+94*pos(a[Math.round((a.length-1)*p)])
      ctx.fillRect(q(0),21,q(1)-q(0),1.5)
      ctx.fillRect(q(.25),11,q(.75)-q(.25),22)
      ctx.fillStyle=muted;ctx.fillRect(q(.5),9,2,26)
    }
  }else if(kind.startsWith('normalized')){
    const levels=main.map((_,i)=>data.series.reduce((sum,s)=>sum+s.values[i],0))
    data.series.forEach((s,j)=>{
      ctx.fillStyle=color(j)
      const top=s.values.map((_,i)=>41-38*levels[i]/data.series.reduce((sum,a)=>sum+a.values[i],0))
      if(kind.endsWith('area')){
        ctx.beginPath();ctx.moveTo(3,41);top.forEach((v,i)=>ctx.lineTo(x(i),v))
        ctx.lineTo(97,41);ctx.fill()
      }else top.forEach((v,i)=>ctx.fillRect(2+96*i/top.length,v,80/top.length,41-v))
      s.values.forEach((v,i)=>levels[i]-=v)
    })
  }else{
    const panels=kind==='composition'
    const n=data.series.length
    const order=data.series.map((_,i)=>i).sort((a,b)=>Number(a===focus)-Number(b===focus))
    for(const j of order){
      const s=data.series[j]
      ctx.save()
      if(panels){ctx.translate(100*j/n,0);ctx.scale(1/n,1)}
      ctx.fillStyle=ctx.strokeStyle=color(j)
      if(kind==='line'||(panels&&data.timeline)){
        ctx.lineWidth=j===focus?2.3:focus<0?1.55:1.15
        ctx.beginPath()
        s.values.forEach((v,i)=>{
          if(v==null)return
          if(s.values[i-1]==null)ctx.moveTo(x(i),y(v))
          else ctx.lineTo(x(i),y(v))
          if(!panels && s.values[i-1]==null && s.values[i+1]==null)ctx.fillRect(x(i)-1,y(v)-1,2,2)
        })
        ctx.stroke()
        if(j===focus && (choice.intent==='peak'||choice.intent==='change')){
          const valid=s.values.filter(Number.isFinite)
          const indices=choice.intent==='peak'?[s.values.indexOf(Math.max(...valid))]:[s.values.length-1]
          for(const i of indices)if(s.values[i]!=null)dot(x(i),y(s.values[i]),2.8)
        }
      }else{
        const horizontal=kind!=='bar'
        const step=(horizontal?38:94)/s.values.length
        const size=step*.8/(panels?1:n)
        const max=Math.max(...s.values.filter(Number.isFinite))
        s.values.forEach((v,i)=>{
          if(v==null)return
          if(focus>=0)ctx.fillStyle=j===focus&&v===max?seriesColor(j):muted
          const at=3+step*(i+.1)+(panels?0:j*size)
          if(kind==='dot-plot')dot(3+94*norm(v),at+size/2,1.8)
          else if(horizontal)ctx.fillRect(3+94*norm(0),at,94*(norm(v)-norm(0)),size)
          else ctx.fillRect(at,y(0),size,y(v)-y(0))
        })
      }
      ctx.restore()
    }
  }
}
`
