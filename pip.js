const $ = selector => document.querySelector(selector)
const all = selector => [...document.querySelectorAll(selector)]
const menu = $('.menu'), links = $('.links')
function toggle(open) {
  links.classList.toggle('open',open)
  menu.setAttribute('aria-expanded',open)
}
menu.onclick = () => toggle(!links.classList.contains('open'))
links.onclick = () => toggle(false)
document.addEventListener('keydown',e => { if(e.key === 'Escape') toggle(false) })

if ($('.hero')) {
  const hero = $('.hero'), slides = all('.slide'), dots = all('[data-slide]')
  const title = $('.controls span'), rotation = $('.rotation')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const player = $('#player'), video = player.querySelector('video')
  const popup = $('#cert-pop'), openCert = $('.cert-trigger')
  let current = 0, paused = reduced.matches, onScreen = true, timer
  const interval = 6800
  let target = 0
  function prepareSlide(index,priority='low') {
    const img = slides[index]
    if(img.dataset.file) {
      img.fetchPriority = priority
      if(img.dataset.set) img.srcset = img.dataset.set
      img.src = img.dataset.file
      delete img.dataset.file
    }
    return img
  }
  function warmNext(){
    if(paused || !onScreen || document.hidden || player.open || navigator.connection?.saveData) return
    prepareSlide((current + 1) % slides.length)
  }
  const firstReady=() => setTimeout(warmNext,700)
  if(slides[0].complete) firstReady()
  else slides[0].addEventListener('load',firstReady,{once:true})
  function schedule() {
    clearTimeout(timer)
    const active = !paused && onScreen && !document.hidden && !player.open
    hero.classList.toggle('running', active)
    rotation.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow')
    rotation.classList.toggle('paused', paused)
    title.setAttribute('aria-live',paused ? 'polite' : 'off')
    if(active) timer = setTimeout(() => showSlide(current + 1),interval)
  }
  function showSlide(number) {
    target = (number + slides.length) % slides.length
    clearTimeout(timer)
    const index = target, img = prepareSlide(index, 'high')
    if(img.complete === false) {
      img.onload = () => {
        img.onload = null
        if(target === index) showSlide(index)
      }
      img.onerror = () => {
        if(target === index) schedule()
      }
      return
    }
    if(img.naturalWidth === 0) { schedule(); return }
    current = index
    slides.forEach((slide,i) => {
      slide.classList.toggle('on', i === current)
      slide.setAttribute('aria-hidden', i !== current)
      dots[i].setAttribute('aria-pressed', i === current)
    })
    title.textContent = slides[current].dataset.label
    if (img.complete) setTimeout(warmNext,900)
    schedule()
  }
  dots.forEach((dot,i) => dot.onclick = () => showSlide(i))
  all('[data-step]').forEach(button => button.onclick = () => showSlide(current + Number(button.dataset.step)))
  rotation.onclick = () => { paused = !paused; schedule() }
  reduced.onchange = e => { paused = e.matches; schedule() }
  document.addEventListener('visibilitychange', schedule)
  let touch
  hero.addEventListener('touchstart',e => {touch = e.touches.length === 1 ? e.touches[0] : null},{passive:true})
  hero.addEventListener('touchend',e => {
    if (!touch) return
    const dx = e.changedTouches[0].clientX - touch.clientX
    const dy = e.changedTouches[0].clientY - touch.clientY
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) showSlide(current + (dx < 0 ? 1 : -1))
    touch = null
  },{passive:true})
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { onScreen=entry.isIntersecting; schedule() }).observe(hero)
    const obs = new IntersectionObserver(entries => entries.forEach(e => {
      if(e.isIntersecting) { e.target.classList.add('appear'); obs.unobserve(e.target) }
    }))
    all('.section article,figure,.portrait,.map').forEach(e => obs.observe(e))
  }
  schedule()

  // The automatic invitation never moves focus or covers a playing film.
  const seenKey = 'pip-cert-invitation-v1'
  let seen = false, inviteTimer
  try { seen = sessionStorage.getItem(seenKey) === 'seen' } catch {}
  function certificates(open, manual = false) {
    clearTimeout(inviteTimer)
    if(open) {
      toggle(false)
      try { sessionStorage.setItem(seenKey, 'seen') } catch {}
    }
    popup.hidden = !open
    openCert.setAttribute('aria-expanded',open)
    if(manual) (open ? popup.querySelector('.cert-enter') : openCert).focus({preventScroll:true})
  }
  if(!seen && !location.hash) {
    inviteTimer = setTimeout(() => {
      if(!document.hidden && !player.open && !links.classList.contains('open') && !location.hash &&
         document.activeElement === document.body) certificates(true)
    }, 5400)
  }
  openCert.onclick = e => {e.preventDefault(); certificates(popup.hidden,true)}
  $('.dismiss').onclick = e => certificates(false,e.detail === 0)
  document.addEventListener('keydown',e => {
    if(e.key === 'Escape' && !popup.hidden) certificates(false,popup.contains(document.activeElement))
  })
  document.addEventListener('pointerdown', e => {
    if(!popup.hidden && !popup.contains(e.target) && !openCert.contains(e.target)) certificates(false)
  })
  document.addEventListener('focusin',e => {
    if(!popup.hidden && !popup.contains(e.target) && !openCert.contains(e.target)) certificates(false)
  })
  const sizes = { '1742':21314863, '1897':31781380, 'feature':39485664 }
  const feedback = document.createElement('div')
  feedback.setAttribute('role','status')
  feedback.style.cssText = 'font-size:14px;color:#ffdfa3;text-align:center'
  video.after(feedback)
  let generation = 0, temporary, fetchFilm
  let service
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const register = () => { service = navigator.serviceWorker.register('./pip-film-worker.js').catch(() => null) }
    if ('requestIdleCallback' in window) requestIdleCallback(register,{timeout:2300})
    else setTimeout(register,1100)
  }
  function streaming() {
    return service && navigator.serviceWorker.controller?.scriptURL === new URL('pip-film-worker.js', document.baseURI).href
  }
  function stopVideo(){
    ++generation
    if(fetchFilm) fetchFilm.abort()
    video.onerror = null
    video.pause()
    video.removeAttribute('src')
    video.load()
    if(temporary) URL.revokeObjectURL(temporary)
    temporary = null
    feedback.textContent = ''
  }
  function startVideo(id){
    const token = ++generation
    const length = sizes[id]
    function play(url){
      if(token !== generation) return
      video.src = url
      video.play().catch(()=>{})
    }
    async function joinedVideo(){
      if(token !== generation) return
      video.onerror = () => {feedback.textContent = 'This film could not be played. Please reopen it to try again.'}
      fetchFilm = new AbortController()
      const signal = fetchFilm.signal
      feedback.textContent='Loading film…'
      try {
        let completed = 0
        const parts = await Promise.all(Array.from({length:Math.ceil(length/10900000)},async (_,n)=>{
          const part = await fetch('films/parts/'+id+'.'+String(n).padStart(2,'0'),{signal})
          if(!part.ok) throw new Error('Unavailable film')
          const bytes = await part.arrayBuffer()
          if(bytes.byteLength !== Math.min(10900000,length-n*10900000)) throw new Error('Incomplete film')
          completed += bytes.byteLength
          if (generation === token) feedback.textContent = 'Loading film… '+Math.round(completed*100/length)+'%'
          return bytes
        }))
        if(generation !== token) return
        feedback.textContent = ''
        temporary = URL.createObjectURL(new Blob(parts,{type:'video/mp4'}))
        play(temporary)
      } catch(err) {
        if(generation === token) feedback.textContent='The film could not load. Please check your connection and reopen it.'
      }
    }
    if(!length || streaming() || location.protocol==='file:') {
      video.onerror = length ? joinedVideo : () => { feedback.textContent = 'Please reopen this film to try again.' }
      play('films/'+id+'.mp4')
    } else joinedVideo()
  }

  all('[data-film]').forEach(button => button.onclick = event => {
    event.preventDefault()
    certificates(false)
    const id = button.dataset.film, article = document.getElementById('film'+id)
    $('#filmTitle').textContent = article.querySelector('h3').textContent
    player.querySelector('p').textContent = article.querySelector('p').textContent
    const thumbnail=article.querySelector('img')
    video.poster = thumbnail.currentSrc || thumbnail.src
    player.showModal()
    schedule()
    startVideo(id)
  })
  $('.close').onclick = () => player.close()
  player.onclose = () => { stopVideo(); schedule() }
  const tabs = all('.map button')
  tabs.forEach(button => button.onclick = () => {
    tabs.forEach(tab => tab.setAttribute('aria-pressed',tab===button))
    $('#focus h3').textContent = button.textContent
    $('#focus p').textContent = button.dataset.copy
    $('#focus a').href = button.dataset.link
    $('#focus a').textContent = 'Explore '+button.textContent+' ↗'
  })
  const old = location.hash.slice(1)
  if(['evalModal','joinModal','mission','criteria','notices-apps','library','approvals','our-cabinet','white-cane','our-visits','internship-work','ministers-remarks','special-events','other-applications'].includes(old)) location.replace('program.html#'+old)
}
