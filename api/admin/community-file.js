import { get } from '@vercel/blob';
import { redis } from '../_lib/orders.js';
import { ownerAuthorized, entryKey } from '../_lib/community.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  if (req.method !== 'GET') return res.status(405).end();
  if (!ownerAuthorized(req)) return res.status(401).end();
  const {id,kind} = req.query || {};
  if (!/^[a-f0-9]{32}$/.test(id || '') || !['photo','signature'].includes(kind)) return res.status(400).end();
  try {
    const raw = await redis(['GET',entryKey(id)]);
    const path = raw && JSON.parse(raw).files?.[kind];
    if (!path) return res.status(404).end();
    const blob = await get(path,{access:'private'});
    if (!blob || blob.statusCode !== 200) return res.status(404).end();
    res.setHeader('Content-Type',blob.blob.contentType);
    res.setHeader('Content-Disposition','inline');
    return res.status(200).send(Buffer.from(await new Response(blob.stream).arrayBuffer()));
  } catch { return res.status(503).end(); }
}
