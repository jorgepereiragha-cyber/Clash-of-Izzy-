// Short detours for tap-to-move only. Keep the joystick and dodges under direct control.
export function route(run,x,z){
 const start={x:run.x,z:run.z},goal={x,z}
 const visible=(a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z,n=Math.ceil(Math.hypot(dx,dz)*5)
  for(let k=1;k<=n;k++)if(run.obstructed(a.x+dx*k/n,a.z+dz*k/n))return false
  return true
 }
 if(visible(start,goal)||run.obstructed(x,z))return [goal]
 const dx=Math.round(x-start.x),dz=Math.round(z-start.z)
 const todo=[{...start,i:0,j:0}],seen=new Set([0])
 for(let n=0;n<todo.length&&n<1900;n++){
  const a=todo[n]
  if(Math.abs(x-a.x)<=1&&Math.abs(z-a.z)<=1&&visible(a,goal)){
   const path=[goal]
   let t=a
   while(t.parent){
    if(!visible(t.parent,path[0]))path.unshift({x:t.x,z:t.z})
    t=t.parent
   }
   return path
  }
  for(const [i,j] of [[a.i+1,a.j],[a.i-1,a.j],[a.i,a.j+1],[a.i,a.j-1]]){
   const id=i+j*256
   if(seen.has(id)||Math.abs(i-dx/2)>Math.abs(dx/2)+8||Math.abs(j-dz/2)>Math.abs(dz/2)+8)continue
   const b={x:start.x+i,z:start.z+j,i,j,parent:a}
   if(visible(a,b)){seen.add(id);todo.push(b)}
  }
 }
 return [goal]
}
