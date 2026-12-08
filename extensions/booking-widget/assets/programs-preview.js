/**
 * Vigour Massage Studio — Programs: preview video modal and package price.
 * Only the free preview carries a video ID; locked exercises have none and open nothing.
 */
(function() {
  'use strict';

  function initPrograms(section) {
    const modal = section.querySelector('.vm-video-modal');
    const closeBtn = section.querySelector('.vm-video-modal-close');
    const iframe = section.querySelector('.vm-video-iframe');
    let lastTrigger = null;

    function openModal(videoId, trigger) {
      lastTrigger = trigger;
      iframe.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(videoId) + '?autoplay=1&rel=0';
      modal.classList.add('active');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      if (closeBtn) closeBtn.focus();
    }

    function closeModal() {
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
      iframe.src = '';
      document.body.style.overflow = '';
      if (lastTrigger) lastTrigger.focus();
    }

    if (modal && iframe) {
      section.querySelectorAll('.vm-open-video-btn[data-video-id]').forEach(function(trigger) {
        trigger.addEventListener('click', function(e) {
          e.preventDefault();
          if (this.dataset.videoId) openModal(this.dataset.videoId, this);
        });
      });
      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      modal.addEventListener('click', function(e) {
        if (e.target === modal) closeModal();
      });
      document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && modal.classList.contains('active')) closeModal();
      });
    }

    // The big price follows the chosen package (copied from that package's own price)
    section.querySelectorAll('.vm-prog-buy').forEach(function(form) {
      const price = form.querySelector('.vm-prog-price');
      form.addEventListener('change', function(e) {
        const tierPrice = e.target.name === 'id' && e.target.closest('.vm-prog-tier')?.querySelector('.vm-prog-tp');
        if (price && tierPrice) price.textContent = tierPrice.textContent.trim();
      });
    });
  }

  function init() {
    document.querySelectorAll('.vm-programs-section').forEach(initPrograms);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
