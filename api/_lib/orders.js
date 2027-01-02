import { createHash, randomUUID, webcrypto } from 'node:crypto';

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const publicKey = { kty:'EC', x:'XLAN_PwJEBaoweVhg_I52CwZcbFtWQpL2Q-Nc-DrJHM', y:'Z6I0WIp_SrmygXhNT6GWTnbDP-IesWPVL8WreOQBC6s', crv:'P-256' };
const keyFor = id => `nafs404:order:${id}`;

export async function redis(command) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error('storage_not_configured');
  const response = await fetch(url, { method:'POST', headers:{ Authorization:`Bearer ${token}`, 'Content-Type':'application/json' }, body:JSON.stringify(command) });
  const body = await response.json();
  if (!response.ok || body.error) throw new Error('storage_error');
  return body.result;
}

export function canonicalDevice(text) {
  const clean = String(text || '').toUpperCase().replace(/[IL]/g,'1').replace(/O/g,'0').replace(/[^0-9A-Z]/g,'');
  return /^[0-9A-HJKMNP-TV-Z]{16}$/.test(clean) ? clean : '';
}

export async function makeOrder(body) {
  const type = body?.type;
  const method = body?.method;
  if (!['book','app'].includes(type) || !['instapay','vodafone','orange'].includes(method)) throw new Error('invalid_order');
  const name = String(body.name || '').trim().slice(0,100);
  const phone = String(body.phone || '').trim().slice(0,32);
  if (name.length < 2 || !/^[+()\d\s-]{8,32}$/.test(phone)) throw new Error('invalid_details');
  const device = type === 'app' ? canonicalDevice(body.device) : '';
  if (type === 'app' && !device) throw new Error('invalid_device_code');
  const governorate=String(body.governorate || '').trim().slice(0,80),address=String(body.address || '').trim().slice(0,240);
  if(type==='book'&&(governorate.length<2||address.length<8))throw new Error('invalid_details');
  const requestId=body.requestId || randomUUID();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId))throw new Error('invalid_order');
  const requestHash=createHash('sha256').update(requestId).digest('hex');
  const id=`NF-${requestHash.slice(0,10).toUpperCase()}`;
  const order = { id, requestHash, type, method, amount:type === 'book' ? 250 : 99, name, phone, governorate, address, device, status:'pending', createdAt:new Date().toISOString() };
  const created=await redis(['SET',keyFor(id),JSON.stringify(order),'EX',60*60*24*60,'NX']);
  if(!created){const existing=await getOrder(id);if(existing?.requestHash===requestHash)return existing;throw new Error('order_conflict');}
  return order;
}

export async function getOrder(id) {
  if (!/^NF-[A-F0-9]{10}$/.test(String(id || ''))) return null;
  const raw = await redis(['GET',keyFor(id)]);
  return raw ? JSON.parse(raw) : null;
}

export async function allOrders() {
  let cursor='0', keys=[];
  do { const result=await redis(['SCAN',cursor,'MATCH','nafs404:order:*','COUNT','100']); cursor=result[0]; keys.push(...result[1]); } while (cursor!=='0' && keys.length<1000);
  const rows=await Promise.all(keys.map(async key=>{const raw=await redis(['GET',key]);return raw?JSON.parse(raw):null;}));
  return rows.filter(Boolean).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}

export async function saveOrder(order) { await redis(['SET',keyFor(order.id),JSON.stringify(order),'EX',60*60*24*60]); }

export async function validLicenseCode(device, code) {
  try {
    const clean=String(code||'').toUpperCase().replace(/[IL]/g,'1').replace(/O/g,'0').replace(/[^0-9A-Z]/g,'');
    let bits=0,count=0,out=[];
    for(const ch of clean){const val=alphabet.indexOf(ch);if(val<0)return false;bits=(bits<<5)|val;count+=5;if(count>=8){out.push((bits>>(count-8))&255);count-=8;bits&=(1<<count)-1;}}
    if(out.length!==64)return false;
    const key=await webcrypto.subtle.importKey('jwk',publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    return await webcrypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,new Uint8Array(out),new TextEncoder().encode(`book1:${device}`));
  } catch { return false; }
}
