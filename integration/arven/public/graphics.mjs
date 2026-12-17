export const modes=['Máxima','Automática','Leve']
export const levels=['Ampla','Normal','Próxima']
export function settings(input={}){
 return {quality:[0,1,2].includes(input?.quality)?input.quality:0,
  zoom:[0,1,2].includes(input?.zoom)?input.zoom:1,showFPS:input?.showFPS===true}
}
export function resolution(w,h,density,quality,factor=1){
 const pixels=[4200000,3000000,1250000][quality],cap=[2.5,2,1.25][quality]
 return Math.min(density,cap,Math.sqrt(pixels/(w*h)),4096/w,4096/h)*(quality===1?factor:1)
}
export function cameraScale(w,h,zoom){
 return Math.max(w/41,h/28,Math.min(w/12,h/17)*[.79,1,1.33][zoom])
}
export class Meter{
 constructor(){this.reset()}
 reset(){this.begin=0;this.count=0;this.fps=0;this.factor=1;this.fast=0}
 sample(now,automatic){
  if(!this.begin){this.begin=now;return}
  this.count++
  const elapsed=now-this.begin
  if(elapsed<1100)return
  this.fps=Math.round(this.count*1000/elapsed);this.begin=now;this.count=0
  if(!automatic)return
  this.fast=this.fps>51?this.fast+1:0
  if(this.fps<32)this.factor=Math.max(.64,this.factor-.12)
  if(this.fast>=3){this.fast=0;this.factor=Math.min(1,this.factor+.12)}
 }
}
