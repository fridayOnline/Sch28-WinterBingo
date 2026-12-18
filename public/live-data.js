/* Shared server-backed state. No school roster, progress, or rewards stored in browser persistence. */
(()=>{
  let state=null,fetching=null,repeat=false,connection,delay=1000,retryTimer,dayTimer;
  const signal='winter-bingo-sync';
  const timestamp=()=>Date.parse(state?.serverNow||'');
  function apply(next){
    if(!next||!Array.isArray(next.groups))throw Error('データの形式が不正です。');
    if(state&&Date.parse(next.serverNow)<timestamp())return;
    state=next;
    window.dispatchEvent(new Event(signal));
    clearTimeout(dayTimer);
    const n=Date.parse(next.serverNow),jst=new Date(n+9*3600000);
    const boundary=Date.UTC(jst.getUTCFullYear(),jst.getUTCMonth(),jst.getUTCDate()+1)-9*3600000;
    dayTimer=setTimeout(()=>refresh().catch(()=>{}),Math.max(500,boundary-n+100));
  }
  async function request(path,init){
    const r=await fetch(path,{cache:'no-store',...init});
    let body;try{body=await r.json()}catch{throw Error('通信エラーが発生しました。')}
    if(!r.ok){const error=new Error(body.error||'操作できませんでした。');error.status=r.status;throw error}
    return body;
  }
  function refresh(){
    if(fetching){repeat=true;return fetching}
    fetching=(async()=>{
      do{
        repeat=false;apply(await request('/api/state'));
      }while(repeat);
      return state;
    })().finally(()=>{fetching=null});
    return fetching;
  }
  function connect(){
    if(connection&&(connection.readyState===0||connection.readyState===1))return;
    clearTimeout(retryTimer);
    try{
      connection=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/ws');
      connection.onopen=()=>{delay=1000;refresh().catch(()=>{})};
      connection.onmessage=e=>{if(e.data==='invalidate')refresh().catch(()=>{})};
      connection.onclose=()=>{
        retryTimer=setTimeout(()=>{if(!document.hidden){refresh().catch(()=>{});connect()}},delay);
        delay=Math.min(delay*2,60000);
      };
      connection.onerror=()=>connection.close();
    }catch{retryTimer=setTimeout(connect,delay);delay=Math.min(delay*2,60000)}
  }
  const resume=()=>{if(!document.hidden){refresh().catch(()=>{});connect()}};
  window.addEventListener('pageshow',resume);window.addEventListener('online',resume);window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);
  async function mutate(groupId,op){
    try{
      const next=await request('/api/groups/'+encodeURIComponent(groupId)+'/card',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(op)});
      apply(next);return state;
    }catch(e){if(e.status===409||e.status===404)await refresh().catch(()=>{});throw e}
  }
  const ready=refresh().then(s=>{connect();return s});
  // The consuming page reports initial disconnection; avoid an unhandled rejection.
  ready.catch(()=>{});
  window.WinterBingoLive={
    ready,refresh,mutate,request,signal,state:()=>state,
    groups:()=>state?.groups||[],
    read:(id)=>state?.groups.find(g=>g.id===id),
    art:(id,mode)=>'/board-art/'+([0,1,2].includes(Number(mode))?Number(mode):0)+'-'+Math.max(0,Math.min(11,id.charCodeAt(0)-65))+'.png'
  };
})();
