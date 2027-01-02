import { makeOrder, getOrder } from './_lib/orders.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  try {
    if (req.method==='POST') {
      const order=await makeOrder(req.body || {});
      return res.status(201).json({id:order.id,status:order.status});
    }
    if (req.method==='GET') {
      const order=await getOrder(req.query?.id);
      if(!order)return res.status(404).json({error:'order_not_found'});
      return res.status(200).json({id:order.id,type:order.type,status:order.status,code:order.code || null});
    }
    res.setHeader('Allow','GET, POST'); return res.status(405).json({error:'method_not_allowed'});
  } catch(error) {
    const code=error.message==='order_conflict'?409:error.message==='invalid_order'||error.message==='invalid_details'||error.message==='invalid_device_code' ? 400 : 503;
    return res.status(code).json({error:error.message || 'server_error'});
  }
}
