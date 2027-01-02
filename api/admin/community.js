import { redis } from '../_lib/orders.js';
import { ownerAuthorized, issueSerials, entryKey, entryIndex } from '../_lib/community.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (!ownerAuthorized(req)) return res.status(401).json({error:'unauthorized'});
  try {
    if (req.method === 'GET') {
      const offset = Number(req.query?.offset || 0);
      if (!Number.isSafeInteger(offset) || offset<0 || offset>1000000) return res.status(400).json({error:'invalid_details'});
      const ids = await redis(['ZREVRANGE',entryIndex,offset,offset+49]);
      const rows = ids.length ? await redis(['MGET',...ids.map(entryKey)]) : [];
      return res.status(200).json({entries:rows.filter(Boolean).map(row=>JSON.parse(row)),next:ids.length===50?offset+50:null});
    }
    if (req.method === 'POST' && req.body?.action === 'issue') {
      const count = Number(req.body.count);
      if (!Number.isInteger(count) || count<1 || count>100) return res.status(400).json({error:'invalid_details'});
      return res.status(201).json({serials:await issueSerials(count)});
    }
    if (req.method === 'POST' && req.body?.action === 'review') {
      const {id,status} = req.body;
      if (!/^[a-f0-9]{32}$/.test(id || '') || !['accepted','rejected'].includes(status))
        return res.status(400).json({error:'invalid_details'});
      const script = `
        local raw=redis.call('GET',KEYS[1])
        if not raw then return 0 end
        local entry=cjson.decode(raw)
        if entry.status~='pending' then return 0 end
        entry.status=ARGV[1]; entry.reviewedAt=ARGV[2]
        redis.call('SET',KEYS[1],cjson.encode(entry)); return 1
      `;
      const changed = await redis(['EVAL',script,1,entryKey(id),status,new Date().toISOString()]);
      return changed ? res.status(200).json({success:true}) : res.status(409).json({error:'entry_already_reviewed'});
    }
    return res.status(405).json({error:'method_not_allowed'});
  } catch { return res.status(503).json({error:'server_configuration_error'}); }
}
