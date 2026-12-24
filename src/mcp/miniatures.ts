// Fixed-size, decorative plots for the sandboxed chooser. The adjacent label
// carries the precise values. Never build markup from the user's column names.
export const miniatures = `
function draw(canvas,choice,kind,data){
  if(!data?.series?.length)return
  if(kind==='indexed-line'){
    kind='line'
    data={...data,series:data.series.map(s=>({...s,values:s.values.map(v=>v==null?null:v/s.values[0]*100)}))}
  }
  const ctx=canvas.getContext('2d')
  canvas.hidden=false
  const dark=matchMedia('(prefers-color-scheme:dark)').matches
  const palette=dark?['#c6abff','#ff997c','#56d3bb','#f598c3','#f4be5c']:['#6941c6','#cd512a','#188577','#b03c73','#bc8119']
  const muted=dark?'#73737e':'#c3c8d0'
  const focus=data.series.findIndex(s=>s.name===choice.series)
  const seriesColor=i=>palette[i]??('hsl('+Math.round(i*137.508%360)+' 62% '+(dark?'70%':'41%')+')')
  const entityColor=(i,j)=>choice.entity==null || choice.entity===i?seriesColor(j):muted
  const color=i=>focus<0||i===focus?seriesColor(i):muted
  if(choice.transform==='delta'){
    const pairs=data.timeline?data.series.map(s=>[s.values[0],s.values.at(-1)]):
      data.series[0].values.map((v,i)=>[v,data.series[1].values[i]])
    const values=pairs.flat()
    const lo=Math.min(...values,kind==='bar'?0:Infinity),hi=Math.max(...values,kind==='bar'?0:-Infinity)
    const pct=v=>hi===lo ? .5 : (v-lo)/(hi-lo)
    ctx.setTransform(3,0,0,3,0,0)
    ctx.clearRect(0,0,100,44)
    ctx.lineWidth=1.6;ctx.lineCap='round'
    const line=(x,y,u,v)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()}
    const point=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
    const step=38/pairs.length
    pairs.forEach(([a,b],i)=>{
      const x=5+90*pct(a),u=5+90*pct(b),y=3+(i+.5)*step
      ctx.strokeStyle=muted
      if(kind==='slope'){
        ctx.strokeStyle=ctx.fillStyle=entityColor(i,i)
        const start=40-36*pct(a),end=40-36*pct(b)
        line(12,start,88,end);point(12,start,2);point(88,end,2)
      }else if(kind==='bar'){
        const w=94/pairs.length
        ;[a,b].forEach((v,j)=>{
          ctx.fillStyle=entityColor(i,j)
          ctx.fillRect(3+w*(i+.1+.42*j),41-38*pct(0),.38*w,38*(pct(0)-pct(v)))
        })
      }else if(kind==='arrow-plot'){
        ctx.strokeStyle=ctx.fillStyle=entityColor(i,b<a?1:0)
        const h=Math.min(4,step*.38,Math.abs(u-x)*.6)
        if(a===b)point(x,y,1.6)
        else{line(x,y,u,y);for(const d of [-1,1])line(u,y,u-Math.sign(u-x)*h,y+d*h*.8)}
      }else{
        line(x,y,u,y)
        ctx.fillStyle=entityColor(i,0);point(x,y,Math.min(2.5,step*.4))
        ctx.fillStyle=entityColor(i,1);point(u,y,Math.min(2.5,step*.4))
      }
    })
    return
  }
  if(choice.transform==='latest'){
    const ranked=data.series.map((s,i)=>({i,v:s.values.at(-1)})).sort((a,b)=>b.v-a.v)
    const lo=Math.min(0,...ranked.map(p=>p.v)),hi=Math.max(0,...ranked.map(p=>p.v))
    const pos=v=>4+92*(v-lo)/(hi-lo||1)
    ctx.setTransform(3,0,0,3,0,0)
    ctx.clearRect(0,0,100,44)
    ctx.fillStyle=muted;ctx.fillRect(pos(0)-.35,2,.7,40)
    const step=40/ranked.length
    ranked.forEach(({i,v},j)=>{
      ctx.fillStyle=entityColor(i,i)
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
    main.forEach((v,i)=>{
      if(v==null)return
      const chosen=choice.indices?.includes(i)
      ctx.fillStyle=choice.indices&&!chosen?muted:seriesColor(0)
      dot(x(i),y(v),chosen?2.8:1.7)
    })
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
    const points=[]
    data.series.forEach((s,j)=>{
      ctx.fillStyle=color(j)
      const top=s.values.map((_,i)=>41-38*levels[i]/data.series.reduce((sum,a)=>sum+a.values[i],0))
      if(kind.endsWith('area')){
        ctx.beginPath();ctx.moveTo(3,41);top.forEach((v,i)=>ctx.lineTo(x(i),v))
        ctx.lineTo(97,41);ctx.fill()
      }else top.forEach((v,i)=>ctx.fillRect(2+96*i/top.length,v,80/top.length,41-v))
      s.values.forEach((v,i)=>{
        levels[i]-=v
        if(j===focus && choice.indices?.includes(i)){
          const bottom=41-38*levels[i]/data.series.reduce((sum,a)=>sum+a.values[i],0)
          points.push([kind.endsWith('area')?x(i):2+(96*i+40)/top.length,(top[i]+bottom)/2])
        }
      })
    })
    for(const [a,b] of points){
      ctx.fillStyle=dark?'#242428':'#fff';dot(a,b,3.2)
      ctx.fillStyle=seriesColor(focus);dot(a,b,2.1)
    }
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
        const local=s.values.filter(Number.isFinite)
        const min=Math.min(...local),span=Math.max(...local)-min
        const lineY=panels&&data.independent?v=>span?41-38*(v-min)/span:22:y
        ctx.lineWidth=j===focus?2.3:focus<0?1.55:1.15
        ctx.beginPath()
        s.values.forEach((v,i)=>{
          if(v==null)return
          if(s.values[i-1]==null)ctx.moveTo(x(i),lineY(v))
          else ctx.lineTo(x(i),lineY(v))
          if(!panels && s.values[i-1]==null && s.values[i+1]==null)ctx.fillRect(x(i)-1,lineY(v)-1,2,2)
        })
        ctx.stroke()
        if(j===focus && choice.indices){
          for(const i of choice.indices){
            ctx.save()
            ctx.translate(x(i),y(s.values[i]))
            if(panels)ctx.scale(n,1)
            dot(0,0,2.8)
            ctx.restore()
          }
        }
      }else{
        const horizontal=kind!=='bar'
        const step=(horizontal?38:94)/s.values.length
        const size=step*.8/(panels?1:n)
        s.values.forEach((v,i)=>{
          if(v==null)return
          if(focus>=0)ctx.fillStyle=j===focus&&(!choice.indices||choice.indices.includes(i))?seriesColor(j):muted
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
