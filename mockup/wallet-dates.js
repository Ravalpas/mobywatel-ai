/* Shared adapter for the original wallet: absolute dates are read from document fields. */
(()=>{
 'use strict';
 const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Warsaw',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const iso=value=>{const m=String(value||'').match(/\b(\d{2})\.(\d{2})\.(\d{4})\b/);return m?`${m[3]}-${m[2]}-${m[1]}`:null;};
 const fmt=value=>value.split('-').reverse().join('.');
 const daysLeft=(expiresOn,today=day())=>expiresOn?Math.round((Date.parse(expiresOn)-Date.parse(today))/86400000):null;
 const relative=days=>days===0?'dzisiaj':days===1?'jutro':days===-1?'1 dzień po terminie':days<0?`${-days} dni po terminie`:`za ${days} dni`;
 function documents(profile){
  const result=[];
  for(const doc of profile.docs){
   const base={ownerId:profile.id,walletId:doc.id,kind:'wallet',sourceType:'demo',isDemo:true,issuedOn:null,updatedOn:null,issuer:'Brak danych o wydawcy w portfelu',scope:[],fields:{},limitations:'Status wynika wyłącznie z danych tego portfela.'};
   if(doc.id==='auto'){
    doc.rows.filter(([key])=>/^OC(?:\b| )|^Badanie techniczne/i.test(key)).forEach(([key,value],i)=>{
     const expiresOn=iso(value);if(!expiresOn)return;
     const inspection=/^Badanie/i.test(key),secondary=/^OC .+/i.test(key),model=secondary?doc.more?.[0]?.model||key.replace(/^OC /i,''):doc.model;
     result.push({...base,id:`${profile.id}-wallet-auto-${i}`,type:inspection?'vehicleInspection':'vehicleInsurance',knowledge:'vehicle',category:'Terminy pojazdu',name:`${inspection?'Badanie techniczne':key} — ${model}`,number:secondary?doc.more?.[0]?.plate||'Brak danych':doc.plate,expiresOn,validity:'fixed'});
    });continue;
   }
   const type=({dowod:'identity',pj:'driving',kdr:'family',leg:'student'})[doc.id];if(!type)continue;
   const fields=doc.f||[],raw=fields.find(([key])=>/ważn/i.test(key))?.[1]||'',expiresOn=iso(raw);
   const number=fields.find(([key])=>/dowód osobisty|nr (blankietu|karty|albumu)/i.test(key))?.[1]||'Brak danych';
   result.push({...base,id:`${profile.id}-wallet-${doc.id}`,type,knowledge:type,category:'Dokumenty w portfelu',name:({identity:'Dowód osobisty',driving:'Prawo jazdy',family:'Karta Dużej Rodziny',student:'Legitymacja studencka'})[type],number,expiresOn,validity:/beztermin/i.test(raw)?'indefinite':expiresOn?'fixed':'unknown'});
  }
  return result;
 }
 function apply(profile,records=documents(profile),today=day()){
  for(const doc of profile.docs){
   const dated=records.filter(r=>r.walletId===doc.id&&r.expiresOn).map(r=>({...r,days:daysLeft(r.expiresOn,today)})).sort((a,b)=>a.days-b.days);
   const next=dated[0];
   if(doc.id==='auto')doc.alert=next&&next.days<=90?`${next.type==='vehicleInspection'?'Badanie techniczne':'OC'}: ${relative(next.days)}`:undefined;
   else if(next)doc.alert=next.days<0?`Ważność upłynęła — ${relative(next.days)}`:next.days<=90?`Koniec ważności ${relative(next.days)}`:undefined;
  }
  for(const tile of profile.tiles){
   let record;
   if(tile.k==='renew')record=records.find(r=>r.type==='identity');
   else if(tile.k==='oc'&&/badani/i.test(tile.h))record=records.find(r=>r.type==='vehicleInspection');
   else if(tile.k==='oc'&&/\bOC\b/i.test(tile.h)){
    const insurance=records.filter(r=>r.type==='vehicleInsurance');record=insurance.find(r=>r.name.split(' — ')[0]!=='OC'&&tile.h.includes(r.name.split(' — ')[0].replace(/^OC /,'')))||insurance[0];
   }
   if(!record?.expiresOn)continue;
   const left=daysLeft(record.expiresOn,today);tile.d=`${fmt(record.expiresOn)}, ${relative(left)}`;
   if(tile.k==='renew'){tile.h=left<0?'Upłynął termin ważności dowodu':'Dowód traci ważność';tile.s='Sprawdź wymagania i sposób złożenia wniosku o nowy dowód.';}
  }
 }
 globalThis.WalletDates=Object.freeze({documents,apply,day,daysLeft,relative});
 // Before the first render, replace stale relative labels from the original fixtures.
 if(typeof OS!=='undefined')apply(OS);
})();
