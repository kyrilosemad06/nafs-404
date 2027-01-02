import { put, del } from '@vercel/blob';
import { redis } from './_lib/orders.js';
import { serialKey, submissionId, uploadId, commitEntry, rateLimit } from './_lib/community.js';

const MiB = 1024 * 1024;
async function readForm(req) {
  if (Number(req.headers['content-length'] || 0) > 4.2 * MiB) throw new Error('file_too_large');
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4.2 * MiB) throw new Error('file_too_large');
    chunks.push(chunk);
  }
  const request = new Request('http://localhost/community', {
    method:'POST', headers:{'content-type':req.headers['content-type'] || ''}, body:Buffer.concat(chunks)
  });
  try { return await request.formData(); } catch { throw new Error('invalid_details'); }
}
async function imageData(file, limit) {
  if (!file || typeof file.arrayBuffer !== 'function' || !file.size) throw new Error('missing_file');
  if (file.size > limit) throw new Error('file_too_large');
  const bytes = Buffer.from(await file.arrayBuffer());
  let type, ext;
  if (bytes.length >= 3 && bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff) { type='image/jpeg'; ext='jpg'; }
  else if (bytes.length >= 8 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) { type='image/png'; ext='png'; }
  else if (bytes.length >= 12 && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP') { type='image/webp'; ext='webp'; }
  else throw new Error('unsupported_file');
  if (file.type && file.type !== type) throw new Error('unsupported_file');
  return {bytes,type,ext};
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'POST') return res.status(405).json({error:'method_not_allowed'});
  const uploaded = []; let committing = false;
  try {
    const isVerify = String(req.headers['content-type'] || '').includes('application/json');
    if (!await rateLimit(req,isVerify?'verify':'submit',isVerify?30:8,600))
      return res.status(429).json({error:'rate_limited'});
    if (isVerify) {
      const serial = String(req.body?.serial || '');
      if (req.body?.action !== 'verify' || !/^\d{10}$/.test(serial)) throw new Error('invalid_serial');
      const state = await redis(['GET',serialKey(serial)]);
      if (state !== 'available') return res.status(400).json({valid:false,error:state?'already_submitted':'invalid_serial'});
      return res.status(200).json({valid:true});
    }
    const form = await readForm(req);
    const serial = String(form.get('serial') || '').trim();
    const name = String(form.get('name') || '').trim();
    const contact = String(form.get('contact') || '').trim();
    if (!/^\d{10}$/.test(serial)) throw new Error('invalid_serial');
    if (name.length<2 || name.length>100 || contact.length<5 || contact.length>120) throw new Error('invalid_details');
    const id = submissionId(String(form.get('requestId') || ''),serial);
    const state = await redis(['GET',serialKey(serial)]);
    if (state === id) return res.status(200).json({success:true,id});
    if (state !== 'available') throw new Error(state?'already_submitted':'invalid_serial');
    const photo = await imageData(form.get('photo'),2.5*MiB);
    const signature = await imageData(form.get('signature'),1*MiB);
    const folder = 'community/' + uploadId();
    for (const [kind,image] of [['photo',photo],['signature',signature]]) {
      const blob = await put(folder+'/'+kind+'.'+image.ext,image.bytes,{access:'private',contentType:image.type,addRandomSuffix:true});
      uploaded.push(blob);
    }
    const entry = {id,serial,name,contact,status:'pending',createdAt:new Date().toISOString(),
      files:{photo:uploaded[0].pathname,signature:uploaded[1].pathname}};
    committing = true;
    const result = await commitEntry(serial,entry);
    if (result !== 1) {
      await Promise.allSettled(uploaded.map(blob=>del(blob.url)));
      if (result === 2) return res.status(200).json({success:true,id});
      throw new Error('already_submitted');
    }
    return res.status(201).json({success:true,id});
  } catch (error) {
    // A failed commit response may have committed successfully. Keep its files in that case.
    if (!committing) await Promise.allSettled(uploaded.map(blob=>del(blob.url)));
    const known = ['invalid_serial','already_submitted','invalid_details','missing_file','unsupported_file','file_too_large'];
    if (known.includes(error.message)) return res.status(400).json({error:error.message});
    return res.status(503).json({error:'server_configuration_error'});
  }
}
