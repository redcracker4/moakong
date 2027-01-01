(() => {
  const aliases={"25:241":"24:234","25:242":"24:235","25:244":"24:236","25:245":"24:237","25:246":"24:238","25:247":"24:239"};
  const replace=value=>{
    if(typeof value==='string')return Object.hasOwn(aliases,value)?aliases[value]:value;
    if(Array.isArray(value))return value.map(replace);
    if(value && typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,replace(v)]));
    return value;
  };
  try{
    const keys=Object.keys(localStorage).filter(k=>k.startsWith('englishPictureDictionary.book1.'));
    for(const key of keys){
      const raw=localStorage.getItem(key);
      try{const value=JSON.parse(raw),updated=replace(value);
        if(JSON.stringify(value)!==JSON.stringify(updated))localStorage.setItem(key,JSON.stringify(updated));
      }catch(_){}
    }
  }catch(_){}
})();
