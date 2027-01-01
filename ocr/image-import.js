(() => {
  const fileInput=document.getElementById('image-import-file');
  const status=document.getElementById('image-import-status');
  const list=document.getElementById('image-import-list');
  const auto=document.getElementById('image-import-auto');
  const choose=document.getElementById('image-import-choose');
  const apply=document.getElementById('image-import-apply');
  if(!fileInput)return;
  let rows=[],busy=false,worker=null,workerURL='';
  const loadScript=src=>new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=src;
    script.onload=resolve;script.onerror=()=>reject(Error('인식 구성요소를 불러오지 못했습니다.'));
    document.head.append(script);
  });
  const decode=b64=>new TextDecoder().decode(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)));
  async function prepare(){
    if(worker)return;
    if(!window.Tesseract)await loadScript('./ocr/tesseract.min.js');
    if(!window.MoakongOCRAssets)await loadScript('./ocr/assets.js');
    const a=window.MoakongOCRAssets;
    const intercept=`;(function(){
      const models=${JSON.stringify({eng:a.eng,kor:a.kor})};
      const original=self.fetch.bind(self);
      self.fetch=(url,options)=>{
        const key=String(url)==='https://moakong.invalid/lang/eng.traineddata.gz'?'eng':
          String(url)==='https://moakong.invalid/lang/kor.traineddata.gz'?'kor':null;
        if(!key)return original(url,options);
        const bytes=Uint8Array.from(atob(models[key]),c=>c.charCodeAt(0));
        return Promise.resolve(new Response(bytes,{status:200}));
      };
    })();\n`;
    workerURL=URL.createObjectURL(new Blob([decode(a.core),'\n',intercept,decode(a.worker)],{type:'text/javascript'}));
    worker=await Tesseract.createWorker('eng+kor',1,{
      workerPath:workerURL,workerBlobURL:false,langPath:'https://moakong.invalid/lang',
      cacheMethod:'none',errorHandler:e=>console.error('OCR',e)
    });
    await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
  }
  function release(){
    if(worker){worker.terminate();worker=null;}
    if(workerURL){URL.revokeObjectURL(workerURL);workerURL='';}
  }
  function canvasOf(image){
    const scale=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight));
    const c=document.createElement('canvas');c.width=Math.round(image.naturalWidth*scale);c.height=Math.round(image.naturalHeight*scale);
    c.getContext('2d',{willReadFrequently:true}).drawImage(image,0,0,c.width,c.height);return c;
  }
  function detectCards(c){
    const w=c.width,h=c.height,raw=c.getContext('2d').getImageData(0,0,w,h).data;
    const dark=new Uint8Array(w*h),q=new Int32Array(w*h),boxes=[];
    for(let i=0;i<dark.length;i++)dark[i]=raw[i*4]+raw[i*4+1]+raw[i*4+2]<330?1:0;
    for(let i=0;i<dark.length;i++){
      if(dark[i]!==1)continue;
      let head=0,tail=0,minX=w,minY=h,maxX=0,maxY=0;q[tail++]=i;dark[i]=2;
      while(head<tail){
        const p=q[head++],x=p%w,y=(p/w)|0;
        if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
        const push=n=>{if(dark[n]===1){dark[n]=2;q[tail++]=n;}};
        if(x>0)push(p-1);if(x<w-1)push(p+1);if(y>0)push(p-w);if(y<h-1)push(p+w);
      }
      const bw=maxX-minX+1,bh=maxY-minY+1;
      if(bw<w*.045||bh<h*.12||bw*bh<w*h*.006||bw/bh>3||bw/bh<.13)continue;
      const isDark=(x,y)=>{const n=(y*w+x)*4;return raw[n]+raw[n+1]+raw[n+2]<330;};
      const band=Math.max(3,Math.round(Math.min(bw,bh)*.035));
      let top=0,bottom=0,left=0,right=0;
      for(let x=minX+band;x<=maxX-band;x++){
        let a=false,b=false;for(let k=0;k<band;k++){a ||= isDark(x,minY+k);b ||= isDark(x,maxY-k);}top+=a;bottom+=b;
      }
      for(let y=minY+band;y<=maxY-band;y++){
        let a=false,b=false;for(let k=0;k<band;k++){a ||= isDark(minX+k,y);b ||= isDark(maxX-k,y);}left+=a;right+=b;
      }
      if(top/(bw-2*band)>.58&&bottom/(bw-2*band)>.58&&left/(bh-2*band)>.58&&right/(bh-2*band)>.58)
        boxes.push({x:minX,y:minY,w:bw,h:bh});
    }
    if(boxes.length<2)return [{x:0,y:0,w,h,whole:true}];
    const median=boxes.map(b=>b.h).sort((a,b)=>a-b)[Math.floor(boxes.length/2)];
    return boxes.sort((a,b)=>Math.abs(a.y-b.y)<median*.35?a.x-b.x:a.y-b.y);
  }
  function crop(c,b,from,to,pad=.04){
    const out=document.createElement('canvas');
    const x=Math.round(b.x+b.w*pad),y=Math.round(b.y+b.h*from);
    const width=Math.max(1,Math.round(b.w*(1-2*pad))),height=Math.max(1,Math.round(b.h*(to-from)));
    const scale=Math.min(2,1000/Math.max(width,height));
    out.width=Math.max(1,Math.round(width*scale));out.height=Math.max(1,Math.round(height*scale));
    const g=out.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,out.width,out.height);
    g.drawImage(c,x,y,width,height,0,0,out.width,out.height);return out;
  }
  const clean=s=>String(s||'').replace(/\s+/g,' ').trim();
  async function recognize(c,b){
    const wordResult=await worker.recognize(crop(c,b,.035,.205,.065));
    const meaningResult=await worker.recognize(crop(c,b,.205,.335,.06));
    const exampleResult=await worker.recognize(crop(c,b,.715,.97,.06));
    const word=clean(wordResult.data.text).replace(/[^A-Za-z '\u2019-]/g,'').trim();
    const meaning=clean(meaningResult.data.text).replace(/^.*?(?=[가-힣])/,'').replace(/[^가-힣0-9 ,~()·-]/g,'').trim();
    const example=clean(exampleResult.data.text).replace(/[^A-Za-z0-9 .,!?;:'"()-]/g,'').trim();
    const illustration=crop(c,b,.34,.705,.07);
    const imageData=illustration.toDataURL('image/webp',.9);
    const confidence=Math.min(wordResult.data.confidence,meaningResult.data.confidence,exampleResult.data.confidence);
    const multiline=wordResult.data.text.trim().split(/\r?\n/).filter(s=>s.trim()).length>1;
    return {word,meaning,example,translation:'',imageData,confidence,multiline};
  }
  function valid(row){return /^[A-Za-z][A-Za-z '\u2019-]*$/.test(row.word)&&/[가-힣]/.test(row.meaning)&&/[A-Za-z]/.test(row.example);}
  function render(){
    list.replaceChildren();
    rows.forEach((row,i)=>{
      const li=document.createElement('li');li.className='image-import-row';
      const img=document.createElement('img');img.src=row.imageData;img.alt='인식된 카드 그림';
      const fields=document.createElement('div');fields.className='image-import-fields';
      for(const [key,label] of [['word','영어 단어'],['meaning','한국어 뜻'],['example','영어 예문'],['translation','예문 해석']]){
        const l=document.createElement('label');l.textContent=label;
        const input=document.createElement('input');input.value=row[key];input.disabled=!!row.registered;
        input.addEventListener('input',()=>row[key]=input.value.trim());l.append(input);fields.append(l);
      }
      const note=document.createElement('p');note.textContent=row.message||('확인 필요 · 인식 신뢰도 '+Math.round(row.confidence)+'%');
      fields.append(note);li.append(img,fields);list.append(li);
    });
    apply.hidden=!rows.some(r=>!r.registered);apply.disabled=busy;
  }
  function register(candidates){
    const result=window.MoakongRegisterImageWords(candidates);
    candidates.forEach((row,i)=>{
      const r=result[i];
      if(r?.ok){row.registered=true;row.message='사전에 등록됨'+(!row.translation?' · 해석은 수정에서 추가할 수 있습니다.':'');}
      else row.message=r?.message||'등록하지 못했습니다.';
    });
  }
  choose.addEventListener('click',()=>fileInput.click());
  fileInput.addEventListener('change',async()=>{
    const files=[...fileInput.files];if(!files.length||busy)return;
    busy=true;choose.disabled=true;apply.disabled=true;rows=[];render();
    try{
      status.textContent='영어·한국어 인식기를 준비합니다…';await prepare();
      for(const file of files){
        if(!file.type.startsWith('image/'))continue;
        const url=URL.createObjectURL(file);
        try{
          const img=new Image();img.src=url;await img.decode();
          const c=canvasOf(img),boxes=detectCards(c);
          for(let i=0;i<boxes.length;i++){
            status.textContent=file.name+' · 카드 '+(i+1)+' / '+boxes.length+' 인식 중';
            rows.push(await recognize(c,boxes[i]));
          }
        }finally{URL.revokeObjectURL(url);}
      }
      if(auto.checked)register(rows.filter(r=>valid(r)&&r.confidence>=85&&!r.multiline));
      render();status.textContent='인식 '+rows.length+'개 · 자동 등록 '+rows.filter(r=>r.registered).length+'개. 나머지는 내용을 확인해 주세요.';
    }catch(e){status.textContent='이미지를 읽지 못했습니다. '+(e.message||'다시 시도해 주세요.');render();release();}
    finally{busy=false;choose.disabled=false;apply.disabled=false;fileInput.value='';}
  });
  apply.addEventListener('click',()=>{
    const pending=rows.filter(r=>!r.registered),validRows=pending.filter(valid);
    if(!validRows.length){status.textContent='영어 단어, 한국어 뜻, 영어 예문을 확인해 주세요.';return;}
    register(validRows);render();status.textContent='등록 결과를 확인해 주세요.';
  });
  window.addEventListener('pagehide',release);
})();
