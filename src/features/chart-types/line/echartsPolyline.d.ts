declare module 'echarts/lib/chart/line/poly.js' {
  export class ECPolyline {
    constructor(options: { shape: { points: Float32Array; smooth: number; connectNulls: boolean } })
    getPointOn(value: number, dimension: 'x' | 'y'): [number, number] | undefined
  }
}
