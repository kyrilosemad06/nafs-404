(() => {
  const byId = id => document.getElementById(id);
  const checkout = byId('checkout');
  const form = byId('order-form');
  const paymentOptions = byId('payment-options');
  const paymentDetail = byId('payment-detail');
  const paidCheck = byId('paid-check');
  const createButton = byId('create-order');
  const config = window.NAFS_STORE_CONFIG || { payments: [] };
  if (/^\d{10,15}$/.test(config.whatsapp || '')) {
    document.querySelectorAll('[data-support-whatsapp]').forEach(link => {
      link.href = `https://wa.me/${config.whatsapp}`;
    });
  }
  const methods = config.payments || [];
  let selectedPayment = methods[0]?.id || '';
  let requestId = '';
  let submitting = false;
  let trackedId = '';
  let pollTimer = 0;

  const scrollBehavior = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const method = () => methods.find(item => item.id === selectedPayment);
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[char]));
  const getSavedOrder = () => { try { return localStorage.getItem('nafs_last_order'); } catch { return null; } };
  const saveOrder = id => { try { localStorage.setItem('nafs_last_order', id); } catch { /* Storage may be unavailable. */ } };

  function newRequestId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  }

  function goToStep(step) {
    checkout.querySelectorAll('.order-pane').forEach(pane => pane.classList.toggle('on', Number(pane.dataset.pane) === step));
    checkout.querySelectorAll('.checkout-stepper li').forEach(item => {
      const number = Number(item.dataset.step);
      item.classList.toggle('on', number === step);
      item.classList.toggle('done', number < step);
      if (number === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
    });
    const pane = checkout.querySelector(`.order-pane[data-pane="${step}"]`);
    if (pane) {
      pane.setAttribute('tabindex', '-1');
      requestAnimationFrame(() => pane.focus({ preventScroll: true }));
    }
    if (matchMedia('(max-width:760px)').matches) checkout.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }

  function renderPayment() {
    const glyphs = { instapay:'↗', vodafone:'▣', orange:'↔' };
    const logos = { instapay:'assets/payments/instapay.webp', vodafone:'assets/payments/vodafone.webp', orange:'assets/payments/orange.webp' };
    paymentOptions.innerHTML = methods.map(item => `
      <button class="payment-method ${item.id === selectedPayment ? 'selected' : ''}" type="button" role="radio"
        aria-checked="${item.id === selectedPayment}" tabindex="${item.id === selectedPayment ? '0' : '-1'}" data-payment="${escapeHtml(item.id)}" style="--method-color:${escapeHtml(item.color || '#72CDB1')}">
        ${logos[item.id]
          ? `<span class="payment-logo-wrap ${escapeHtml(item.id)}" aria-hidden="true"><img src="${logos[item.id]}" alt=""></span>`
          : `<span class="payment-glyph" aria-hidden="true">${glyphs[item.id] || '↗'}</span>`}
        <span>${escapeHtml(item.name)}</span>
        ${item.id === 'instapay' ? '<small class="payment-tag">رابط التحويل</small>' : ''}
      </button>`).join('');
    const current = method();
    paidCheck.checked = false;
    paidCheck.disabled = !current?.account;
    createButton.disabled = true;
    if (!current?.account) {
      paymentDetail.textContent = 'بيانات التحويل لهذه الوسيلة لم تُضف بعد. ';
      if (config.supportEmail) {
        const support = document.createElement('a');
        support.href = `mailto:${config.supportEmail}`;
        support.className = 'instapay-link';
        support.textContent = 'تواصل مع دعم المتجر';
        paymentDetail.append(support);
      }
      return;
    }
    paymentDetail.innerHTML = `
      <span class="transfer-caption">${current.id === 'instapay' ? 'معرّف رابط إنستا باي' : 'حوّل إلى · ' + escapeHtml(current.name)}</span>
      <div class="account-row"><b>${escapeHtml(current.account)}</b><button class="copy-account" type="button" data-copy-account="${escapeHtml(current.account)}">نسخ البيانات</button></div>
      ${current.link ? `<a class="instapay-link" href="${escapeHtml(current.link)}" target="_blank" rel="noopener noreferrer">افتح ${escapeHtml(current.name)} للتحويل ↗</a>` : ''}
      <ol class="payment-instructions"><li>${current.link ? 'افتح رابط التحويل وأدخل المبلغ الموضح.' : 'افتح محفظتك واختر تحويل أموال.'}</li><li>${current.link ? 'راجع بيانات المستلم وأكد التحويل في التطبيق.' : 'اكتب الرقم والمبلغ وأكد التحويل.'}</li><li>احتفظ بصورة الإيصال لإرسالها على واتساب بعد إنشاء الطلب.</li></ol>`;
  }

  function validateDetails(showErrors = true) {
    const type = form.elements.type.value;
    const fields = [form.elements.name, form.elements.phone, ...(type === 'book'
      ? [form.elements.governorate, form.elements.address] : [form.elements.device])];
    let valid = true;
    fields.forEach(input => {
      const value = input.value.trim();
      let error = '';
      if (!value) error = 'الحقل مطلوب.';
      else if (input.name === 'name' && value.length < 2) error = 'اكتب الاسم بالكامل.';
      else if (input.name === 'phone' && !/^[+()0-9\s-]{8,32}$/.test(value)) error = 'اكتب رقم موبايل صحيحًا.';
      else if (input.name === 'governorate' && value.length < 2) error = 'اكتب اسم المحافظة.';
      else if (input.name === 'address' && value.length < 8) error = 'اكتب عنوانًا تفصيليًا للتوصيل.';
      else if (input.name === 'device') {
        const clean = value.toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0').replace(/[^0-9A-Z]/g, '');
        if (!/^[0-9A-HJKMNP-TV-Z]{16}$/.test(clean)) error = 'كود الجهاز غير مكتمل أو غير صحيح.';
      }
      input.setCustomValidity(error);
      if (showErrors) {
        const field = input.closest('.field');
        field?.setAttribute('aria-invalid', error ? 'true' : 'false');
        const message = field?.querySelector('.field-error');
        if (message) message.textContent = error;
      }
      if (error) valid = false;
    });
    byId('to-payment').disabled = !valid;
    return valid;
  }

  function stopPolling() {
    clearTimeout(pollTimer);
    trackedId = '';
  }

  function openCheckout(type) {
    stopPolling();
    form.reset();
    requestId = newRequestId();
    selectedPayment = methods[0]?.id || '';
    form.querySelectorAll('.order-pane[data-pane="1"] input').forEach(input => {
      input.setCustomValidity('');
      const field = input.closest('.field');
      field?.removeAttribute('aria-invalid');
      const message = field?.querySelector('.field-error');
      if (message) message.textContent = '';
    });
    form.querySelectorAll('.book-only').forEach(field => field.hidden = type !== 'book');
    form.querySelectorAll('.app-only').forEach(field => field.hidden = type !== 'app');
    form.elements.device.required = type === 'app';
    form.elements.governorate.required = type === 'book';
    form.elements.address.required = type === 'book';
    byId('order-type').value = type;
    byId('checkout-title').textContent = type === 'book' ? 'طلب النسخة الورقية' : 'طلب النسخة الإلكترونية';
    byId('checkout-amount').textContent = type === 'book' ? '250 جنيه مصري' : '99 جنيه مصري';
    byId('order-message').textContent = '';
    byId('order-result').textContent = '';
    byId('lookup-status').textContent = '';
    byId('lookup-id').value = '';
    byId('to-payment').disabled = true;
    renderPayment();
    checkout.hidden = false;
    goToStep(1);
    checkout.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }

  function receiptLink(order) {
    const title = order.type === 'app' ? 'النسخة الإلكترونية' : 'النسخة الورقية';
    const text = `إيصال تحويل\nرقم الطلب: ${order.id}\nالنوع: ${title}\n(يرجى إرفاق صورة إيصال التحويل)`;
    if (/^\d{10,15}$/.test(config.whatsapp || '')) return `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(text)}`;
    return config.supportEmail ? `mailto:${config.supportEmail}?subject=${encodeURIComponent('إيصال طلب ' + order.id)}&body=${encodeURIComponent(text)}` : '';
  }

  function renderOrder(order, receiptUrl = '') {
    const result = byId('order-result');
    receiptUrl ||= receiptLink(order);
    const statusText = order.status === 'approved' ? 'تم تأكيد الدفع من الإدارة'
      : order.status === 'rejected' ? 'الطلب مرفوض أو يحتاج تواصلًا' : 'الطلب مسجل وينتظر مراجعة الدفع';
    result.replaceChildren();
    const icon = document.createElement('div'); icon.className = 'order-status-icon'; icon.setAttribute('aria-hidden','true');
    icon.innerHTML = order.status === 'approved'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m5 12 4 4L19 6"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
    const heading = document.createElement('h3');
    heading.textContent = order.status === 'approved' ? 'تم تأكيد طلبك' : order.status === 'rejected' ? 'حالة الطلب تحتاج متابعة' : 'طلبك وصلنا — في انتظار تأكيد الدفع';
    const ref = document.createElement('span'); ref.className = 'order-id'; ref.textContent = order.id;
    const refRow = document.createElement('div'); refRow.className = 'order-ref-row';
    const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'copy-account'; copy.textContent = 'نسخ رقم الطلب';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(order.id); copy.textContent = 'اتنسخ ✓'; }
      catch { copy.textContent = order.id; }
    });
    refRow.append(ref, copy);
    const status = document.createElement('p');
    const badge = document.createElement('span'); badge.className = 'status-pill'; badge.textContent = statusText; status.append(badge);
    const summary = document.createElement('p'); summary.textContent = order.type === 'app' ? 'نسخة إلكترونية · 99 جنيه مصري' : 'نسخة ورقية · 250 جنيه مصري';
    result.append(icon, heading, status, refRow, summary);
    if (order.status === 'approved' && order.type === 'app' && order.code) {
      const label = document.createElement('p'); label.textContent = 'كود تفعيل التطبيق:';
      const code = document.createElement('code'); code.className = 'activation-code'; code.textContent = order.code;
      result.append(label, code);
    } else {
      const note = document.createElement('p');
      note.textContent = order.status === 'approved' ? 'هنتواصل معاك لتجهيز وشحن الكتاب.'
        : order.status === 'rejected' ? 'لو فيه مشكلة في تأكيد التحويل، ابعت رقم الطلب للدعم.'
        : 'ابعت صورة إيصال التحويل برقم الطلب. هنراجع الدفع، وكود التفعيل هيظهر هنا بعد الموافقة لو طلبك إلكتروني.';
      result.append(note);
    }
    if (receiptUrl) {
      const receipt = document.createElement('a'); receipt.className = 'cta receipt-link'; receipt.href = receiptUrl;
      receipt.target = '_blank'; receipt.rel = 'noopener';
      receipt.textContent = config.whatsapp ? 'ابعت إيصال التحويل على واتساب' : 'إرسال الإيصال بالبريد'; result.append(receipt);
    }
    if (config.supportEmail) {
      const paragraph = document.createElement('p'), link = document.createElement('a');
      link.href = `mailto:${config.supportEmail}`; link.textContent = 'التواصل مع الدعم'; paragraph.append(link); result.append(paragraph);
    }
  }

  async function fetchOrder(id) {
    const response = await fetch(`/api/orders?id=${encodeURIComponent(id)}`, { cache: 'no-store' });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(response.status === 404 ? 'لم نعثر على الطلب. راجع الرقم وحاول مرة أخرى.' : 'تعذّر جلب حالة الطلب.');
    return body;
  }

  function rememberOrder(id) {
    saveOrder(id);
    byId('resume-order').textContent = `متابعة الطلب ${id}`;
  }

  async function lookupOrder(id, quiet = false, receiptUrl = '') {
    const message = byId('lookup-status');
    if (!/^NF-[A-F0-9]{10}$/.test(id)) {
      if (!quiet) message.textContent = 'اكتب رقم الطلب كاملًا بالصيغة NF-XXXXXXXXXX.';
      return null;
    }
    if (!quiet) message.textContent = 'جارٍ جلب حالة الطلب...';
    try {
      const order = await fetchOrder(id);
      rememberOrder(order.id);
      renderOrder(order, receiptUrl);
      byId('lookup-id').value = order.id;
      message.textContent = 'تم تحديث الحالة من النظام.';
      return order;
    } catch (error) {
      if (!quiet) message.textContent = error.message;
      return null;
    }
  }

  function startPolling(id, receiptUrl = '') {
    stopPolling(); trackedId = id;
    const poll = async () => {
      if (trackedId !== id) return;
      const order = await lookupOrder(id, true, receiptUrl);
      if (trackedId === id && (!order || order.status === 'pending')) pollTimer = setTimeout(poll, order ? 5000 : 10000);
    };
    pollTimer = setTimeout(poll, 5000);
  }

  async function createOrder() {
    if (submitting || !paidCheck.checked || !method()?.account) return;
    const message = byId('order-message');
    const data = Object.fromEntries(new FormData(form));
    data.method = selectedPayment; data.amount = data.type === 'book' ? 250 : 99; data.requestId = requestId;
    submitting = true; createButton.disabled = true; createButton.textContent = 'جارٍ التسجيل…';
    message.textContent = 'جارٍ تسجيل الطلب...';
    try {
      const response = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(data) });
      const body = await response.json();
      if (!response.ok) throw new Error('تعذّر تسجيل الطلب. راجع البيانات وحاول مرة أخرى.');
      const receiptUrl = receiptLink({ id:body.id, type:data.type });
      rememberOrder(body.id);
      goToStep(3); message.textContent = '';
      renderOrder({ id:body.id, type:data.type, status:body.status || 'pending' }, receiptUrl);
      byId('lookup-id').value = body.id;
      startPolling(body.id, receiptUrl);
    } catch (error) {
      message.textContent = error.message || 'تعذّر الاتصال بالخادم. حاول مرة أخرى.';
      createButton.disabled = !paidCheck.checked;
    } finally {
      submitting = false; createButton.textContent = 'إنشاء طلبي';
    }
  }

  function selectPayment(id) {
    selectedPayment = id; renderPayment();
    paymentOptions.querySelector('[aria-checked="true"]')?.focus();
  }
  paymentOptions.addEventListener('click', event => {
    const button = event.target.closest('[data-payment]');
    if (button) selectPayment(button.dataset.payment);
  });
  paymentOptions.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key) || !methods.length) return;
    event.preventDefault();
    const index = methods.findIndex(item => item.id === selectedPayment);
    const direction = ['ArrowLeft','ArrowDown'].includes(event.key) ? 1 : -1;
    selectPayment(methods[(index + direction + methods.length) % methods.length].id);
  });
  paymentDetail.addEventListener('click', async event => {
    const button = event.target.closest('[data-copy-account]');
    if (!button) return;
    try { await navigator.clipboard.writeText(button.dataset.copyAccount); button.textContent = 'اتنسخ ✓'; }
    catch { button.textContent = button.dataset.copyAccount; }
  });
  document.querySelectorAll('[data-buy]').forEach(button => button.addEventListener('click', () => openCheckout(button.dataset.buy)));
  checkout.querySelector('.close-checkout').addEventListener('click', () => { checkout.hidden = true; stopPolling(); });
  form.querySelectorAll('.order-pane[data-pane="1"] input').forEach(input => input.addEventListener('input', () => validateDetails()));
  byId('to-payment').addEventListener('click', () => { if (validateDetails()) goToStep(2); });
  form.addEventListener('submit', event => { event.preventDefault(); if (checkout.querySelector('.order-pane.on')?.dataset.pane === '1' && validateDetails()) goToStep(2); });
  byId('back-to-info').addEventListener('click', () => goToStep(1));
  paidCheck.addEventListener('change', () => createButton.disabled = !paidCheck.checked || !method()?.account);
  createButton.addEventListener('click', createOrder);

  async function submitLookup() {
    stopPolling();
    const order = await lookupOrder(byId('lookup-id').value.trim().toUpperCase());
    if (order?.status === 'pending') startPolling(order.id);
  }
  byId('lookup-submit').addEventListener('click', submitLookup);
  byId('lookup-id').addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); submitLookup(); } });
  const resume = byId('resume-order'), saved = getSavedOrder();
  resume.hidden = false; resume.textContent = saved ? `متابعة الطلب ${saved}` : 'متابعة طلب برقم الطلب';
  resume.addEventListener('click', async () => {
    checkout.hidden = false; byId('order-result').textContent = ''; byId('lookup-status').textContent = '';
    goToStep(3);
    const id = getSavedOrder();
    if (id) { byId('lookup-id').value = id; const order = await lookupOrder(id); if (order?.status === 'pending') startPolling(order.id); }
    checkout.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  });
})();
