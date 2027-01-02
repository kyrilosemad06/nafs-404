import { createHmac, randomInt, randomUUID, createHash } from 'node:crypto';
import { redis } from './orders.js';

export function digest(value) {
  if (!process.env.COMMUNITY_SERIAL_SECRET) throw new Error('server_configuration_error');
  return createHmac('sha256', process.env.COMMUNITY_SERIAL_SECRET).update(value).digest('hex');
}
export function serialKey(serial) { return 'nafs404:community:serial:' + digest('serial:' + serial); }
export function entryKey(id) { return 'nafs404:community:entry:' + id; }
export const entryIndex = 'nafs404:community:index';
export function ownerAuthorized(req) {
  return !!process.env.OWNER_TOKEN && req.headers.authorization === 'Bearer ' + process.env.OWNER_TOKEN;
}
export async function rateLimit(req, action, limit, seconds) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const key = 'nafs404:community:rate:' + digest(action + ':' + ip);
  const count = await redis(['EVAL', "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n", 1, key, seconds]);
  return Number(count) <= limit;
}
export async function issueSerials(count) {
  const result = [];
  for (let attempts = 0; result.length < count && attempts < count * 5; attempts++) {
    const serial = String(randomInt(0, 10000000000)).padStart(10, '0');
    if (await redis(['SET', serialKey(serial), 'available', 'NX'])) result.push(serial);
  }
  if (result.length !== count) throw new Error('serial_issue_failed');
  return result;
}
export function submissionId(requestId, serial) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId)) throw new Error('invalid_details');
  return createHash('sha256').update(requestId + ':' + serialKey(serial)).digest('hex').slice(0, 32);
}
export function uploadId() { return randomUUID(); }
export async function commitEntry(serial, entry) {
  const script = `
    local state=redis.call('GET',KEYS[1])
    if state==ARGV[1] then return 2 end
    if state~='available' then return 0 end
    redis.call('SET',KEYS[1],ARGV[1])
    redis.call('SET',KEYS[2],ARGV[2])
    redis.call('ZADD',KEYS[3],ARGV[3],ARGV[1])
    return 1
  `;
  return Number(await redis(['EVAL', script, 3, serialKey(serial), entryKey(entry.id), entryIndex,
    entry.id, JSON.stringify(entry), Date.now()]));
}
