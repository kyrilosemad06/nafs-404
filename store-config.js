// Add the storefront's verified payment destinations before accepting orders.
window.NAFS_STORE_CONFIG = {
  whatsapp: '', // International digits, e.g. 20 followed by the local number.
  supportEmail: 'nafs404.com@gmail.com',
  payments: [
    { id: 'instapay', name: 'إنستا باي', account: '', link: '', color:'#72CDB1' },
    { id: 'vodafone', name: 'فودافون كاش', account: '', color:'#72CDB1' },
    { id: 'orange', name: 'أورنج كاش', account: '', color:'#BFC6CA' }
  ]
};
