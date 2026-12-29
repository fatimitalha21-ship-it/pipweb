(function(){
  const STORAGE_KEY = 'pip_ecert_apps_gs_v1';
  const PALETTE = {
    gold:{main:'#d5a238',light:'#f4df9e',dark:'#8b621b',label:'GOLD'},
    silver:{main:'#aeb8c5',light:'#edf1f5',dark:'#5c6878',label:'SILVER'},
    bronze:{main:'#a96b45',light:'#e8c2a5',dark:'#70412b',label:'BRONZE'}
  };
  const IMAGES = {};
  const lazyArt = document.currentScript?.dataset.certificateArt
  let artwork
  function loadArtwork(){
    if (artwork) return artwork
    const source = window.PIP_ASSETS || !lazyArt ? Promise.resolve() : new Promise((resolve,reject) => {
      const script=document.createElement('script')
      script.src=lazyArt
      script.onload=()=>{ script.remove(); window.PIP_ASSETS ? resolve() : reject(new Error('Missing certificate art')) }
      script.onerror=()=>{ script.remove(); reject(new Error('Certificate request failed')) }
      document.head.appendChild(script)
    })
    artwork = source.then(()=>Promise.all(Object.entries(window.PIP_ASSETS || {}).map(([key,src])=>new Promise((resolve,reject)=>{
      const image=new Image()
      image.onload=()=>{IMAGES[key]=image;resolve()}
      image.onerror=()=>reject(new Error('Could not decode certificate art'))
      image.src=src
    })))).catch(error=>{artwork=null;throw error})
    return artwork
  }
  if(!lazyArt && window.PIP_ASSETS) loadArtwork().catch(()=>{})
  function onAssetsReady(fn,failed){
    loadArtwork().then(fn,failed||(()=>toast('Could not load certificate artwork. Please try again.','error')))
  }
  function escapeHtml(v){
    return String(v ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
  function safeGet(k, fb){ try{ const r = localStorage.getItem(k); return r ? JSON.parse(r) : fb; }catch(e){ return fb; } }
  function safeSet(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
  function fmtDate(dStr){
    if (!dStr) return '—';
    const d = new Date(dStr + (String(dStr).length === 10 ? 'T00:00:00' : ''));
    return isNaN(d.getTime()) ? String(dStr) : d.toLocaleDateString('en-GB', {day:'2-digit',month:'short',year:'numeric'});
  }
  function fmtLongDate(dStr){
    if (!dStr) return '________________';
    const d = new Date(dStr + (String(dStr).length === 10 ? 'T00:00:00' : ''));
    return isNaN(d.getTime()) ? String(dStr) : d.toLocaleDateString('en-GB', {day:'2-digit',month:'long',year:'numeric'});
  }
  function formatRemaining(ms){
    if (ms <= 0) return '00:00:00';
    const s = Math.floor(ms/1000);
    return [Math.floor(s/3600), Math.floor((s%3600)/60), s%60].map(n => String(n).padStart(2,'0')).join(':');
  }
  function statusBadge(status){
    if (status === 'approved') return '<span class="badge badge-approved">✓ Approved &amp; Issued</span>';
    if (status === 'pending_director') return '<span class="badge badge-pending-director">⏳ Forwarded to Chief Director</span>';
    if (status === 'rejected') return '<span class="badge badge-rejected">✕ Needs Revision</span>';
    return '<span class="badge badge-pending-head">🕒 Pending Head Review</span>';
  }
  function toast(msg, type='info'){
    let wrap = document.getElementById('toastWrap');
    if (!wrap) { wrap = document.createElement('div'); wrap.id = 'toastWrap'; wrap.className = 'toast-wrap'; document.body.appendChild(wrap); }
    const el = document.createElement('div');
    el.className = 'toast ' + (type === 'ok' ? 'ok' : type === 'err' ? 'err' : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => { el.style.opacity='0'; el.style.transition='opacity .3s'; setTimeout(() => el.remove(), 300); }, 3600);
  }

  // Confetti Celebration Animation for Approved Certificates
  function launchConfetti(){
    let c = document.getElementById('confettiCanvas');
    if (!c) { c = document.createElement('canvas'); c.id = 'confettiCanvas'; document.body.appendChild(c); }
    const ctx = c.getContext('2d');
    c.width = window.innerWidth; c.height = window.innerHeight;
    const colors = ['#d6a43a', '#f5d481', '#10254a', '#147a52', '#34d399', '#ffffff'];
    const parts = Array.from({length: 130}, () => ({
      x: Math.random() * c.width,
      y: -20 - Math.random() * c.height * 0.4,
      r: 4 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 4,
      vy: 3 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.2
    }));
    const start = performance.now();
    function frame(t){
      const elapsed = t - start;
      ctx.clearRect(0, 0, c.width, c.height);
      const alpha = elapsed > 2800 ? Math.max(0, 1 - (elapsed - 2800) / 1200) : 1;
      ctx.globalAlpha = alpha;
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.rot += p.vrot;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r);
        ctx.restore();
      });
      if (elapsed < 4000) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, c.width, c.height);
    }
    requestAnimationFrame(frame);
  }

  // STRICT GOOGLE SHEET MODE — Zero localStorage DB / Zero fake 00342 fallback!
  const DEFAULT_API_URL = "https://script.google.com/macros/s/AKfycbwk4ssqprg9oAQCbbhevs8NwJMCuUY0lyAo0lCjG6WTYCPIsUlgDz-9285oIF6NIwr-/exec";
  function getApiUrl(){
    const cfgUrl = (window.PIP_CONFIG && window.PIP_CONFIG.API_URL || '').trim();
    return cfgUrl || DEFAULT_API_URL;
  }
  function isLive(){ return Boolean(getApiUrl()); }

  async function apiCall(payload){
    const url = getApiUrl();
    if (!url) throw new Error('Google Sheet API_URL is missing in config.js.');
    const res = await fetch(url, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify(payload),
      cache:'no-store'
    });
    if (!res.ok) throw new Error('Google Sheet connection error (HTTP ' + res.status + ').');
    const text = await res.text();
    try { return JSON.parse(text); }
    catch(e) { throw new Error('Google Sheet returned invalid JSON. Make sure Web App access is set to Anyone.'); }
  }

  const API = {
    isLive,
    async post(payload){ return apiCall(payload); },
    async signup(data){ return apiCall({ action:'signup', data }); },
    async userLogin(username, password){ return apiCall({ action:'user_login', username, password }); },
    async userDashboard(username, password){ return apiCall({ action:'user_dashboard', username, password }); },
    async search(query){ return apiCall({ action:'search', query }); },
    async apply(data){ return apiCall({ action:'apply', data }); },
    async login(role, username, password){ return apiCall({ action:'login', role, username, password }); },
    async list(role, password){ return apiCall({ action:'list', role, password }); },
    async headUpdate(password, reference, decision, headRemarks, headBy){
      return apiCall({ action:'head_update', password, reference, decision, headRemarks, headBy });
    },
    async directorApprove(password, reference, payload){
      return apiCall({ action:'director_approve', password, reference, ...payload });
    }
  };

  // Certificate Drawing Engine
  function fitImage(ctx, im, x, y, w, h){
    if (!im || !im.complete || !im.naturalWidth) return;
    const s = Math.min(w/im.width, h/im.height);
    const dw = im.width*s, dh = im.height*s;
    ctx.drawImage(im, x+(w-dw)/2, y+(h-dh)/2, dw, dh);
  }
  function drawText(ctx, str, x, y, size, color, weight='normal', align='center', font='Arial'){
    ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(str, x, y);
  }
  function wrapText(ctx, str, maxWidth, font){
    ctx.font = font;
    const words = String(str||'').trim().split(/\s+/).filter(Boolean);
    const lines=[]; let line='';
    for (const w of words) {
      const t = line ? line+' '+w : w;
      if (ctx.measureText(t).width > maxWidth && line) { lines.push(line); line = w; }
      else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }
  function renderCertificate(canvas, data, extraAbuImg=null){
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const p = PALETTE[data.category] || PALETTE.gold;
    const W=1600, H=1100;
    ctx.clearRect(0,0,W,H); ctx.fillStyle='#fffefa'; ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#10254a';
    ctx.fillRect(0,0,W,18); ctx.fillRect(0,H-18,W,18); ctx.fillRect(0,0,18,H); ctx.fillRect(W-18,0,18,H);
    ctx.strokeStyle=p.main; ctx.lineWidth=5; ctx.strokeRect(42,42,W-84,H-84);
    ctx.strokeStyle=p.light; ctx.lineWidth=2; ctx.strokeRect(55,55,W-110,H-110);
    for (const [x,y,sx,sy] of [[55,55,1,1],[W-55,55,-1,1],[55,H-55,1,-1],[W-55,H-55,-1,-1]]) {
      ctx.save(); ctx.translate(x,y); ctx.scale(sx,sy); ctx.strokeStyle=p.main; ctx.lineWidth=5;
      ctx.beginPath(); ctx.moveTo(0,65); ctx.lineTo(0,0); ctx.lineTo(65,0); ctx.stroke(); ctx.restore();
    }
    fitImage(ctx, IMAGES.pip, 78,92,145,175);
    fitImage(ctx, IMAGES.govt, 1340,92,155,165);
    fitImage(ctx, IMAGES.medal, 690,28,220,235);
    drawText(ctx, String(data.title||'CERTIFICATE OF APPRECIATION').toUpperCase(), 800,292,66,'#10254a','bold','center','Georgia');
    ctx.strokeStyle='#10254a'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(340,350); ctx.lineTo(1260,350); ctx.stroke();
    ctx.fillStyle=p.main; ctx.beginPath(); ctx.arc(330,350,8,0,Math.PI*2); ctx.arc(1270,350,8,0,Math.PI*2); ctx.fill();
    drawText(ctx, p.label+' CATEGORY', 800,390,21,p.dark,'bold','center');
    drawText(ctx, 'THIS CERTIFICATE IS PROUDLY PRESENTED TO', 800,458,20,'#596579','bold');
    const name = String(data.recipient||'Recipient Name').trim()||'Recipient Name';
    let nameSize=64; ctx.font=`bold ${nameSize}px Georgia`;
    while (ctx.measureText(name).width>1150 && nameSize>35) { nameSize-=2; ctx.font=`bold ${nameSize}px Georgia`; }
    drawText(ctx, name, 800,535,nameSize,'#10254a','bold','center','Georgia');
    ctx.strokeStyle=p.main; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(300,590); ctx.lineTo(1300,590); ctx.stroke();
    const lines = wrapText(ctx, data.role||'', 1120, '600 24px Arial');
    ctx.fillStyle='#25344c'; ctx.font='600 24px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle';
    let y=660; lines.slice(0,3).forEach(ln => { ctx.fillText(ln,800,y); y+=34; });
    drawText(ctx, 'TOGETHER, WE BUILD AN INCLUSIVE PUNJAB.', 800,738,22,p.dark,'bold');
    drawText(ctx, 'Thank you for being the change.', 800,778,28,'#344158','italic','center','Georgia');
    const extra = data.extraSigner || 'none';
    const stampIm = IMAGES['stamp_'+data.category] || IMAGES.stamp_gold;
    if (stampIm && stampIm.complete && stampIm.naturalWidth) {
      const cx = extra==='none' ? 305 : 800, cy = extra==='none' ? 880 : 900;
      ctx.drawImage(stampIm, cx-205/2, cy-214/2, 205,214);
    }
    const showMain = data.showMainSig !== false;
    const sig = IMAGES.signature;
    if (showMain && sig && sig.complete && sig.naturalWidth) {
      ctx.save(); ctx.globalCompositeOperation='multiply'; ctx.drawImage(sig,1135,785,285,135); ctx.restore();
    }
    ctx.strokeStyle='#6c7787'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(1110,925); ctx.lineTo(1450,925); ctx.stroke();
    drawText(ctx, String(data.signatory||'TALHA WAHEED ASADI').toUpperCase(), 1280,954,16,'#10254a','bold');
    drawText(ctx, String(data.position||'CHIEF PROGRAM DIRECTOR · PUNJAB INCLUSIVITY PROGRAM').toUpperCase(), 1280,980,13,'#536176','bold');
    if (extra !== 'none') {
      let extraImg=null, extraName='', extraRole='';
      if (extra==='fatima'){ extraImg=IMAGES.fatimaSig; extraName='FATIMA MUDASSAR'; extraRole='PRESIDENT, PUNJAB INCLUSIVITY PROGRAM'; }
      if (extra==='abubakar'){ extraImg=extraAbuImg; extraName='ABU BAKAR'; extraRole='DEPUTY DIRECTOR'; }
      if (extraImg && extraImg.complete && extraImg.naturalWidth) {
        ctx.save(); ctx.globalCompositeOperation='multiply'; ctx.drawImage(extraImg,175,790,260,130); ctx.restore();
      } else if (extra==='abubakar') {
        drawText(ctx, 'AUTHORISED SIGNATURE REQUIRED', 305,865,13,'#8a6470','bold');
      }
      ctx.strokeStyle='#6c7787'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(135,925); ctx.lineTo(475,925); ctx.stroke();
      drawText(ctx, extraName, 305,954,16,'#10254a','bold');
      drawText(ctx, extraRole, 305,980,13,'#536176','bold');
    }
    ctx.strokeStyle=p.light; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(380,1010); ctx.lineTo(1220,1010); ctx.stroke();
    drawText(ctx, 'DATE OF ISSUE: ' + fmtLongDate(data.date), 800,1042,17,'#344158','bold');
    if (data.reference) drawText(ctx, 'CERTIFICATE ID: ' + data.reference, 800,1070,13,'#778397','normal');
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines=6){
    const words = String(text || '').replace(/\r/g,'').split(/\s+/);
    let line = '', count = 0, curY = y;
    for (let i = 0; i < words.length; i++){
      const test = line ? (line + ' ' + words[i]) : words[i];
      if (ctx.measureText(test).width > maxWidth && line){
        ctx.fillText(line, x, curY);
        line = words[i];
        curY += lineHeight;
        count++;
        if (count >= maxLines - 1) break;
      } else {
        line = test;
      }
    }
    if (line){
      if (count >= maxLines - 1 && line.length > 140) line = line.slice(0, 137) + '...';
      ctx.fillText(line, x, curY);
      curY += lineHeight;
    }
    return curY;
  }

  function renderRemarksCanvas(app){
    const c = document.createElement('canvas');
    c.width = 1600; c.height = 1100;
    const ctx = c.getContext('2d');

    // Museum-grade warm parchment canvas matching certificate
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, 1600, 1100);

    // Subtle radial highlight
    const rg = ctx.createRadialGradient(800, 480, 100, 800, 550, 900);
    rg.addColorStop(0, 'rgba(212,175,55,0.06)');
    rg.addColorStop(1, 'rgba(15,33,64,0.02)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1600, 1100);

    // Ornamental double border
    ctx.strokeStyle = '#0f2140'; ctx.lineWidth = 14;
    ctx.strokeRect(24, 24, 1552, 1052);
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 3;
    ctx.strokeRect(46, 46, 1508, 1008);

    // Corner accents
    [[56,56,1,1],[1544,56,-1,1],[56,1044,1,-1],[1544,1044,-1,-1]].forEach(([cx,cy,dx,dy]) => {
      ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, cy + dy*34); ctx.lineTo(cx, cy); ctx.lineTo(cx + dx*34, cy); ctx.stroke();
    });

    // Official logos if loaded
    if (IMAGES.govt && IMAGES.govt.complete && IMAGES.govt.naturalWidth) ctx.drawImage(IMAGES.govt, 100, 86, 110, 110);
    if (IMAGES.pip && IMAGES.pip.complete && IMAGES.pip.naturalWidth) ctx.drawImage(IMAGES.pip, 1390, 86, 110, 110);

    // Header
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f2140';
    ctx.font = '700 44px "Playfair Display", Georgia, serif';
    ctx.fillText('OFFICIAL REMARKS & SERVICE RECORD', 800, 134);
    ctx.fillStyle = '#8d6c1e';
    ctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('PUNJAB INCLUSIVITY PROGRAM  ·  VERIFIED COMPANION DOCUMENT', 800, 168);

    // Gold divider
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(280, 198); ctx.lineTo(1320, 198); ctx.stroke();

    // Recipient metadata strip
    ctx.fillStyle = 'rgba(15,33,64,0.04)';
    ctx.fillRect(96, 224, 1408, 128);
    ctx.strokeStyle = 'rgba(15,33,64,0.14)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(96, 224, 1408, 128);

    ctx.textAlign = 'left';
    const meta = (lbl, val, mx, my) => {
      ctx.fillStyle = '#64748b'; ctx.font = '700 13px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(lbl.toUpperCase(), mx, my);
      ctx.fillStyle = '#0f172a'; ctx.font = '700 20px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(String(val || '—'), mx, my + 26);
    };
    meta('Recipient Name', app.name, 130, 260);
    meta('Designation', app.designation, 610, 260);
    meta('Certificate Reference ID', app.reference, 1090, 260);
    meta('Intern / Internal ID', app.internId, 130, 314);
    meta('University / Institution', String(app.university || '').slice(0, 34), 610, 314);
    meta('Service Duration', `${fmtDate(app.workFrom)} to ${fmtDate(app.workTo)}`, 1090, 314);

    // Content blocks
    let curY = 392;
    const drawBlock = (title, body, accent, isQuote=false) => {
      if (!body || !String(body).trim()) return;
      ctx.font = isQuote ? 'italic 22px Georgia, serif' : '400 21px "Plus Jakarta Sans", Arial, sans-serif';
      const txt = isQuote ? `"${String(body).trim()}"` : String(body).trim();
      const approxLines = Math.min(5, Math.max(1, Math.ceil(ctx.measureText(txt).width / 1300) + (txt.includes('\n') ? 1 : 0)));
      const boxH = Math.max(106, 56 + approxLines * 30);
      if (curY + boxH > 960) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(96, curY, 1408, boxH);
      ctx.strokeStyle = 'rgba(15,33,64,0.10)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(96, curY, 1408, boxH);
      ctx.fillStyle = accent;
      ctx.fillRect(96, curY, 8, boxH);

      ctx.fillStyle = accent;
      ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
      ctx.fillText(title.toUpperCase(), 128, curY + 32);

      ctx.fillStyle = '#1e293b';
      ctx.font = isQuote ? 'italic 22px Georgia, serif' : '400 21px "Plus Jakarta Sans", Arial, sans-serif';
      wrapCanvasText(ctx, txt, 128, curY + 66, 1340, 30, 5);
      curY += boxH + 20;
    };

    drawBlock('Work Summary & Responsibilities', app.summary, '#475569', false);
    if (app.exceptional) {
      const cleanEx = String(app.exceptional).replace(/\n?\[Follow Verified\].*/i, '').trim();
      if (cleanEx) drawBlock('Exceptional Contribution', cleanEx, '#b88e23', false);
    }
    if (app.headRemarks && app.showHeadRemarks !== false) {
      drawBlock(`Program Head Remarks (${app.headBy || 'Program Head'})`, app.headRemarks, '#d4af37', true);
    }
    if (app.directorRemarks) {
      drawBlock(`Chief Director Remarks (${app.directorBy || 'TALHA WAHEED ASADI'})`, app.directorRemarks, '#0f2140', true);
    }

    // Footer
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(220, 990); ctx.lineTo(1380, 990); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155'; ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(`DATE OF ISSUE: ${fmtLongDate(app.cert && app.cert.date ? app.cert.date : new Date())}   ·   CERTIFICATE ID: ${app.reference || ''}`, 800, 1022);
    ctx.fillStyle = '#64748b'; ctx.font = '500 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText('Punjab Inclusivity Program  ·  Official Digital Verification Companion  ·  @punj.ab_inclusivity_program', 800, 1046);

    return c;
  }

  function downloadRemarksPNG(app){
    if (!app) return;
    const rc = renderRemarksCanvas(app);
    const a = document.createElement('a');
    a.download = `PIP_Remarks_${app.reference || 'Record'}.png`;
    a.href = rc.toDataURL('image/png');
    a.click();
  }

  function downloadPNG(canvas, filename, app=null){
    const a = document.createElement('a');
    a.download = filename;
    a.href = canvas.toDataURL('image/png');
    a.click();
    if (app) {
      setTimeout(() => {
        downloadRemarksPNG(app);
        toast('Both Certificate & Official Remarks PNGs downloaded!', 'ok');
      }, 380);
    } else {
      toast('PNG certificate downloaded!', 'ok');
    }
  }

  function downloadPDF(canvas, filename, app=null, includeRemarks=true){
    try {
      if (window.jspdf && window.jspdf.jsPDF) {
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation:'landscape', unit:'pt', format:[800,550] });
        pdf.addImage(canvas.toDataURL('image/png', 1.0), 'PNG', 0, 0, 800, 550);
        if (app && includeRemarks) {
          pdf.addPage([800,550], 'landscape');
          pdf.setFillColor(255,253,248); pdf.rect(0,0,800,550,'F');
          pdf.setDrawColor(16,37,74); pdf.setLineWidth(6); pdf.rect(12,12,776,526);
          pdf.setDrawColor(214,164,58); pdf.setLineWidth(1.5); pdf.rect(22,22,756,506);
          pdf.setTextColor(16,37,74); pdf.setFont('times','bold'); pdf.setFontSize(22);
          pdf.text('OFFICIAL REMARKS & SERVICE RECORD', 400, 58, {align:'center'});
          pdf.setFont('helvetica','normal'); pdf.setFontSize(10); pdf.setTextColor(110,100,75);
          pdf.text(`Punjab Inclusivity Program  |  Reference ID: ${app.reference}`, 400, 76, {align:'center'});
          pdf.setTextColor(23,36,59); pdf.setFontSize(11); pdf.setFont('helvetica','bold');
          pdf.text(`Recipient: ${app.name}`, 48, 112); pdf.text(`Designation: ${app.designation}`, 400, 112);
          pdf.setFont('helvetica','normal');
          pdf.text(`Intern ID: ${app.internId}   |   Reg No: ${app.regNo}`, 48, 132);
          pdf.text(`Duration: ${fmtDate(app.workFrom)} to ${fmtDate(app.workTo)}`, 400, 132);
          pdf.text(`University: ${app.university}`, 48, 152);
          let cy = 186;
          const block = (h, b, rgb) => {
            if (!b) return;
            pdf.setDrawColor(...rgb); pdf.setLineWidth(3);
            const ls = pdf.splitTextToSize(b, 680);
            const bh = Math.max(42, ls.length*14+24);
            pdf.line(48, cy, 48, cy+bh);
            pdf.setFont('helvetica','bold'); pdf.setFontSize(9.5); pdf.setTextColor(...rgb);
            pdf.text(h.toUpperCase(), 60, cy+11);
            pdf.setFont('times','italic'); pdf.setFontSize(11.5); pdf.setTextColor(35,48,70);
            pdf.text(ls, 60, cy+28);
            cy += bh + 16;
          };
          block('Work Summary', app.summary, [95,111,133]);
          if (app.exceptional) block('Exceptional Contribution', app.exceptional, [158,113,24]);
          if (app.headRemarks && app.showHeadRemarks !== false) block(`Program Head Remarks (${app.headBy||'Head'})`, `"${app.headRemarks}"`, [214,164,58]);
          if (app.directorRemarks) block(`Chief Director Remarks (${app.directorBy||'TALHA WAHEED ASADI'})`, `"${app.directorRemarks}"`, [16,37,74]);
        }
        pdf.save(filename);
        toast('PDF certificate downloaded!', 'ok');
        return;
      }
    } catch(e) { console.warn(e); }
    window.print();
  }

  function updateConnPill(){
    const el = document.getElementById('connPill');
    if (!el) return;
    if (isLive()) { el.className = 'conn-pill live'; el.textContent = '● Google Sheet Live'; }
    else { el.className = 'conn-pill demo'; el.textContent = '● Local Demo Mode'; }
  }

  window.PIP = {
    API, PALETTE, onAssetsReady, escapeHtml, safeGet, safeSet,
    fmtDate, fmtLongDate, formatRemaining, statusBadge, toast,
    launchConfetti, renderCertificate, renderRemarksCanvas, downloadRemarksPNG, downloadPNG, downloadPDF, updateConnPill
  };
})();
