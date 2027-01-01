(() => {
  const panel=document.getElementById('settings-management');
  if(!panel)return;
  const keys=['englishPictureDictionary.book1.publishedCustomWords.v1','englishPictureDictionary.book1.customWords.v1'];
  const normalize=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
  const section=document.createElement('section');
  section.className='management-section';
  section.innerHTML='<h3>중복 단어 관리</h3><p>같은 영어 단어를 찾아 추가한 단어 중 삭제할 항목을 선택합니다. 기본 사전은 삭제하지 않습니다.</p><button type="button" class="secondary-button" id="duplicate-scan">중복 단어 찾기</button><div id="duplicate-results"></div><p role="status" id="duplicate-status"></p>';
  panel.querySelector('.management-heading').after(section);
  const results=section.querySelector('#duplicate-results'),status=section.querySelector('#duplicate-status');
  let candidates=[],snapshot=[];
  function read(){
    return keys.map(k=>{const a=JSON.parse(localStorage.getItem(k)||'[]');if(!Array.isArray(a))throw Error('invalid');return a;});
  }
  function scan(){
    results.replaceChildren();candidates=[];
    try{snapshot=read();}catch(_){status.textContent='저장된 단어를 읽지 못했습니다. 백업을 확인해 주세요.';return;}
    const seen=new Map();
    document.querySelectorAll('#dictionary-main .entry:not([data-custom-id]) .play-button').forEach(b=>seen.set(normalize(b.dataset.word),true));
    snapshot.forEach((arr,group)=>arr.forEach((item,index)=>{
      const word=normalize(item.word);if(!word)return;
      if(seen.has(word))candidates.push({group,index,item});
      else seen.set(word,true);
    }));
    status.textContent=candidates.length+'개의 중복 추가 단어를 찾았습니다.';
    if(!candidates.length)return;
    const note=document.createElement('p');note.textContent='뜻과 예문이 다른 단어도 표시됩니다. 삭제할 항목만 직접 체크하세요.';results.append(note);
    candidates.forEach((c,i)=>{
      const label=document.createElement('label');label.style.display='block';label.style.padding='6px 0';
      const check=document.createElement('input');check.type='checkbox';check.value=String(i);
      label.append(check,document.createTextNode(' '+c.item.word+' — '+(c.item.meaning||'뜻 없음')+' ('+(c.group===0?'사전 추가':'저장 초안')+')'));results.append(label);
    });
    const del=document.createElement('button');del.type='button';del.className='management-danger-button';del.textContent='선택한 중복 단어 삭제';results.append(del);
    del.addEventListener('click',()=>{
      const selected=[...results.querySelectorAll('input:checked')].map(el=>candidates[Number(el.value)]);
      if(!selected.length){status.textContent='삭제할 단어를 선택해 주세요.';return;}
      if(!window.confirm('선택한 '+selected.length+'개 단어를 삭제할까요? 기본 사전과 날짜별 학습 기록은 유지됩니다.'))return;
      try{
        const current=read();if(JSON.stringify(current)!==JSON.stringify(snapshot)){scan();status.textContent='저장 내용이 변경되었습니다. 다시 선택해 주세요.';return;}
        const next=current.map((arr,g)=>arr.filter((_,i)=>!selected.some(c=>c.group===g&&c.index===i)));
        try{keys.forEach((k,i)=>localStorage.setItem(k,JSON.stringify(next[i])));}
        catch(e){keys.forEach((k,i)=>localStorage.setItem(k,JSON.stringify(current[i])));throw e;}
        sessionStorage.setItem('moakong-duplicate-result',selected.length+'개 중복 단어를 삭제했습니다.');
        location.reload();
      }catch(_){status.textContent='삭제하지 못했습니다. 저장 공간과 백업을 확인해 주세요.';}
    });
  }
  section.querySelector('#duplicate-scan').addEventListener('click',scan);
  const message=sessionStorage.getItem('moakong-duplicate-result');
  if(message){sessionStorage.removeItem('moakong-duplicate-result');status.textContent=message;}
})();
