// Local test harness only; never imported by the production Worker.
import { ContainmentAuthority } from "./containment-authority.js";

export class LocalAuthority {
  constructor(ctx) {
    this.ctx=ctx;
  }
  async fetch(request) {
    const {op, now, args={}}=await request.json();
    const core=new ContainmentAuthority(this.ctx,{now:()=>now});
    if(op==="provision"){
      ContainmentAuthority.provisionIsolated(this.ctx,{...args,now});
      return Response.json({status:"PROVISIONED"});
    }
    if(!["admission","register","issueCycle","observe","authorizeOpen","contain","commandAllowed"].includes(op))return new Response(null,{status:400});
    return Response.json(core[op](args));
  }
}
export default {fetch(){return new Response(null,{status:404});}};
