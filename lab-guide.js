(() => {
  const model = document.querySelector('#lab-helper svg');
  if (!model || document.getElementById('ghost-float')) return;
  const language = () => document.documentElement.lang.startsWith('es') ? 'es' : 'en';
  const dict = {
    es: {
      title:'Guía del Lab', open:'Abrir la guía del Lab', close:'Minimizar la guía', voiceOn:'Activar voz', voiceOff:'Silenciar voz', resetTips:'Restablecer pistas', tipsReset:'Guía restablecida. Solo verás avisos esenciales hasta que vuelvas a abrir las pistas.',
      idle:'Vamos taza por taza. Registra lo que percibes, incluso si cambia al enfriarse.',
      session:'Ya estás en la cata. Identifica tu primera muestra y anota lo que percibes, no lo que esperabas encontrar.',
      sample:(n,t)=>`Muestra ${n} de ${t}. Haz una pausa antes de pasar a la siguiente: ¿qué cambió desde la toma anterior?`,
      hot:'Caliente: espera a poder sorber sin quemarte. Fíjate en la primera impresión de sabor, acidez y cuerpo.',
      warm:'Tibio: vuelve a probar. ¿Qué cambió en el dulzor, el balance o el sabor residual?',
      cool:'Frío: anota lo que se mantuvo, lo que desapareció y si surgió algún defecto. Luego evalúa intensidad y calidad percibida por separado.',
      crust:'Es hora de romper la costra. Acerca la nariz, empuja suavemente con la cuchara y registra el aroma que se libera.',
      saved:'Borrador guardado en este dispositivo. Aún no se ha enviado.'
    },
    en: {
      title:'Lab guide', open:'Open the Lab guide', close:'Minimize the guide', voiceOn:'Enable voice', voiceOff:'Mute voice', resetTips:'Reset hints', tipsReset:'Guide reset. You’ll see essential notices until you start opening hints again.',
      idle:'Let’s go cup by cup. Note what you notice, even if it changes as the coffee cools.',
      session:'You’re in the session. Find your first sample and note what you actually perceive, not what you expect.',
      sample:(n,t)=>`Sample ${n} of ${t}. Pause before moving on: what changed since your last pass?`,
      hot:'Hot: wait until it is safe to sip. Notice your first impression of flavor, acidity and body.',
      warm:'Warm: taste again. What changed in the sweetness, balance or aftertaste?',
      cool:'Cool: note what stayed, what faded and whether any defects emerged. Then rate intensity and perceived quality separately.',
      crust:'It’s time to break the crust. Bring your nose close, push it gently with the spoon and note the aroma that is released.',
      saved:'Draft saved on this device. It hasn’t been submitted.'
    }
  };
  function el(tag, className, parent) {
    const e = document.createElement(tag);
    e.className = className;
    if (parent) parent.append(e);
    return e;
  }
  const dock = el('aside','ghost-float',document.body);
  dock.id = 'ghost-float';
  const bubble = el('section','ghost-float-card',dock);
  bubble.id = 'ghost-float-card';
  bubble.hidden = true;
  const head = el('div','ghost-float-head',bubble);
  const title = el('strong','ghost-float-heading',head);
  const hide = el('button','ghost-float-close',head);
  hide.type = 'button';
  hide.textContent = '×';
  const ink = el('p','ghost-float-ink',bubble);
  ink.setAttribute('aria-hidden','true');
  const sr = el('p','ghost-float-sr',bubble);
  const voice = el('button','ghost-float-voice',bubble);
  voice.type = 'button';
  const resetTips = el('button','ghost-float-reset',bubble);
  resetTips.type = 'button';
  const launcher = el('button','ghost-float-launch',dock);
  launcher.type = 'button';
  launcher.setAttribute('aria-controls',bubble.id);
  const figure = model.cloneNode(true);
  figure.removeAttribute('id');
  launcher.append(figure);
  const mark = el('span','ghost-float-mark',launcher);
  mark.setAttribute('aria-hidden','true');
  const toast = el('div','ghost-float-toast',dock);
  toast.hidden = true;
  toast.setAttribute('aria-hidden','true');
  const live = el('span','ghost-float-sr',dock);
  live.setAttribute('role','status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const speech = window.speechSynthesis;
  const supported = !!speech && typeof window.SpeechSynthesisUtterance === 'function';
  voice.hidden = !supported;
  // A bounded browser-local hint preference; never save text, events, scores or identity.
  const preferenceKey = 'ghost-lab-guide-preference-v1';
  function storedLevel(){
    try {const value = Number(localStorage.getItem(preferenceKey)); return Number.isInteger(value) ? Math.min(4,Math.max(-4,value)) : 0; }
    catch {return 0;}
  }
  let level = storedLevel(), lastHint = 0;
  function chooseLevel(next){
    level = Math.min(4,Math.max(-4,next));
    try {if(level === 0) localStorage.removeItem(preferenceKey); else localStorage.setItem(preferenceKey,String(level));} catch {}
  }
  let voiceEnabled = false, current = {kind:'idle'}, draftSaved = false, typed, alertClearing, lastSpoken = '';
  const words = () => dict[language()];
  function message(event) {
    const w = words();
    if (event.kind === 'stage') return w[event.stage] || w.idle;
    if (event.kind === 'sample' && Number.isSafeInteger(event.number) && Number.isSafeInteger(event.total) &&
        event.number >= 1 && event.number <= event.total && event.total <= 6) return w.sample(event.number,event.total);
    return (typeof w[event.kind] === 'string' ? w[event.kind] : w.idle);
  }
  function say(value) {
    if (!voiceEnabled || !supported || document.hidden || lastSpoken === value) return;
    if (speech.speaking || speech.pending) speech.cancel();
    const u = new SpeechSynthesisUtterance(value);
    u.lang = language() === 'es' ? 'es-CO' : 'en-US';
    u.rate = .96;
    lastSpoken = value;
    speech.speak(u);
  }
  function paint(animate = false) {
    clearInterval(typed);
    const w = words(), primary = message(current);
    const suffix = draftSaved && current.kind !== 'saved' ? '\n' + w.saved : '';
    const full = primary + suffix;
    dock.setAttribute('aria-label', w.title);
    title.textContent = w.title;
    hide.setAttribute('aria-label',w.close);
    voice.textContent = voiceEnabled ? w.voiceOff : w.voiceOn;
    voice.setAttribute('aria-pressed',String(voiceEnabled));
    resetTips.textContent = w.resetTips;
    launcher.setAttribute('aria-label',bubble.hidden ? w.open : w.close);
    launcher.setAttribute('aria-expanded',String(!bubble.hidden));
    // Screen readers get the complete sentence; only the visual line animates.
    sr.textContent = full;
    ink.textContent = full;
    if (animate && !bubble.hidden && !reduced.matches) {
      const chars = Array.from(full);
      let i = 0;
      ink.textContent = '';
      typed = setInterval(() => {
        i += chars.length > 135 ? 4 : 3;
        ink.textContent = chars.slice(0,i).join('');
        if (i >= chars.length) clearInterval(typed);
      }, 18);
    }
  }
  function toggle(show, focusBack = false) {
    bubble.hidden = !show;
    if (show) { mark.classList.remove('is-new'); toast.hidden = true; }
    paint(show);
    if (focusBack) launcher.focus();
  }
  launcher.addEventListener('click', () => { chooseLevel(level + (bubble.hidden ? 2 : -3)); toggle(bubble.hidden); });
  hide.addEventListener('click', () => { chooseLevel(level-3); toggle(false,true); });
  resetTips.addEventListener('click', () => { chooseLevel(0); lastHint=0; announceOnly(words().tipsReset); });
  dock.addEventListener('keydown', e => { if (e.key === 'Escape' && !bubble.hidden) toggle(false,true); });
  voice.addEventListener('click', () => {
    voiceEnabled = !voiceEnabled;
    if (voiceEnabled) { lastSpoken = ''; say(message(current)); }
    else { speech.cancel(); lastSpoken = ''; }
    paint();
  });
  function announceOnly(value) {live.textContent = value;}
  function notify(value, announce = true) {
    clearTimeout(alertClearing);
    if (announce) announceOnly(value);
    toast.textContent = value;
    toast.hidden = !bubble.hidden;
    alertClearing = setTimeout(() => { live.textContent = ''; toast.hidden = true; },8000);
  }
  const kinds = ['stage','saved','crust','sample','session','reset'];
  document.addEventListener('ghostlab:guide', e => {
    const detail = e.detail;
    if (!detail || !kinds.includes(detail.kind)) return;
    if (detail.kind === 'saved') {
      if (draftSaved) return;
      draftSaved = true;
      if (current.kind === 'idle') current = {kind:'saved'};
      if (bubble.hidden) mark.classList.add('is-new');
      paint();
      return;
    }
    if (detail.kind === 'reset') {
      draftSaved = false; current = {kind:'idle'}; toast.hidden = true; live.textContent = ''; clearTimeout(alertClearing);
      mark.classList.remove('is-new'); toggle(false); return;
    }
    if (detail.kind === 'session') draftSaved = false;
    current = {kind:detail.kind,stage:detail.stage,number:detail.number,total:detail.total};
    if (bubble.hidden) mark.classList.add('is-new');
    paint(true);
    if (detail.kind === 'stage' && level >= 3 && bubble.hidden && Date.now()-lastHint > 25000) {
      lastHint = Date.now();
      notify(message(current), false);
    }
    if (detail.kind === 'crust') {
      notify(words().crust);
      const deadline = document.getElementById('timer');
      if (deadline) {
        deadline.classList.remove('ghost-timer-ready');
        requestAnimationFrame(() => deadline.classList.add('ghost-timer-ready'));
      }
    }
    // Voice is off by default and never reads draft text or participant information.
    if (detail.kind === 'crust' || detail.kind === 'stage') say(message(current));
  });
  const visual = window.visualViewport;
  if (visual) visual.addEventListener('resize', () => {
    const editing = document.activeElement?.matches('textarea,input:not([type=button]):not([type=submit]),[contenteditable=true]');
    dock.classList.toggle('ghost-keyboard-open', !!editing && innerHeight - visual.height > 125);
  });
  new MutationObserver(() => {lastSpoken = ''; paint();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  paint();
})();
