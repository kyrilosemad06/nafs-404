    const site = document.getElementById('site');
    const scrollBehavior=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
    const validViews = ['home','library','community','about'];
    let navigationLocked=false;
    function setActiveNavigation(id){
      document.querySelectorAll('.nav-link').forEach(link=>{
        const active=link.dataset.view===id;
        link.classList.toggle('active',active);
        if(active)link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      });
    }
    const backend = window.SUPABASE_CONFIG;
    document.getElementById('decode').addEventListener('click', () => document.getElementById('features').scrollIntoView({behavior:scrollBehavior(),block:'start'}));
    function showView(id, updateHistory = true) {
      if (!validViews.includes(id)) id = 'home';
      navigationLocked=true;
      setActiveNavigation(id);
      const target=document.getElementById(id);
      target?.scrollIntoView({behavior:scrollBehavior(),block:'start'});
      if(updateHistory && location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    }
    addEventListener('popstate',()=>showView(validViews.includes(location.hash.slice(1))?location.hash.slice(1):'home',false));
    document.querySelectorAll('[data-view]').forEach(control => control.addEventListener('click', event => { event.preventDefault(); showView(control.dataset.view); }));
    const header=site.querySelector('header'),progressFill=document.getElementById('scroll-progress-fill');
    let scrollFrame=0;
    function updateScrollChrome(){
      scrollFrame=0;
      const max=document.documentElement.scrollHeight-innerHeight;
      progressFill.style.transform=`scaleX(${max>0?scrollY/max:0})`;
      header.classList.toggle('scrolled',scrollY>22);
      if(!navigationLocked){
        const sections=[...document.querySelectorAll('.view')];
        const marker=header.getBoundingClientRect().height+24;
        let current=sections[0]?.id || 'home';
        for(const section of sections)if(section.getBoundingClientRect().top<=marker)current=section.id;
        if(max>0 && scrollY>=max-2)current=sections.at(-1)?.id || current;
        setActiveNavigation(current);
      }
    }
    const unlockNavigation=()=>{navigationLocked=false;};
    addEventListener('wheel',unlockNavigation,{passive:true});
    addEventListener('touchstart',unlockNavigation,{passive:true});
    addEventListener('pointerdown',unlockNavigation,{passive:true});
    addEventListener('keydown',event=>{
      if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))unlockNavigation();
    });
    addEventListener('scroll',()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(updateScrollChrome)},{passive:true});
    addEventListener('resize',updateScrollChrome);updateScrollChrome();
    const revealTargets=document.querySelectorAll('.view > .page-head,.feature,.shop-card,.community-layout,.contacts,.team-member');
    revealTargets.forEach(node=>node.classList.add('reveal-item'));
    if('IntersectionObserver' in window){
      document.documentElement.classList.add('reveal-ready');
      const revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-revealed');revealObserver.unobserve(entry.target);}}),{threshold:.12,rootMargin:'0px 0px -36px 0px'});
      revealTargets.forEach(node=>revealObserver.observe(node));
    }
    document.querySelectorAll('.interactive-stage').forEach(stage => {
      const art = stage.querySelector('.tilt-art');
      if (!art) return;
      stage.addEventListener('pointermove', event => {
        if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
        const bounds = stage.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width - .5;
        const y = (event.clientY - bounds.top) / bounds.height - .5;
        art.style.animationPlayState = 'paused';
        art.style.transform = `rotateY(${x * 12}deg) rotateX(${-y * 10}deg) translateY(-5px)`;
      });
      stage.addEventListener('pointerleave', () => { art.style.animationPlayState = ''; art.style.transform = ''; });
    });

    const messageFor = (error) => ({
      invalid_serial: 'الرقم التسلسلي غير صحيح. تأكد من كتابته كما هو على ظهر الكتاب.',
      already_submitted: 'تم استخدام هذا الرقم من قبل في هذا القسم، ولا يمكن إرسال مشاركة أخرى.',
      invalid_details: 'يرجى مراجعة الاسم ووسيلة التواصل.',
      missing_file: 'يرجى إرفاق جميع الملفات المطلوبة.',
      unsupported_file: 'نوع الملف غير مسموح. استخدم JPG أو PNG أو WEBP.',
      file_too_large: 'حجم الملف أكبر من الحد المسموح به.',
      upload_failed: 'تعذّر رفع الملف. تحقق من اتصالك وحاول مرة أخرى.',
      server_configuration_error: 'إعدادات الحفظ غير مكتملة. تواصل مع إدارة الموقع.',
      server_error: 'حدث خطأ غير متوقع. حاول مرة أخرى بعد قليل.'
    }[error] || 'تعذّر إرسال الطلب. حاول مرة أخرى.');

    async function sendToSupabase(formData) {
      if (!backend?.url || !backend?.publishableKey) throw new Error('server_configuration_error');
      const response = await fetch(`${backend.url}/functions/v1/submit-entry`, {
        method: 'POST', headers: { apikey: backend.publishableKey }, body: formData
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.success) throw new Error(body.error || 'server_error');
      return body;
    }

    async function checkSerial(input, message) {
      const serial = input.value.trim();
      if (!serial) return;
      if (!/^\d{10}$/.test(serial)) { message.textContent = 'الرقم التسلسلي يجب أن يتكون من 10 أرقام.'; return; }
      try {
        const response = await fetch(`${backend.url}/functions/v1/submit-entry`, {
          method: 'POST', headers: { apikey: backend.publishableKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'verify', serial })
        });
        const body = await response.json();
        message.textContent = body.valid ? 'الرقم صحيح، يمكنك إكمال بياناتك.' : messageFor(body.error);
      } catch { message.textContent = 'تعذّر التحقق الآن. يمكنك المحاولة عند الإرسال.'; }
    }

    document.querySelectorAll('input[name="serial"]').forEach(input => {
      input.addEventListener('change', () => checkSerial(input, input.form.querySelector('.form-message')));
      input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 10); });
    });

    const canvas = document.getElementById('signature-canvas');
    const signatureStatus = document.getElementById('signature-status');
    let signatureMode = 'draw', signatureDrawn = false, drawing = false, lastPoint = null;
    function configureSignatureCanvas() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return false;
      const width = Math.round(rect.width * devicePixelRatio), height = Math.round(rect.height * devicePixelRatio);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      const context = canvas.getContext('2d'); context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      context.lineCap = 'round'; context.lineJoin = 'round'; context.lineWidth = 3; context.strokeStyle = '#090F0F';
      return true;
    }
    function clearSignatureCanvas() {
      if (!configureSignatureCanvas()) return;
      const context = canvas.getContext('2d');
      context.save(); context.setTransform(1, 0, 0, 1, 0, 0); context.clearRect(0, 0, canvas.width, canvas.height); context.restore();
      signatureDrawn = false; signatureStatus.textContent = 'ارسم توقيعك بالماوس أو الإصبع.';
    }
    function point(event) { const r = canvas.getBoundingClientRect(); return { x:event.clientX-r.left, y:event.clientY-r.top }; }
    canvas.addEventListener('pointerdown', event => { if (!configureSignatureCanvas()) return; drawing = true; lastPoint = point(event); canvas.setPointerCapture(event.pointerId); });
    canvas.addEventListener('pointermove', event => { if (!drawing) return; const next = point(event), c = canvas.getContext('2d'); c.beginPath(); c.moveTo(lastPoint.x,lastPoint.y); c.lineTo(next.x,next.y); c.stroke(); lastPoint = next; signatureDrawn = true; signatureStatus.textContent = 'تم تسجيل التوقيع.'; });
    canvas.addEventListener('pointerup', () => { drawing = false; });
    canvas.addEventListener('pointercancel', () => { drawing = false; });
    document.getElementById('clear-signature').addEventListener('click', clearSignatureCanvas);
    document.querySelectorAll('[data-signature-mode]').forEach(button => button.addEventListener('click', () => {
      signatureMode = button.dataset.signatureMode;
      document.querySelectorAll('[data-signature-mode]').forEach(item => item.classList.toggle('active', item === button));
      document.getElementById('signature-draw-panel').hidden = signatureMode !== 'draw';
      document.getElementById('signature-upload-panel').hidden = signatureMode !== 'upload';
      if (signatureMode === 'draw') requestAnimationFrame(clearSignatureCanvas);
    }));
    function canvasFile() { return new Promise(resolve => canvas.toBlob(blob => resolve(blob ? new File([blob], 'signature.png', { type:'image/png' }) : null), 'image/png')); }

    document.getElementById('community-form').addEventListener('submit', async event => {
      event.preventDefault(); const form = event.currentTarget, message = document.getElementById('community-message'), button = form.querySelector('button[type="submit"]');
      if (signatureMode === 'draw' && !signatureDrawn) { message.textContent = 'ارسم توقيعك أولًا أو اختر رفع صورة توقيع.'; return; }
      message.textContent = 'جارٍ رفع مشاركتك...'; button.disabled = true;
      try { const data = new FormData(form); data.set('action', 'community'); if (signatureMode === 'draw') data.set('signature', await canvasFile()); await sendToSupabase(data); form.reset(); clearSignatureCanvas(); message.textContent = 'تم إرسال بياناتك وصورتك وتوقيعك بنجاح. شكرًا لانضمامك إلى مجتمع 404.'; }
      catch (error) { message.textContent = messageFor(error.message); } finally { button.disabled = false; }
    });
    if (validViews.includes(location.hash.slice(1))) showView(location.hash.slice(1),false);
