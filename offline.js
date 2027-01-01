(() => {
  const panel=document.getElementById('pwa-offline-panel');
  const button=document.getElementById('pwa-download');
  const status=document.getElementById('pwa-status');
  const progress=document.getElementById('pwa-progress');
  if(!panel || !('serviceWorker' in navigator) || !window.isSecureContext){
    if(status)status.textContent='HTTPS 주소에서 오프라인 저장을 사용할 수 있습니다.';
    if(button)button.disabled=true;
    return;
  }
  let registration;
  function send(type){
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      channel.port1.onmessage=({data})=>{
        if(data.total){progress.max=data.total;progress.value=data.count;status.textContent='저장된 자료 '+data.count+' / '+data.total;}
        if(data.type==='error'){channel.port1.close();reject(Error(data.message));}
        if(data.type==='done'||data.type==='status'){channel.port1.close();resolve(data);}
      };
      (registration.active || navigator.serviceWorker.controller).postMessage({type},[channel.port2]);
    });
  }
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(async reg=>{
    registration=reg;button.disabled=false;
    const data=await send('STATUS');
    if(data.count===data.total)status.textContent='오프라인 자료가 저장되었습니다.';
    else status.textContent='인터넷 없이 학습하려면 전체 자료를 저장하세요.';
  }).catch(()=>{status.textContent='오프라인 준비에 실패했습니다. 연결을 확인하세요.';});
  button.addEventListener('click',async()=>{
    if(!registration)return;
    button.disabled=true;
    try{
      if(navigator.storage && navigator.storage.persist) await navigator.storage.persist().catch(()=>false);
      await send('DOWNLOAD');status.textContent='오프라인 자료 저장이 완료되었습니다.';
    }catch(e){status.textContent='저장이 중단되었습니다. 인터넷과 기기 저장 공간을 확인하고 다시 시도하세요.';}
    finally{button.disabled=false;}
  });
})();
