/* Wybór istniejącego profilu przed otwarciem jego portfela. */
(()=>{
 const chosen=new URLSearchParams(location.search).get('osoba');
 window.PROFILE_SELECTION_REQUIRED=!Object.hasOwn(OSOBY,chosen||'');
 if(!window.PROFILE_SELECTION_REQUIRED)return;
 const root=document.querySelector('#app');root.classList.add('choosing-profile');
 const page=document.createElement('section');page.id='profile-picker';page.className='profile-picker';page.setAttribute('aria-labelledby','profile-heading');
 const heading=document.createElement('h1');heading.id='profile-heading';heading.textContent='Wybierz osobę';
 const intro=document.createElement('p');intro.textContent='Otwórz profil, aby przeglądać jego dokumenty i uprawnienia.';
 const choices=document.createElement('div');choices.className='profile-choices';
 for(const profile of Object.values(OSOBY)){
   const button=document.createElement('button');button.type='button';button.dataset.profile=profile.id;button.setAttribute('aria-label',`Otwórz jako ${profile.imie} ${profile.nazwisko}`);
   const photo=document.createElement('img');photo.src=`assets/foto-${profile.id}.jpg`;photo.alt='';
   const info=document.createElement('span'),name=document.createElement('b'),description=document.createElement('small'),scope=document.createElement('span');
   name.textContent=`${profile.imie} ${profile.nazwisko}`;description.textContent=profile.opis;scope.textContent=profile.uprawnieniaOpis;scope.className='profile-scope';info.append(name,description,scope);
   button.append(photo,info);button.onclick=()=>zmienOsobe(profile.id);choices.append(button);
 }
 const note=document.createElement('p');note.className='profile-note';note.textContent='Profile i dokumenty zawierają dane przykładowe. Nie są dokumentami urzędowymi.';
 page.append(heading,intro,choices,note);root.append(page);
 for(const child of root.children)if(child!==page)child.inert=true;
})();
