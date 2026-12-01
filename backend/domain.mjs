import registry from '../data/credential-types.json' with { type: 'json' };
import fixtures from '../data/demo-credentials.json' with { type: 'json' };
import walletFixtures from '../data/demo-wallet.json' with { type: 'json' };

export const CredentialTypeRegistry = registry;
const marks={gun:'BR',hunting:'PZŁ',fishing:'KW',sailing:'ŻJ',motorboat:'SM',swimming:'KP',lifeguard:'RW',forklift:'WJ',platform:'PR',overhead:'SU',crane:'ŻR',fgas:'FG',excavator:'KO',loader:'ŁA',g1:'G1',g2:'G2',g3:'G3',drone:'BSP',diagnostician:'DS',instructor:'IN'};
export const PROFILE_IDS = Object.keys(fixtures);
export const THRESHOLDS = [90, 60, 30, 14, 7, 0];
export const normalize = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/ł/g, 'l');
export const warsawDay = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export const addDays = (day, count) => new Date(Date.parse(day + 'T12:00:00Z') + count * 86400000).toISOString().slice(0, 10);
export function yearsBefore(day, years) {
  const [y,m,d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y-years,m,0)).getUTCDate();
  return `${y-years}-${String(m).padStart(2,'0')}-${String(Math.min(d,last)).padStart(2,'0')}`;
}
export function statusOf(doc, day = warsawDay()) {
  const days = doc.validity === 'fixed' && doc.expiresOn ? Math.round((Date.parse(doc.expiresOn) - Date.parse(day)) / 86400000) : null;
  const dateCode = doc.validity === 'indefinite' ? 'indefinite' : days === null ? 'unknown' : days < 0 ? 'expired' : days <= 90 ? 'soon' : 'valid';
  const code = ['suspended','revoked','verification','unknown'].includes(doc.registryStatus) ? doc.registryStatus : dateCode;
  const labels = {indefinite:'Bezterminowy',unknown:'Brak danych',expired:'Wygasł',soon:'Wkrótce wygasa',valid:'Ważny według daty',suspended:'Zawieszony',revoked:'Cofnięty',verification:'Wymaga weryfikacji'};
  return { code, label: labels[code], dateCode, dateLabel: labels[dateCode], days };
}
export class DemoCredentialProvider {
  list(ownerId, anchor) {
    if (!PROFILE_IDS.includes(ownerId)) throw new Error('Nieznany profil');
    return fixtures[ownerId].map(([type,offset,registryStatus,validity],index) => {
      const t = registry.find(x=>x.id===type);
      const expiresOn = validity === 'fixed' ? addDays(anchor,offset) : null;
      const years = ['forklift','overhead'].includes(type) ? 10 : 5;
      return {...t, type, mark:marks[type], id:`${ownerId}-${type}`,ownerId,number:`DEMO-${type.toUpperCase()}-${index+1}`,
        issuedOn: expiresOn ? yearsBefore(expiresOn,years) : '2025-04-15', expiresOn, validity, registryStatus,
        updatedOn:anchor, sourceType:'demo',isDemo:true};
    });
  }
}
export class CredentialRepository {
  constructor(mode = 'demo', provider = new DemoCredentialProvider()) { this.mode=mode; this.provider=provider; }
  list(owner,anchor) { if(this.mode !== 'demo') throw Object.assign(new Error('Integracje rejestrowe są niedostępne. Tryb produkcyjny nie udostępnia danych demonstracyjnych.'), {status:503}); return this.provider.list(owner,anchor); }
}
export class CredentialService {
  constructor(repository = new CredentialRepository()) { this.repository=repository; }
  list(owner,anchor,day=warsawDay()) { return this.repository.list(owner,anchor).map(x=>({...x,status:statusOf(x,day)})); }
  find(owner,anchor,id,day) { return this.list(owner,anchor,day).find(x=>x.id===id); }
}
export class NotificationService {
  list(docs) {
    return docs.filter(d=>d.status.days !== null && d.status.days <= 90 && !['revoked','suspended'].includes(d.status.code)).map(d=>{
      const threshold = d.status.days < 0 ? 'expired' : [...THRESHOLDS].reverse().find(t=>d.status.days<=t);
      return {id:`${d.id}:${d.expiresOn}:${threshold}`,credentialId:d.id,name:d.name,expiresOn:d.expiresOn,days:d.status.days,threshold,
        message:d.status.days<0?'Ważność dokumentu upłynęła. Sprawdź dalszą procedurę w szczegółach dokumentu.':'Sprawdź zasady odnowienia i termin złożenia wniosku.'};
    }).sort((a,b)=>a.days-b.days);
  }
}
// Generated from the same original-wallet fields used by the interface.
// Keep qualifications separate so their lists/counts still mean qualifications.
export class WalletDocumentService {
  constructor(mode='demo'){this.mode=mode;}
  list(owner,day=warsawDay()){
    if(this.mode!=='demo')throw Object.assign(new Error('Integracja portfela jest niedostępna.'),{status:503});
    if(!PROFILE_IDS.includes(owner))throw Object.assign(new Error('Nieznany profil.'),{status:403});
    return walletFixtures[owner].map(doc=>({...doc,status:statusOf(doc,day)}));
  }
}
export function filterCredentials(docs,{query='',category='',sort='name'}={}) {
  return docs.filter(d=>(!category||d.category===category)&&normalize([d.name,d.number,...d.scope].join(' ')).includes(normalize(query))).sort((a,b)=>sort==='expiry'?(a.expiresOn||'9999').localeCompare(b.expiresOn||'9999'):a.name.localeCompare(b.name,'pl'));
}
