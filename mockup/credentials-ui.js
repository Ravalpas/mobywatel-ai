/* Moje uprawnienia i Doradca Bielik – wspólna nawigacja oryginalnego prototypu. */
(()=>{
 'use strict';
 const state={session:null,documents:[],walletDocuments:[],notifications:[],pins:new Set(),read:new Set(),context:null,error:null,voice:false,today:null};
 const allDocuments=()=>[...state.documents,...state.walletDocuments];
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=day=>day?day.split('-').reverse().join('.'):'Brak danych';
 const valid=d=>d.validity==='indefinite'?'Bezterminowo':d.expiresOn?fmt(d.expiresOn):'Brak danych o ważności';
 const days=n=>`${Math.abs(n)} ${Math.abs(n)===1?'dzień':'dni'}`;
 const countWord=(n,one,few,many)=>n===1?one:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?few:many;
 const status=d=>`<span class="c-status" data-status="${safe(d.status.code)}">${safe(d.status.label)}</span>`;
 const banner='';
 const statusOptions=[['','Wszystkie'],['soon','Wkrótce wygasają'],['expired','Wygasłe'],['suspended','Zawieszone'],['revoked','Cofnięte'],['verification','Wymagają weryfikacji'],['unknown','Brak danych'],['indefinite','Bezterminowe'],['valid','Ważne według daty']];
 const launch=document.createElement('button');launch.className='credential-launch';launch.id='credentials-launch';
 launch.innerHTML=`${svg('doc')}<span><b>Moje uprawnienia</b><small>Dokumenty, kwalifikacje i terminy</small></span><b class="count">…</b>`;
 $('#tiles').prepend(launch);
 const pinned=document.createElement('div');pinned.className='c-pinned';pinned.setAttribute('aria-label','Przypięte uprawnienia');$('#tiles').append(pinned);
 const live=document.createElement('div');live.className='c-live';live.setAttribute('role','status');app.append(live);
 const panel=document.createElement('section');panel.id='credentials-panel';panel.className='sheet credential-sheet';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','credentials-heading');panel.inert=true;app.append(panel);
 const contextBar=document.createElement('div');contextBar.id='advisor-context';contextBar.hidden=true;$('#chat').prepend(contextBar);
 const advisorTitle=document.createElement('span');advisorTitle.className='advisor-title';advisorTitle.textContent='Doradca Bielik';$('#top').append(advisorTitle);
 const advisorClose=document.createElement('button');advisorClose.id='advisor-close';advisorClose.type='button';advisorClose.className='advisor-close';advisorClose.textContent='Zamknij';advisorClose.setAttribute('aria-label','Zamknij czat');$('#top').append(advisorClose);
 advisorClose.onclick=()=>{exitChat();$('#homeBtn').focus({preventScroll:true});};
 input.placeholder='Zapytaj wirtualnego doradcę';input.maxLength=1200;
 let returnFocus=null,currentView='home',viewTicket=0,listScroll=0,detailBack=close,health={},turnstileWait=null;
 let filter={query:'',category:'',sort:'name',status:''};
 const knowledge=new Map();
 const announce=text=>{live.textContent='';requestAnimationFrame(()=>live.textContent=text);};
 function updateSummary(){
   const unread=state.notifications.filter(n=>!state.read.has(n.id)).length;
   launch.querySelector('.count').textContent=state.documents.length;
   launch.querySelector('small').textContent=state.notifications.length?`${state.documents.length} ${countWord(state.documents.length,'uprawnienie','uprawnienia','uprawnień')} · ${state.notifications.length} ${countWord(state.notifications.length,'przypomnienie','przypomnienia','przypomnień')}`:'Dokumenty, kwalifikacje i terminy';
   $('#bellBtn').setAttribute('aria-label',`Powiadomienia o uprawnieniach: ${unread} nieprzeczytanych`);
   $('#bellBtn').dataset.count=unread||'';
 }
 function renderPins(){
   pinned.innerHTML=[...state.pins].map(id=>state.documents.find(d=>d.id===id)).filter(Boolean).map(d=>`<button data-id="${safe(d.id)}">${safe(d.name)}<small>${safe(d.status.label)}</small></button>`).join('');
   pinned.querySelectorAll('button').forEach(b=>b.onclick=()=>details(b.dataset.id));layout();
 }
 function shell(title,body,back=close){
   if(!panel.classList.contains('on'))returnFocus=document.activeElement;
   closeMenu();closeHist();closeTodo();
   const top=getComputedStyle($('.status')).display!=='none'?50:Math.max(6,parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat'))||0);
   panel.innerHTML=`<div style="height:${top}px;flex:none"></div><div class="nav"><button class="back" id="credentials-back">${svg('back')}Wróć</button><h2 id="credentials-heading">${safe(title)}</h2><button id="credentials-close" aria-label="Zamknij">×</button></div><div class="body">${body}</div>`;
   panel.inert=false;panel.classList.add('on');panel.querySelector('#credentials-back').onclick=back;panel.querySelector('#credentials-close').onclick=close;
   for(const child of app.children)if(child!==panel&&!['status','island','homebar','c-live'].some(c=>child.classList.contains(c)))child.inert=true;
   panel.querySelector('#credentials-back').focus({preventScroll:true});
 }
 function close(){
   viewTicket++;panel.classList.remove('on');panel.inert=true;
   for(const child of app.children)if(child!==panel)child.inert=false;
   currentView='home';state.context=null;
   if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
 }
 panel.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
   if(e.key==='Tab'){
     const a=[...panel.querySelectorAll('button,input,select,a,summary,[tabindex="0"]')].filter(x=>!x.disabled&&x.offsetParent!==null),first=a[0],last=a.at(-1);
     if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
   }
 });
 async function api(path,body){
   let r;try{r=await fetch(path,{method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(state.session?{'X-Demo-Session':state.session.token}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(50000)});}
   catch(e){throw new Error(e.name==='TimeoutError'?'Oczekiwanie trwało zbyt długo. Spróbuj ponownie.':'Nie udało się połączyć. Sprawdź połączenie z internetem i spróbuj ponownie.');}
   let data;try{data=await r.json();}catch{throw new Error('Nie udało się odczytać odpowiedzi. Spróbuj ponownie.');}
   if(!r.ok&&!data.answer)throw Object.assign(new Error(data.error||'Usługa jest chwilowo niedostępna.'),{status:r.status,code:data.code});
   return data;
 }
 const ready=(async()=>{
   if(window.PROFILE_SELECTION_REQUIRED)return;
   try{
     state.session=await api('/api/session',{owner:OS.id});const data=await api('/api/credentials');
     if(data.owner!==OS.id)throw new Error('Nieprawidłowy kontekst profilu. Odśwież sesję.');
     Object.assign(state,{today:data.today,documents:data.documents,walletDocuments:data.walletDocuments||[],notifications:data.notifications});WalletDates.apply(OS,state.walletDocuments,state.today);updateSummary();
   }catch(e){state.error=e.message;launch.querySelector('.count').textContent='!';}
 })();
 async function fresh(){
   await ready;if(state.error||!state.session)return;
   const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Warsaw',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   if(day!==state.today){try{const data=await api('/api/credentials');Object.assign(state,{today:data.today,documents:data.documents,walletDocuments:data.walletDocuments||[],notifications:data.notifications});WalletDates.apply(OS,state.walletDocuments,state.today);updateSummary();}catch(e){state.error=e.message;}}
 }
 const loading='<div class="c-empty" role="status">Wczytuję dokumenty…</div>';
 const viewError=()=>`<div class="c-empty" role="status">${safe(state.error)}<div class="c-actions"><button class="c-button" id="c-reload">Odśwież sesję</button></div></div>`;
 const wireReload=()=>panel.querySelector('#c-reload')?.addEventListener('click',()=>location.reload());
 async function list(){
   const ticket=++viewTicket;currentView='list';state.context=null;shell('Moje uprawnienia',loading);await fresh();
   if(ticket!==viewTicket)return;
   shell('Moje uprawnienia',state.error?viewError():`<div class="c-person"><img src="assets/foto-${safe(OS.id)}.jpg" alt=""><span><b>${safe(OS.imie+' '+OS.nazwisko)}</b><small>${state.documents.length} ${countWord(state.documents.length,'uprawnienie','uprawnienia','uprawnień')} w Twoim portfelu</small></span></div>
     <div class="c-tools"><label>Wyszukaj dokument<input type="search" id="c-search" placeholder="Nazwa lub zakres uprawnienia" value="${safe(filter.query)}"></label>
     <label>Kategoria<select id="c-category"><option value="">Wszystkie</option>${[...new Set(state.documents.map(d=>d.category))].map(c=>`<option${filter.category===c?' selected':''}>${safe(c)}</option>`).join('')}</select></label>
     <label>Ważność i status<select id="c-status">${statusOptions.map(([value,label])=>`<option value="${value}"${filter.status===value?' selected':''}>${label}</option>`).join('')}</select></label>
     <label class="c-sort-filter">Sortowanie<select id="c-sort"><option value="name">Nazwa A–Z</option><option value="expiry"${filter.sort==='expiry'?' selected':''}>Data ważności</option></select></label></div>
     <div class="c-result-head"><p class="c-note" id="c-results-count" role="status"></p><button id="c-clear" class="c-text-button">Wyczyść filtry</button></div><div id="c-results"></div>`);
   if(state.error){wireReload();return;}
   panel.querySelector('#c-search').oninput=e=>{filter.query=e.target.value;results();};
   panel.querySelector('#c-category').onchange=e=>{filter.category=e.target.value;results();};
   panel.querySelector('#c-sort').onchange=e=>{filter.sort=e.target.value;results();};
   panel.querySelector('#c-status').onchange=e=>{filter.status=e.target.value;results();};
   panel.querySelector('#c-clear').onclick=()=>{filter={query:'',category:'',sort:'name',status:''};panel.querySelector('#c-search').value='';panel.querySelector('#c-category').value='';panel.querySelector('#c-sort').value='name';panel.querySelector('#c-status').value='';results();panel.querySelector('#c-search').focus({preventScroll:true});};
   results();panel.querySelector('.body').scrollTop=listScroll;
 }
 function results(){
   const n=s=>String(s).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/ł/g,'l');
   const filtered=state.documents.filter(d=>(!filter.category||d.category===filter.category)&&(!filter.status||d.status.code===filter.status)&&n([d.name,d.number,...d.scope].join(' ')).includes(n(filter.query))).sort((a,b)=>filter.sort==='expiry'?(a.expiresOn||'9999').localeCompare(b.expiresOn||'9999'):a.name.localeCompare(b.name,'pl'));
   panel.querySelector('#c-results-count').textContent=`Wyniki: ${filtered.length}`;
   panel.querySelector('#c-clear').hidden=!(filter.query||filter.category||filter.status||filter.sort!=='name');
   panel.querySelector('#c-results').innerHTML=filtered.length?filtered.map(d=>`<button class="c-card" data-id="${safe(d.id)}"><span class="c-symbol">${safe(d.mark)}</span><span class="c-copy"><b>${safe(d.name)}</b><small>${safe(d.category)} · ${safe(valid(d))}</small>${status(d)}<small class="c-demo">Dokument demonstracyjny</small></span></button>`).join(''):`<div class="c-empty">${state.documents.length?'Brak wyników. Zmień wyszukiwanie lub wyczyść filtry.':'Nie masz jeszcze uprawnień w tym profilu.'}</div>`;
   panel.querySelectorAll('.c-card').forEach(b=>b.onclick=()=>details(b.dataset.id));
 }
 function sourceHTML(sources){return sources.length?`<details class="c-sources"><summary>Źródła urzędowe (${sources.length})</summary>${sources.map(s=>`<div class="c-source"><a href="${safe(s.url)}" target="_blank" rel="noopener noreferrer">${safe(s.title)} <span class="c-external">(nowa karta)</span></a><small>${safe(s.institution)}</small><p>${safe(s.legalBasis)}</p><blockquote>${safe(s.excerpt)}</blockquote><small>Weryfikacja: ${fmt(s.verifiedOn)}. Przed załatwieniem sprawy sprawdź aktualność źródła.</small></div>`).join('')}</details>`:'';}
 function nextStep(d){
   const code=d.status.code;
   if(['suspended','revoked'].includes(code))return 'W tym pokazie status dokumentu to „'+d.status.label.toLowerCase()+'”. Przyszła data ważności nie oznacza aktywnych uprawnień. Wyjaśnij status w instytucji wydającej.';
   if(['verification','unknown'].includes(code))return 'Nie mamy pełnego potwierdzenia aktualnego statusu. Sprawdź zakres i wymagane warunki w instytucji wydającej.';
   if(code==='expired')return 'Data ważności w tym scenariuszu już upłynęła. Sprawdź procedurę uzyskania aktualnego dokumentu w instytucji wydającej.';
   if(code==='soon')return 'Sprawdź zasady odnowienia już teraz. Termin złożenia wniosku może przypadać wcześniej niż koniec ważności dokumentu.';
   if(code==='indefinite')return 'Dokument nie ma daty końca ważności. Sprawdź także zakres i warunki korzystania z uprawnienia.';
   return 'Przejrzyj zakres dokumentu i informacje instytucji wydającej.';
 }
 async function details(id){
   const wallet=state.walletDocuments.find(d=>d.id===id);
   if(wallet){if(panel.classList.contains('on'))close();openDoc(wallet.walletId);return;}
   if(currentView==='list'&&panel.classList.contains('on'))listScroll=panel.querySelector('.body').scrollTop;
   if(!panel.classList.contains('on'))detailBack=close;
   else if(currentView!=='detail')detailBack=currentView==='notifications'?notifications:list;
   const ticket=++viewTicket;currentView='detail';state.context=id;
   shell('Szczegóły uprawnienia',loading,detailBack);await fresh();if(ticket!==viewTicket)return;
   if(state.error){shell('Szczegóły uprawnienia',viewError(),detailBack);wireReload();return;}
   const d=state.documents.find(d=>d.id===id);if(!d)return close();
   const fields=[['Numer dokumentu',d.number],['Data wydania',fmt(d.issuedOn)],['Ważność',valid(d)],['Instytucja wydająca',d.issuer],['Status według daty',d.status.dateLabel],['Status rejestrowy (symulacja)',({active:'aktywny',unknown:'brak danych',verification:'wymaga weryfikacji',suspended:'zawieszony',revoked:'cofnięty'})[d.registryStatus]],['Zakres',d.scope.join('; ')],...Object.entries(d.fields),['Ograniczenia',d.limitations],['Aktualizacja danych',fmt(d.updatedOn)]];
   const expiry=d.status.days===null?'':d.status.days<0?`Ważność upłynęła ${days(d.status.days)} temu.`:d.status.days===0?'Ważność upływa dzisiaj.':d.status.days===1?'Ważność upływa jutro.':`Do końca ważności: ${days(d.status.days)}.`;
   shell('Szczegóły uprawnienia',`<article class="c-hero">${d.photo?`<img class="c-photo" src="assets/foto-${safe(OS.id)}.jpg" alt="Zdjęcie ${safe(OS.imie)}">`:''}<span class="c-symbol">${safe(d.mark)}</span><h3>${safe(d.name)}</h3><p class="c-owner">${safe(OS.imie+' '+OS.nazwisko)}</p>${status(d)}${expiry?`<p class="c-note">${expiry}</p>`:''}</article>
     <div class="c-guidance"><h3>Ważność i korzystanie z uprawnienia</h3><p>${safe(nextStep(d))}</p><button class="c-button" id="c-pin" aria-pressed="${state.pins.has(id)}">${state.pins.has(id)?'Odepnij z pulpitu':'Przypnij do pulpitu'}</button></div>
     <h3 class="c-section-title">Procedura i kontakt</h3><div id="c-knowledge" role="status">Wczytuję informacje urzędowe…</div>
     <h3 class="c-section-title">Dane dokumentu</h3><dl class="c-fields">${fields.map(([k,v])=>`<div><dt>${safe(k)}</dt><dd>${safe(v)}</dd></div>`).join('')}</dl>`,detailBack);
   panel.querySelector('#c-pin').onclick=e=>{const added=!state.pins.has(id);added?state.pins.add(id):state.pins.delete(id);e.currentTarget.setAttribute('aria-pressed',String(added));e.currentTarget.textContent=added?'Odepnij z pulpitu':'Przypnij do pulpitu';renderPins();announce(added?'Przypięto dokument do pulpitu.':'Odpięto dokument z pulpitu.');};
   async function loadKnowledge(){
     try{
       const data=knowledge.get(id)||await api('/api/knowledge?id='+encodeURIComponent(id));knowledge.set(id,data);
       if(ticket!==viewTicket)return;
       panel.querySelector('#c-knowledge').innerHTML=data.sources.map(s=>`<div class="c-procedure"><b>${safe(s.title)}</b><ol>${s.procedure.map(step=>`<li>${safe(step)}</li>`).join('')}</ol>${s.requirements?.length||s.documents?.length?`<details class="c-requirement-list"><summary>Informacje o wymaganiach i dokumentach</summary><ul>${[...(s.requirements||[]),...(s.documents||[])].map(item=>`<li>${safe(item)}</li>`).join('')}</ul></details>`:''}<a class="c-button" href="${safe(s.url)}" target="_blank" rel="noopener noreferrer">Oficjalna instrukcja <span class="c-external">(nowa karta)</span></a></div>`).join('')+sourceHTML(data.sources);
     }catch(e){if(ticket===viewTicket){panel.querySelector('#c-knowledge').innerHTML=`<p>${safe(e.message)}</p><button class="c-button" id="c-knowledge-retry">Spróbuj ponownie</button>`;panel.querySelector('#c-knowledge-retry').onclick=loadKnowledge;}}
   }
   await loadKnowledge();
 }
 async function notifications(){
   const ticket=++viewTicket;currentView='notifications';state.context=null;shell('Powiadomienia',loading);await fresh();if(ticket!==viewTicket)return;
   shell('Powiadomienia',`<p class="c-note">Terminy ważności Twoich uprawnień. Otwórz dokument, aby przejrzeć szczegóły i właściwą procedurę.</p>`+(state.error?viewError():state.notifications.length?state.notifications.map(n=>`<article class="c-notification${state.read.has(n.id)?' c-read':''}"><h3>${safe(n.name)}</h3><p class="c-due">${fmt(n.expiresOn)} · ${n.days<0?`${days(n.days)} po terminie`:n.days===0?'wygasa dzisiaj':n.days===1?'wygasa jutro':`pozostało ${days(n.days)}`}</p><p>${safe(n.message)}</p><div class="c-actions"><button class="c-button" data-detail="${safe(n.credentialId)}">Szczegóły dokumentu</button><button class="c-text-button" data-read="${safe(n.id)}"${state.read.has(n.id)?' disabled':''}>${state.read.has(n.id)?'Przeczytane':'Oznacz jako przeczytane'}</button></div></article>`).join(''):'<div class="c-empty">Nie masz przypomnień o terminach uprawnień.</div>')+'<div class="c-actions"><button class="c-button" id="c-old-todo">Pozostałe sprawy do załatwienia</button></div>');
   panel.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>details(b.dataset.detail));
   panel.querySelectorAll('[data-read]').forEach(b=>b.onclick=()=>{state.read.add(b.dataset.read);b.textContent='Przeczytane';b.disabled=true;b.closest('article').classList.add('c-read');updateSummary();announce('Oznaczono powiadomienie jako przeczytane.');});
   panel.querySelector('#c-old-todo').onclick=()=>{close();openTodo();};wireReload();
 }
 function syncAdvisor(){
   const chatting=app.classList.contains('chatting');$('#chat').inert=!chatting;
   const service=!!VIS?.serviceFlow;advisorTitle.textContent=service?'Szczegóły sprawy':'Doradca Bielik';
   input.placeholder=chatting?(service?'Wpisz uzupełnienie':'Napisz pytanie'):'Zapytaj wirtualnego doradcę';
   input.setAttribute('aria-label',service&&chatting?'Uzupełnienie sprawy':'Pytanie do wirtualnego doradcy');
   const c=VIS,d=allDocuments().find(d=>d.id===c?.credentialId);contextBar.hidden=!d;
   if(d){contextBar.innerHTML=`<span><small>Rozmawiasz o dokumencie</small><button class="c-context-doc">${safe(d.name)}</button></span><button class="c-context-clear" aria-label="Zakończ rozmowę o tym dokumencie">×</button>`;contextBar.querySelector('.c-context-doc').onclick=()=>details(d.id);contextBar.querySelector('.c-context-clear').onclick=()=>{c.credentialId=null;syncAdvisor();announce('Możesz teraz zapytać o dowolne uprawnienie.');};}
   $('#composer').setAttribute('aria-busy',String(!!c?.bielikBusy));$('#composer .send').disabled=!!c?.bielikBusy;
   $('#homeBtn').setAttribute('aria-label',app.classList.contains('chatting')?'Wróć do dokumentów':'Ekran główny');
 }
 window.syncAdvisorContext=syncAdvisor;
 const baseEnter=enterChat;input.removeEventListener('focus',baseEnter);
 enterChat=function(){if(!app.classList.contains('chatting')&&VIS?.serviceFlow)newConv();baseEnter();syncAdvisor();};
 input.addEventListener('focus',()=>enterChat());
 const baseExit=exitChat;exitChat=function(){if(VOICE)exitVoice();stopRec(true);stopSpeaking();baseExit();syncAdvisor();};
 const baseSwitch=switchTo;switchTo=function(c){baseSwitch(c);syncAdvisor();};
 const baseNew=newConv;newConv=function(){const c=baseNew();syncAdvisor();return c;};
 startTopic=function(text,action){if(VIS.title)newConv();VIS.serviceFlow=!!action;baseEnter();syncAdvisor();act(()=>{addUser(text);action?action():route(text);});};
 const baseSend=send;send=function(t){if(VIS.bielikBusy){input.value=t;announce('Doradca przygotowuje odpowiedź. Twoje kolejne pytanie pozostało w polu wiadomości.');return;}baseSend(t);};
 function appendAnswer(data,box){
   const wrapper=document.createElement('div');wrapper.className='msg bot c-answer';wrapper.dataset.t='0';
   const title=data.origin==='bielik'?'Odpowiedź na podstawie źródeł':data.origin==='knowledge'?'Lokalna baza wiedzy · informacja urzędowa':'Informacja aplikacji';
   wrapper.innerHTML=`<span class="c-origin">${title}</span><p>${safe(data.answer)}</p>${data.steps?.length?`<ol>${data.steps.map(s=>`<li>${safe(s)}</li>`).join('')}</ol>`:''}${data.table?.rows?.length?`<div class="c-table-wrap" tabindex="0" role="region" aria-label="Zestawienie dokumentów"><table><thead><tr>${data.table.headers.map(h=>`<th scope="col">${safe(h)}</th>`).join('')}</tr></thead><tbody>${data.table.rows.map(row=>`<tr>${row.map((v,i)=>{const d=i===0&&allDocuments().find(d=>d.name===v);return `<td>${d?`<button class="c-table-doc" data-doc="${safe(d.id)}">${safe(v)}</button>`:safe(v)}</td>`;}).join('')}</tr>`).join('')}</tbody></table></div>`:''}${data.warning?`<p class="c-note">${safe(data.warning)}</p>`:''}${sourceHTML(data.sources||[])}${(data.documents||[]).map(d=>`<button class="c-button" data-select-doc="${safe(d.id)}">${safe(d.name)}</button>`).join('')}${(data.followUps||[]).map(q=>`<button class="c-button" data-q="${safe(q)}">${safe(q)}</button>`).join('')}`;
   box.append(wrapper);wrapper.querySelectorAll('[data-doc]').forEach(b=>b.onclick=()=>details(b.dataset.doc));
   wrapper.querySelectorAll('[data-select-doc]').forEach(b=>b.onclick=()=>{
     const conversation=CONVS.find(c=>c.el===box),document=allDocuments().find(d=>d.id===b.dataset.selectDoc);if(!conversation||!document||conversation.bielikBusy)return;
     if(VIS!==conversation)switchTo(conversation);conversation.credentialId=document.id;syncAdvisor();act(()=>{addUser(document.name);route(conversation.lastQuestion||'Jakie informacje dotyczą tego dokumentu?');});
   });
   wrapper.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>send(b.dataset.q));return wrapper;
 }
 function verificationIssue(code){
   const known=['110100','110110','110200','110600','110620','200100','200500','400020','400021','400070','script_load_failed','widget_timeout','widget_expired','widget_render_failed'];
   const safeCode=known.includes(code)||typeof code==='string'&&/^(300|600)\d{3}$/.test(code)?code:'unknown';
   console.warn({event:'assistant_turnstile_widget',code:safeCode});
   // Only the code is sent: no question, token, widget key or personal data.
   void api('/api/assistant/verification',{code:safeCode}).catch(()=>{});
 }
 async function botToken(info,box){
   if(!info.turnstileSiteKey)throw new Error('Weryfikacja jest chwilowo niedostępna. Spróbuj ponownie później.');
   if(!window.turnstile){
     if(!turnstileWait)turnstileWait=new Promise((resolve,reject)=>{
       // ready() is incompatible with async/defer; dynamically created scripts default to async.
       const script=document.createElement('script');script.async=false;script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
       const failed=()=>{clearTimeout(timer);script.onload=null;script.onerror=null;script.remove();turnstileWait=null;verificationIssue('script_load_failed');reject(new Error('Nie udało się wczytać weryfikacji. Sprawdź połączenie i spróbuj ponownie.'));};
       const timer=setTimeout(failed,15000);script.onload=()=>{if(typeof window.turnstile?.render!=='function'){failed();return;}clearTimeout(timer);resolve();};script.onerror=failed;document.head.append(script);
     });await turnstileWait;
   }
   if(typeof window.turnstile?.ready==='function')await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>{verificationIssue('script_load_failed');reject(new Error('Nie udało się wczytać weryfikacji. Spróbuj ponownie.'));},15000);
     try{window.turnstile.ready(()=>{clearTimeout(timer);resolve();});}catch{clearTimeout(timer);verificationIssue('widget_render_failed');reject(new Error('Weryfikacja jest chwilowo niedostępna. Spróbuj ponownie.'));}
   });
   const div=document.createElement('div');div.className='turnstile-box';box.append(div);box.scrollTop=box.scrollHeight;
   return new Promise((resolve,reject)=>{
     let widget=null,done=false;
     const cleanup=()=>{if(widget!==null){try{window.turnstile.remove(widget);}catch{}widget=null;}div.remove();};
     const finish=(err,token)=>{if(done)return;done=true;clearTimeout(timer);cleanup();err?reject(err):resolve(token);};
     const failed=code=>{if(done)return true;verificationIssue(code);finish(new Error(['110100','110110','110200','400020','400021','400070'].includes(code)?'Nie można teraz uruchomić weryfikacji bezpieczeństwa. Spróbuj ponownie później.':'Weryfikacja nie powiodła się. Spróbuj ponownie.'));return true;};
     const timer=setTimeout(()=>failed('widget_timeout'),120000);
     try{
       widget=window.turnstile.render(div,{sitekey:info.turnstileSiteKey,action:'assistant',retry:'never','refresh-expired':'never',size:div.clientWidth<300?'compact':'normal',
         callback:token=>{if(typeof token!=='string'||!token.trim()||token.length>2048){failed('widget_render_failed');return;}finish(null,token);},
         'error-callback':failed,'expired-callback':()=>failed('widget_expired'),'timeout-callback':()=>failed('widget_timeout')});
       // A callback can fire synchronously, before render returns the widget ID.
       if(done)cleanup();
     }catch{failed('widget_render_failed');}
   });
 }
 async function ask(question){
   const c=WR,box=c.el,voice=NEXT_VOICE;NEXT_VOICE=false;c.lastQuestion=question;c.serviceFlow=false;
   if(c.bielikBusy)return;
   c.bielikBusy=true;inflight++;syncAdvisor();
   const typing=document.createElement('div');typing.className='typing';typing.setAttribute('role','status');typing.setAttribute('aria-label','Doradca Bielik przygotowuje odpowiedź');typing.innerHTML='<i></i><i></i><i></i>';box.append(typing);end();
   try{
     await fresh();if(state.error)throw new Error(state.error);
     const payload={question,credentialId:c.credentialId||undefined};
     let data=await api('/api/assistant/prepare',payload);
     if(!data.answer){
       for(let attempt=0;attempt<2;attempt++){
         const turnstileToken=data.verificationRequired?await botToken(data,box):undefined;
         try{data=await api('/api/assistant',{...payload,turnstileToken});break;}
         catch(e){if(attempt||!['turnstile_required','turnstile_invalid'].includes(e.code))throw e;data=await api('/api/assistant/prepare',payload);if(data.answer)break;}
       }
     }
     if(Object.hasOwn(data,'contextId')){c.credentialId=data.contextId;if(VIS===c)syncAdvisor();}
     appendAnswer(data,box);c.last=data.answer;c.t=Date.now();c.unread=c!==VIS;renderHist();
     if(voice&&state.voice)speakText((data.origin==='bielik'?'Doradca Bielik. ':'Informacja aplikacji. ')+data.answer+' '+(data.steps||[]).join(' '));
   }catch(e){
     const error=appendAnswer({answer:e.message,origin:'local'},box),retry=document.createElement('button');retry.className='c-button';retry.textContent='Spróbuj ponownie';
     retry.onclick=()=>{if(VIS!==c)switchTo(c);retry.remove();act(()=>ask(question));};error.append(retry);
     if(e.status===401){retry.textContent='Odśwież sesję';retry.onclick=()=>location.reload();}
   }finally{typing.remove();c.bielikBusy=false;settle();syncAdvisor();if(VIS===c)requestAnimationFrame(()=>box.scrollTo({top:box.scrollHeight,behavior:'smooth'}));}
 }
 route=question=>ask(question);launch.onclick=list;$('#bellBtn').onclick=notifications;
 const baseOpenTodo=openTodo;openTodo=function(){baseOpenTodo();const link=document.createElement('button');link.className='c-button';link.textContent='Powiadomienia o uprawnieniach';link.onclick=()=>{closeTodo();notifications();};$('#todo .tl').prepend(link);};
 emptyState=function(box=VIS.el){
   if(box.children.length)return;
   const empty=document.createElement('div');empty.className='empty c-advisor-welcome';
   empty.innerHTML=`<div class="c-advisor-mark">${svg('doc')}</div><h2>O co chcesz zapytać?</h2><p>Wyjaśniam wymagania, terminy i procedury dotyczące dokumentów. Wnioski, kursy i pozostałe czynności realizujesz samodzielnie. Nie wpisuj danych osobowych.</p><div class="sugg"></div>`;
   for(const q of ['Które moje dokumenty niedługo wygasną?','Jakie uprawnienia obecnie posiadam?','Jak przedłużyć moje uprawnienia?']){const b=document.createElement('button');b.textContent=q;b.onclick=()=>send(q);empty.querySelector('.sugg').append(b);}
   box.append(empty);
 };
 window.addEventListener('pagehide',()=>{window.DEMO_SESSION_TOKEN=null;state.session=null;state.documents=[];state.pins.clear();state.read.clear();});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
 $('#mic').onclick=()=>{enterChat();botText('<p>Głos nie jest skonfigurowany. Możesz napisać pytanie.</p>');};
 $('#homeBtn').onclick=()=>{if(panel.classList.contains('on'))close();$('#detail').classList.remove('on');if(app.classList.contains('chatting'))exitChat();};
 layout();syncAdvisor();ready.then(async()=>{layout();if(state.session){window.DEMO_SESSION_TOKEN=state.session.token;try{health=await api('/api/health');state.voice=health.stt;if(health.stt)$('#mic').onclick=()=>{enterChat();REC?stopRec(false):startRec();};}catch{}}});
})();


