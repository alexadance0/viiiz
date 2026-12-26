import type { PlotBounds } from '../components/chartDecorations'

export type Space = ReturnType<typeof measureSpace>
export type Raster = { pixels:Uint8ClampedArray; width:number; height:number; scaleX:number; scaleY:number }

// Read the settled PNG once, even when there are multiple panels.
export async function readRaster(image:string,canvas:HTMLElement):Promise<Raster> {
  const img=new Image()
  img.src='data:image/png;base64,'+image
  await img.decode()
  const surface=document.createElement('canvas')
  const width=surface.width=img.width, height=surface.height=img.height
  const ctx=surface.getContext('2d')!
  ctx.drawImage(img,0,0)
  return {pixels:ctx.getImageData(0,0,width,height).data,width,height,
    scaleX:width/canvas.clientWidth,scaleY:height/canvas.clientHeight}
}

// The panel rectangle is in viewport pixels, all queries are local CSS pixels.
export function measureSpace(image:Raster,frame:DOMRect,plot:PlotBounds,background='#fff') {
  const {pixels,width,height,scaleX,scaleY}=image
  const ctx=document.createElement('canvas').getContext('2d')!
  ctx.fillStyle=background
  ctx.fillRect(0,0,1,1)
  const bg=ctx.getImageData(0,0,1,1).data
  const {left,right,top,bottom}=plot
  const cols=Math.max(1,Math.ceil((right-left)/4)),rows=Math.max(1,Math.ceil((bottom-top)/4))
  const dx=(right-left)/cols,dy=(bottom-top)/rows
  const stride=cols+1, sum=new Uint32Array(stride*(rows+1))
  const x=(i:number)=>Math.max(0,Math.min(width,Math.round((frame.left+left+dx*i)*scaleX)))
  const y=(j:number)=>Math.max(0,Math.min(height,Math.round((frame.top+top+dy*j)*scaleY)))
  for(let j=0;j<rows;j++){
    const start=y(j),end=y(j+1)
    for(let i=0;i<cols;i++){
      const l=x(i),r=x(i+1),k=(j+1)*stride+i+1
      let hit=0
      for(let v=start;v<end && !hit;v++) for(let u=l;u<r;u++){
        const p=4*(v*width+u)
        if(Math.max(Math.abs(pixels[p]-bg[0]),Math.abs(pixels[p+1]-bg[1]),Math.abs(pixels[p+2]-bg[2]))>48){hit=1;break}
      }
      sum[k]=hit+sum[k-1]+sum[k-stride]-sum[k-stride-1]
    }
  }
  function inkAt(l:number,t:number,w:number,h:number) {
    const a=Math.max(0,Math.min(cols,Math.floor((l-left)/dx)))
    const b=Math.max(0,Math.min(cols,Math.ceil((l+w-left)/dx)))
    const c=stride*Math.max(0,Math.min(rows,Math.floor((t-top)/dy)))
    const d=stride*Math.max(0,Math.min(rows,Math.ceil((t+h-top)/dy)))
    return sum[d+b]-sum[d+a]-sum[c+b]+sum[c+a]
  }
  const cw=(right-left)/28,ch=(bottom-top)/14
  const ink=Array.from({length:14},(_,j)=>Array.from({length:28},(_,i)=>
    inkAt(left+i*cw,top+j*ch,cw,ch)?'#':' ').join(''))
  return {inkAt,ink,free:freeRects(ink,left,top,cw,ch)}
}

// Enumerate blank runs shared by consecutive rows. Prefer wide text-sized
// rectangles and avoid returning several versions of the same pocket.
export function freeRects(grid:string[],left:number,top:number,cw:number,ch:number) {
  const candidates:number[][]=[]
  for(let a=0;a<grid.length;a++){
    const blocked=Array(grid[a].length).fill(false)
    for(let b=a;b<grid.length;b++){
      let start=0
      for(let i=0;i<=blocked.length;i++){
        if(i<blocked.length && !(blocked[i] ||= grid[b][i]==='#'))continue
        const w=Math.floor((i-start)*cw)-12,h=Math.floor((b-a+1)*ch)-12
        if(w>=64 && h>=22)candidates.push([Math.ceil(left+start*cw)+6,Math.ceil(top+a*ch)+6,w,h])
        start=i+1
      }
    }
  }
  const score=([,,w,h]:number[])=>w*Math.min(h,w*.7)
  const chosen:number[][]=[]
  for(const box of candidates.sort((a,b)=>score(b)-score(a))){
    const [x,y,w,h]=box
    if(chosen.every(([l,t,width,height])=>x+w<=l||x>=l+width||y+h<=t||y>=t+height)) chosen.push(box)
    if(chosen.length===3)break
  }
  return chosen
}
