(()=>{'use strict';
 const help=document.querySelector('#hint'), heading=document.querySelector('h1');
 const fail=(title,msg)=>{heading.textContent=title;help.textContent=msg};
 async function launch(){
  let token=location.hash.slice(1);
  if(!token)return;
  history.replaceState(null,'',location.pathname);
  fail('正在開啟圖譜','載入目錄後，會依需要讀取圖像與音訊。');
  if(!crypto.subtle)return fail('請改用 Safari 開啟','請用 Safari 重新點選 GitHub 私人頁面上的連結。');
  if(!/^[\da-f]{64}$/.test(token))throw Error('link');
  const bytes=Uint8Array.from(token.match(/../g),x=>parseInt(x,16));
  const key=await crypto.subtle.importKey('raw',bytes,{name:'AES-GCM'},false,['decrypt']);
  bytes.fill(0);token='';
  const enc=new TextEncoder();
  // The encrypted catalog identifies the objects stored outside the Pages build.
  const remote=new Set();
  const mediaRoot='https://raw.githubusercontent.com/benny10030671-commits/atlas-reader/d37a1fdc3fb4038c027dda00dfdff2b270fffbed/content/';
  const apiRoot='https://api.github.com/repos/benny10030671-commits/atlas-reader/contents/content/';
  const ref='d37a1fdc3fb4038c027dda00dfdff2b270fffbed';
  const options={credentials:'omit',referrerPolicy:'no-referrer'};
  let retryRawAt=0;
  async function fetchMedia(id){
   if(Date.now()>=retryRawAt){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
     const r=await fetch(mediaRoot+id+'.bin',{...options,signal:controller.signal});
     if(r.ok)return await r.arrayBuffer();
     if(r.status===429)throw Error('rate');
    }catch(e){
     if(e.message==='rate')throw e;
     retryRawAt=Date.now()+300000;
    }finally{clearTimeout(timer)}
   }
   // Some institutional networks can reach GitHub's API but not its raw file host.
   const r=await fetch(apiRoot+id+'.bin?ref='+ref,{...options,headers:{Accept:'application/vnd.github.raw+json'}});
   if(r.status===429||r.status===403)throw Error('rate');
   if(!r.ok)throw Error('network');
   return r.arrayBuffer();
  }
  async function fetchObject(id){
   if(!/^[a-f0-9]{32}$|^book$/.test(id))throw Error('file');
   let a;
   if(remote.has(id))a=new Uint8Array(await fetchMedia(id));
   else{
    const r=await fetch('content/'+id+'.bin',{...options,cache:id==='book'?'no-cache':'default'});
    if(!r.ok)throw Error('network');
    a=new Uint8Array(await r.arrayBuffer());
   }
   return crypto.subtle.decrypt({name:'AES-GCM',iv:a.subarray(0,12),additionalData:enc.encode(id)},key,a.subarray(12))
  }
  const data=JSON.parse(new TextDecoder().decode(await fetchObject('book')));
  for(const id of data.remote||[])remote.add(id);
  const pool=new Map(),pending=new Map();
  const get=async id=>{
   if(!Object.hasOwn(data.files,id))throw Error('entry');
   if(pool.has(id)){const u=pool.get(id);pool.delete(id);pool.set(id,u);return u}
   if(pending.has(id))return pending.get(id);
   const p=fetchObject(data.files[id]).then(buf=>{
    const u=URL.createObjectURL(new Blob([buf],{type:id.startsWith('mp')?'audio/mpeg':data.png?.includes(id)?'image/png':'image/jpeg'}));
    pool.set(id,u);
    if(pool.size>72)for(const [k,v] of pool){
     if(pool.size<=56)break;
     if(k!==id&&!document.querySelector('img[data-asset="'+k+'"],audio[src="'+v+'"]')){pool.delete(k);URL.revokeObjectURL(v)}
    }
    return u
   }).finally(()=>pending.delete(id));
   pending.set(id,p);return p
  };
  async function show(im){
   if(im.dataset.started)return;im.dataset.started='1';
   try{const url=await get(im.dataset.asset);if(im.isConnected)im.src=url}
   catch(err){if(!im.isConnected)return;
    const b=document.createElement('button');b.type='button';b.textContent=err.message==='rate'?'GitHub 暫時限制讀取，請稍後重試':'載入失敗，點此重試';b.className='imageRetry';
    b.onclick=e=>{e.preventDefault();e.stopPropagation();b.remove();delete im.dataset.started;show(im)};
    im.after(b)
   }
  }
  const lazy=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){lazy.unobserve(entry.target);show(entry.target)}
  },{rootMargin:'250px'});
  function load(el){if(lazy&&el.loading==='lazy')lazy.observe(el);else show(el)}
  const observer=new MutationObserver(list=>{
   function images(el,fn){
    if(el.nodeType!==1)return;
    if(el.matches('img[data-asset]'))fn(el);
    el.querySelectorAll('img[data-asset]').forEach(fn);
   }
   for(const mutation of list){
    if(lazy)for(const el of mutation.removedNodes)images(el,im=>lazy.unobserve(im));
    for(const el of mutation.addedNodes)images(el,load)
   }
  });
  const style=document.querySelector('style');style.textContent=data.css;
  document.documentElement.lang='zh-Hant-TW';document.body.innerHTML=data.body;
  observer.observe(document.body,{childList:true,subtree:true});
  window.loadRecording=get;
  const script=document.createElement('script');script.src=URL.createObjectURL(new Blob([data.script],{type:'text/javascript'}));
  script.onload=()=>URL.revokeObjectURL(script.src);
  document.body.appendChild(script);
 }
 launch().catch(()=>fail('無法開啟圖譜','請確認網路連線，再從 GitHub 私人儲存庫的首頁重新點選「開啟互動圖譜」。'));
})();
