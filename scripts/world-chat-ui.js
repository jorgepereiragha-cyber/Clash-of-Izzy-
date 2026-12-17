// The authenticated kingdom request helper owns the session and timeout.
const panel=document.getElementById("worldChat");
const form=document.getElementById("chatCompose");
const input=document.getElementById("chatText");
const list=document.getElementById("chatMessages");
const status=document.getElementById("chatStatus");
const latest=document.getElementById("chatLatest");
const older=document.getElementById("chatOlder");
const route="/game/world-chat";
let busy=false,cursor=null,next=null,pending=null;

function row(item){
  const article=document.createElement("article");
  const label=document.createElement("strong"),text=document.createElement("p"),button=document.createElement("button");
  const time=new Date(item.sent).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  label.textContent=item.nickname+(item.mine?" (você)":"")+" · "+time;
  text.textContent=item.message;
  button.type="button";
  button.className="secondary";
  button.textContent=item.mine?"Excluir":"Denunciar";
  button.addEventListener("click",()=>{
    if(busy||!confirm(item.mine?"Excluir sua mensagem?":"Denunciar e ocultar esta mensagem para revisão?"))return;
    void update(null,{action:item.mine?"remove":"report",id:item.id});
  });
  article.append(label,text,button);
  return article;
}
async function update(before,command=null,automatic=false){
  if(busy||!panel.open||document.hidden)return;
  busy=true;
  if(!automatic)status.textContent="Sincronizando…";
  panel.setAttribute("aria-busy","true");
  form.querySelector("button").disabled=latest.disabled=older.disabled=true;
  let confirmed=false;
  try{
    if(command){
      const result=await window.request(route,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(command)});
      if(result.success!==true)throw Error("Ação não confirmada pelo servidor.");
      confirmed=true;
      if(command.action==="post"){
        if(input.value.trim()===command.message)input.value="";
        pending=null;
      }
    }
    const data=await window.request(route+(before?"?before="+before:""));
    const messages=data.messages.map(row);
    list.replaceChildren(...messages);
    list.scrollTop=0;
    cursor=before;
    next=data.before;
    status.textContent=command?.action==="report"?"Denúncia enviada.":messages.length?
      (before?"Mensagens anteriores":"Mais recentes primeiro"):"Nenhuma mensagem nesta página.";
  }catch(error){
    status.textContent=confirmed?"Ação confirmada. Atualize para ver as mensagens.":error.message;
  }finally{
    busy=false;
    panel.removeAttribute("aria-busy");
    form.querySelector("button").disabled=latest.disabled=false;
    older.disabled=!next;
  }
}
form.addEventListener("submit",event=>{
  event.preventDefault();
  const message=input.value.trim();
  if(!message||busy)return;
  if(!crypto.randomUUID){status.textContent="Use uma conexão segura e um navegador atualizado para enviar.";return;}
  if(pending?.message!==message)pending={action:"post",message,requestId:crypto.randomUUID()};
  void update(null,pending);
});
latest.addEventListener("click",()=>void update(null));
older.addEventListener("click",()=>void update(next));
panel.addEventListener("toggle",()=>{if(panel.open)void update(null);});
document.getElementById("openWorldChat").addEventListener("click",()=>{panel.open=true;});
window.setInterval(()=>{
  if(panel.open&&!cursor&&!list.scrollTop&&!list.contains(document.activeElement)&&!document.hidden)void update(null,null,true);
},30000);
