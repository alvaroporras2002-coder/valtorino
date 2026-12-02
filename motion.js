(() => {
  'use strict';

  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pending = new Set();
  const recipes = [
    ['.lookbook-grid figcaption', 'caption'],
    ['.section-head', 'heading'],
    ['.filters', 'filters'],
    ['.result-bar', 'result'],
    ['.card', 'card'],
    ['.story-split > img, .editorial-lead > img', 'editorial-photo'],
    ['.story-copy, .editorial-copy', 'editorial-copy'],
    ['.editorial-chapter', 'chapter'],
    ['.club-drive, .garage-preview', 'club'],
    ['.news > img', 'news-photo'],
    ['.news-entry', 'news-item'],
    ['.policy h2, .policy table', 'policy'],
    ['.order-box', 'summary'],
    ['.footer-inner > div', 'footer']
  ];

  const revealObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      reveal(target);
    }
  }, {rootMargin: '0px 0px -20px 0px', threshold: .08}) : null;

  function reveal(target) {
    target.dataset.revealed = '';
    revealObserver?.unobserve(target);
    pending.delete(target);
  }

  function observe(root) {
    if (!root || preference.matches || !revealObserver) return;
    for (const target of pending) {
      if (!target.isConnected) {
        revealObserver.unobserve(target);
        pending.delete(target);
      }
    }
    for (const [selector, recipe] of recipes) {
      root.querySelectorAll(selector).forEach((target, index) => {
        if (target.hasAttribute('data-reveal')) return;
        target.dataset.reveal = recipe;
        target.style.setProperty('--reveal-delay', `${(index % 4) * 48}ms`);
        pending.add(target);
        revealObserver.observe(target);
      });
    }
  }

  let video = null;
  let control = null;
  let userWantsPlay = null;
  let mediaVisible = true;
  let mediaObserver = null;
  let mounted = false;

  function updateControl() {
    if (!video || !control) return;
    control.textContent = video.paused ? control.dataset.play : control.dataset.pause;
  }

  function syncVideo() {
    if (!video) return;
    const allow = userWantsPlay ?? !preference.matches;
    if (allow && mediaVisible && !document.hidden) {
      const requested = video;
      requested.play()?.catch(() => {
        if (video === requested) updateControl();
      });
    } else {
      video.pause();
    }
    updateControl();
  }

  function mountVideo(root) {
    mediaObserver?.disconnect();
    video?.pause();
    video = root.querySelector('#hero-video');
    control = root.querySelector('#hero-video-toggle');
    mediaVisible = true;
    if (!video || !control) return;

    video.muted = true;
    video.addEventListener('play', updateControl);
    video.addEventListener('pause', updateControl);
    const currentVideo = video;
    video.addEventListener('error', () => { if (video === currentVideo) control.hidden = true; }, {once:true});
    control.hidden = false;
    control.addEventListener('click', () => {
      userWantsPlay = video.paused;
      syncVideo();
    });
    if ('IntersectionObserver' in window) {
      mediaObserver = new IntersectionObserver(entries => {
        if (entries[0]?.target !== video) return;
        mediaVisible = entries[0].isIntersecting;
        syncVideo();
      }, {threshold:.1});
      mediaObserver.observe(video);
    }
    syncVideo();
  }

  function mount(root, footer, navigation) {
    root.classList.toggle('is-arriving', !mounted || navigation);
    mounted = true;
    observe(root);
    observe(footer);
    mountVideo(root);
  }

  function photo(element) {
    if (preference.matches || !element?.animate) return;
    element.getAnimations().forEach(animation => animation.cancel());
    element.animate([
      {opacity:.44, transform:'scale(.986)'},
      {opacity:1, transform:'scale(1)'}
    ], {duration:350, easing:'cubic-bezier(.2,.7,.2,1)'});
  }

  function pulse(element) {
    if (preference.matches || !element?.animate) return;
    element.getAnimations().forEach(animation => animation.cancel());
    element.animate([
      {transform:'scale(1)'},
      {transform:'scale(1.08)', offset:.45},
      {transform:'scale(1)'}
    ], {duration:280, easing:'ease-out'});
  }

  document.addEventListener('visibilitychange', syncVideo);
  preference.addEventListener?.('change', () => {
    if (preference.matches) {
      for (const target of pending) reveal(target);
      userWantsPlay = null;
    }
    syncVideo();
  });

  window.valtorinoMotion = {mount, observe, photo, pulse};
})();
