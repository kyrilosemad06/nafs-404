import { allOrders } from '../_lib/orders.js';
export default async function handler(req,res) {
  if(req.method!=='GET')return res.status(405).json({error:'method_not_allowed'});
  if(req.headers.authorization!==`Bearer ${process.env.OWNER_TOKEN}` || !process.env.OWNER_TOKEN)return res.status(401).json({error:'unauthorized'});
  try { return res.status(200).json({orders:await allOrders()}); }
  catch { return res.status(503).json({error:'storage_not_configured'}); }
}
