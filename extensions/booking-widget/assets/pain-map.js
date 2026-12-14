/**
 * Vigour Massage Studio — Interactive Body Pain Map
 * Handles zone selection, SVG highlighting, recommendations & GA4 dataLayer events
 */
(function() {
  'use strict';

  // The treatment the "Book for this area" button pre-selects, by its handle in Shopify
  // (Content → Metaobjects → Vigour treatment). The booking form selects it from ?service=.
  const SERVICE_BY_ZONE = {
    neck: 'neck-shoulders',
    shoulders: 'sports-back',
    upper_back: 'sports-back',
    lower_back: 'relax-back',
    hips: 'sports-full',
    legs: 'sports-full',
    feet: 'relax-full'
  };

  // The treatments each zone recommends, by handle. The price and minutes shown are their
  // lowest - highest values, read from Shopify (the block writes them into the page).
  const SERVICES_FOR_PRICE = {
    neck: ['neck-shoulders', 'recovery-neck'],
    shoulders: ['sports-back', 'recovery-neck'],
    upper_back: ['sports-back', 'relax-full'],
    lower_back: ['relax-back', 'relax-full'],
    hips: ['sports-full'],
    legs: ['sports-full'],
    feet: ['relax-full']
  };

  // { price: "800 - 1.000 ден.", duration: "45 мин" }, or null when none of the zone's treatments is in Shopify.
  // t = { price, thousandsSeparator, minutes, services: { handle: [price, minutes] } }
  function zonePrice(handles, t) {
    const found = (handles || []).map(h => (t.services || {})[h]).filter(Boolean);
    const range = (values, format) => {
      const nums = values.filter(v => typeof v === 'number');
      if (!nums.length) return '';
      const lo = Math.min(...nums), hi = Math.max(...nums);
      return lo === hi ? format(lo) : `${format(lo)} - ${format(hi)}`;
    };
    const amount = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, t.thousandsSeparator || '.');
    const price = range(found.map(s => s[0]), amount);
    const minutes = range(found.map(s => s[1]), String);
    if (!price && !minutes) return null;
    return {
      price: price ? (t.price || '[amount]').replace('[amount]', price) : '',
      duration: minutes ? (t.minutes || '[number]').replace('[number]', minutes) : ''
    };
  }

  function initPainMap() {
    const sections = document.querySelectorAll('.vm-painmap-section');

    sections.forEach(section => {
      const container = section.querySelector('.vm-bodymap-container');
      let ZONES_DATA = {}; // zone texts for the page language, loaded from assets/pain-zones-<lang>.json
      const zonesUrl = container ? container.dataset.zonesUrl : null;
      const svgUrl = container ? container.dataset.svgUrl : null;
      let PRICES = {};
      try {
        PRICES = JSON.parse(document.getElementById('vm-painmap-data-' + section.dataset.blockId).textContent);
      } catch (e) { /* no data: the price badge and duration stay hidden */ }

      function setupSection() {
        const pills = section.querySelectorAll('.vm-zone-pill-btn');
        const svgZones = section.querySelectorAll('.vm-svg-zone, .vm-svg-pin');
      
      const zoneTagEl = section.querySelector('.vm-zone-tag-text');
      const zoneNameEl = section.querySelector('.vm-zone-name');
      const zoneCausesEl = section.querySelector('.vm-zone-causes-text');
      const recTitleEl = section.querySelector('.vm-rec-card-title');
      const recDescEl = section.querySelector('.vm-rec-card-desc');
      const recDurationEl = section.querySelector('.vm-rec-duration-text');
      const recPriceEl = section.querySelector('.vm-rec-price-text');
      const recBtn = section.querySelector('.vm-rec-book-btn');
      const exTitleEl = section.querySelector('.vm-exercise-rec-title');
      const exSubEl = section.querySelector('.vm-exercise-rec-sub');
      const programTitleEl = section.querySelector('.vm-pain-program-title');

      let currentZone = 'neck';

      function updateZone(zoneKey) {
        if (!ZONES_DATA[zoneKey]) return;
        currentZone = zoneKey;
        const data = ZONES_DATA[zoneKey];
        const servicePreselect = SERVICE_BY_ZONE[zoneKey];

        // GA4 / Retargeting dataLayer event
        if (typeof window !== 'undefined') {
          window.dataLayer = window.dataLayer || [];
          window.dataLayer.push({
            event: 'pain_zone_click',
            pain_zone_key: zoneKey,
            pain_zone_name: data.name,
            recommended_treatment: data.treatmentTitle
          });
        }

        // Update pills UI
        pills.forEach(p => {
          if (p.dataset.zone === zoneKey) {
            p.classList.add('active');
          } else {
            p.classList.remove('active');
          }
        });

        // Update SVG zones UI
        svgZones.forEach(z => {
          if (z.dataset.zone === zoneKey) {
            z.classList.add('active');
          } else {
            z.classList.remove('active');
          }
        });

        // Update content panel
        if (zoneTagEl) zoneTagEl.textContent = data.tag;
        if (zoneNameEl) zoneNameEl.textContent = data.name;
        if (zoneCausesEl) zoneCausesEl.textContent = data.causes;
        if (recTitleEl) recTitleEl.textContent = data.treatmentTitle;
        if (recDescEl) recDescEl.textContent = data.treatmentDesc;
        const zp = zonePrice(SERVICES_FOR_PRICE[zoneKey], PRICES) || { price: '', duration: '' };
        if (recDurationEl) { recDurationEl.textContent = zp.duration; recDurationEl.hidden = !zp.duration; }
        if (recPriceEl) { recPriceEl.textContent = zp.price; recPriceEl.hidden = !zp.price; }
        if (exTitleEl) exTitleEl.textContent = data.exerciseTitle;
        if (exSubEl) exSubEl.textContent = data.exerciseSub;
        if (programTitleEl) programTitleEl.textContent = data.exerciseTitle;

        if (recBtn) {
          recBtn.dataset.serviceName = servicePreselect;
          // The block writes the booking page address into the button; add the treatment to it
          if (!recBtn.dataset.baseHref) recBtn.dataset.baseHref = (recBtn.getAttribute('href') || '').split('?')[0].split('#')[0];
          recBtn.href = `${recBtn.dataset.baseHref}?service=${encodeURIComponent(servicePreselect)}&zone=${encodeURIComponent(zoneKey)}#najdo-booking-container`;
        }
      }

      // Pill click
      pills.forEach(pill => {
        pill.addEventListener('click', function() {
          const zoneKey = this.dataset.zone;
          updateZone(zoneKey);
        });
      });

      // SVG Zone click
      svgZones.forEach(zone => {
        zone.addEventListener('click', function() {
          const zoneKey = this.dataset.zone;
          updateZone(zoneKey);
        });
      });

      // Handle Book CTA click from pain map
      if (recBtn) {
        recBtn.addEventListener('click', function(e) {
          const serviceName = this.dataset.serviceName;
          const target = this.getAttribute('href').split('?')[0];

          window.dispatchEvent(new CustomEvent('vigour:select-service', {
            detail: {
              serviceName: serviceName,
              zone: currentZone
            }
          }));

          if (target && target.startsWith('#')) {
            const bookingWidget = document.querySelector(target);
            if (bookingWidget) {
              e.preventDefault();
              bookingWidget.scrollIntoView({ behavior: 'smooth', block: 'start' });

              setTimeout(() => {
                const selectEl = bookingWidget.querySelector('select[name="serviceId"]');
                if (selectEl) {
                  for (let i = 0; i < selectEl.options.length; i++) {
                    if (selectEl.options[i].dataset.key === serviceName) {
                      selectEl.selectedIndex = i;
                      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
                      break;
                    }
                  }
                }
              }, 400);
            }
          }
        });
      }

      // Initialize with default zone
      updateZone('neck');
    }

    const loadSvg = (svgUrl && container && !container.querySelector('.vm-body-svg'))
      ? fetch(svgUrl)
        .then(res => res.text())
        .then(svgText => {
          container.insertAdjacentHTML('afterbegin', svgText);
          const svgEl = container.querySelector('.vm-body-svg');
          if (svgEl && container.dataset.svgLabel) svgEl.setAttribute('aria-label', container.dataset.svgLabel);
        })
        .catch(() => {})
      : Promise.resolve();

    const loadZones = zonesUrl
      ? fetch(zonesUrl)
        .then(res => res.json())
        .then(data => { ZONES_DATA = data; })
        .catch(() => {})
      : Promise.resolve();

    Promise.all([loadSvg, loadZones]).then(setupSection);
  });
}

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPainMap);
  } else {
    initPainMap();
  }
})();
