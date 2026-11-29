export const SOURCES = ['WhatsApp paste','Hotline','Field desk'];
export const UNITS = ['ration packs','water kits','blankets','medicine kits'];
export const SEED = [
 {id:'R01',source:'Hotline',note:'Chak 45 North, Group A needs 50 ration packs after the flood.',type:'request',village:'Chak 45 North',groupRef:'A',item:'ration packs',quantity:50,status:'verified',linked:null,received:'10:15'},
 {id:'R02',source:'Field desk',note:'Chak 45 North mein Group A ko 50 ration packs chahiye. Group reference A hai.',type:'request',village:'Chak 45 North',groupRef:'A',item:'ration packs',quantity:50,status:'pending',linked:null,received:'10:25'},
 {id:'R03',source:'Field desk',note:'A separate group, Group B, needs 30 ration packs in Chak 45 North.',type:'request',village:'Chak 45 North',groupRef:'B',item:'ration packs',quantity:30,status:'verified',linked:null,received:'10:36'},
 {id:'R04',source:'WhatsApp paste',note:'Ration distribution kis waqt shuru hogi?',type:'question',village:'',groupRef:'',item:'',quantity:null,status:'question',linked:null,received:'10:42'}
];
const normalize = s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
const asciiDigits = s=>s.replace(/[٠-٩۰-۹]/g,c=>String(c.codePointAt(0)-(c<'۰'?0x660:0x6F0)));
export function suggest(original){
 const n = asciiDigits(original);
 const item = /ration\s+(packs?|bags?)/i.test(n)?'ration packs':/water\s+kits?/i.test(n)?'water kits':/\bblankets?\b/i.test(n)?'blankets':/medicine\s+kits?/i.test(n)?'medicine kits':'';
 const q = n.match(/\b(\d{1,6})\s*(?:ration\s+(?:packs?|bags?)|water\s+kits?|blankets?|medicine\s+kits?)\b/i);
 const timeQuestion = /\b(?:kis\s+waqt|kab|when|what\s+time|where)\b|کب|کہاں/i.test(n) && !q;
 const request = q && /\b(?:need(?:s|ed)?|chahiye|chaiye|require(?:s|d)?|zaroorat|zaro[o]?rat)\b|ضرورت|چاہیے/i.test(n);
 const village = n.match(/\bchak\s+\d{1,4}(?:\s+(?:north|south|east|west))?\b/i)?.[0] || '';
 const groupRef = n.match(/\bgroup\s+(?:reference\s+)?([a-z]|\d{1,8})\b/i)?.[1]?.toUpperCase() || '';
 return {type:timeQuestion?'question':request?'request':'unknown',village:village.replace(/\b\w/g,c=>c.toUpperCase()),groupRef,item,quantity:q&&Number(q[1])>0?Number(q[1]):null};
}
export function candidates(report,reports){
 if(report.status!=='pending'||report.type!=='request'||!report.village||!report.groupRef||!report.item||!report.quantity)return [];
 const same=(a,b)=>normalize(a)===normalize(b);
 return reports.filter(n=>n.id!==report.id&&n.status==='verified'&&n.type==='request'&&n.quantity===report.quantity&&same(n.village,report.village)&&same(n.groupRef,report.groupRef)&&same(n.item,report.item));
}
export function state(reports){
 const decorated=reports.map(row=>({...row,matches:candidates(row,reports).map(r=>r.id)}));
 const verified=decorated.filter(r=>r.status==='verified');
 const sums=new Map();
 for(const r of verified){const key=normalize(r.item);const label=UNITS.find(u=>u===key)||r.item;const s=sums.get(key)||{item:label,quantity:0,count:0};s.quantity+=r.quantity;s.count++;sums.set(key,s);}
 return {reports:decorated,verified,totals:[...sums.values()].sort((a,b)=>a.item.localeCompare(b.item)),counts:{pending:decorated.filter(r=>r.status==='pending').length,duplicates:decorated.filter(r=>r.status==='duplicate').length,questions:decorated.filter(r=>r.status==='question').length,matches:decorated.filter(r=>r.matches.length).length}};
}
export function fields(input){
 const type=input.type;
 if(!['request','question','unknown'].includes(type))throw Error('Choose a report type.');
 function field(key,max){if(typeof input[key]!=='string')return '';const s=input[key].trim();if(s.length>max)throw Error('A field is too long.');return s;}
 const village=field('village',100),groupRef=field('groupRef',40),item=field('item',60);
 const quantity=input.quantity===''||input.quantity==null?null:Number(input.quantity);
 if(quantity!=null&&(!Number.isSafeInteger(quantity)||quantity<1||quantity>999999))throw Error('Quantity must be a whole number from 1 to 999,999.');
 return {type,village,groupRef,item,quantity:type==='request'?quantity:null};
}
export function canVerify(report){return report.type==='request'&&Boolean(report.village&&report.item&&report.quantity)}
