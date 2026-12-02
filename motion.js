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

  let activeVideo = null;
  let videoObserver = null;
  let videoVisible = false;
  let mounted = false;

  function syncVideo() {
    if (!activeVideo) return;
    if (videoVisible && !document.hidden && !preference.matches) activeVideo.play().catch(() => {});
    else activeVideo.pause();
  }

  function mountVideo(root) {
    const video = root.querySelector('#hero-video');
    if (activeVideo === video) return;
    videoObserver?.disconnect();
    activeVideo?.pause();
    activeVideo = video;
    if (!video) return;
    video.muted = true;
    videoVisible = !('IntersectionObserver' in window);
    if (videoVisible) syncVideo();
    else {
      videoObserver = new IntersectionObserver(([entry]) => {
        if (entry?.target !== activeVideo) return;
        videoVisible = entry.isIntersecting;
        syncVideo();
      }, {threshold:.1});
      videoObserver.observe(video);
    }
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
    if (preference.matches) for (const target of pending) reveal(target);
    syncVideo();
  });

  window.valtorinoMotion = {mount, observe, photo, pulse};
})();
