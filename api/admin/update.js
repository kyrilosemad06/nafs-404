import { getOrder, saveOrder, validLicenseCode } from '../_lib/orders.js';
export default async function handler(req,res) {
  if(req.method!=='POST')return res.status(405).json({error:'method_not_allowed'});
  if(req.headers.authorization!==`Bearer ${process.env.OWNER_TOKEN}` || !process.env.OWNER_TOKEN)return res.status(401).json({error:'unauthorized'});
  const {id,action,code}=req.body || {};
  try {
    const order=await getOrder(id);
    if(!order)return res.status(404).json({error:'order_not_found'});
    if(order.status!=='pending')return res.status(409).json({error:'order_already_closed'});
    if(action==='approve') {
      if(order.type==='app' && !(await validLicenseCode(order.device,code)))return res.status(400).json({error:'invalid_license_code'});
      order.status='approved'; if(order.type==='app')order.code=String(code).trim(); order.closedAt=new Date().toISOString();
    } else if(action==='reject') { order.status='rejected'; order.closedAt=new Date().toISOString(); }
    else return res.status(400).json({error:'invalid_action'});
    await saveOrder(order); return res.status(200).json({id:order.id,status:order.status});
  } catch { return res.status(503).json({error:'storage_not_configured'}); }
}
