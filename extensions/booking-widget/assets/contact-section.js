(function() {
  'use strict';

  function initOpenStatus() {
    const pills = document.querySelectorAll('.vm-open-now-pill');
    if (!pills.length) return;

    function studioNow() {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Skopje',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      }).formatToParts(new Date());

      const values = {};
      parts.forEach(part => {
        values[part.type] = part.value;
      });
      return {
        weekday: values.weekday,
        minutes: (Number(values.hour) * 60) + Number(values.minute)
      };
    }

    function update() {
      const now = studioNow();
      const isOpen = now.weekday !== 'Sun' &&
        ((now.weekday === 'Sat' && now.minutes >= 600 && now.minutes < 960) ||
         (now.weekday !== 'Sat' && now.minutes >= 540 && now.minutes < 1260));

      pills.forEach(pill => {
        pill.textContent = isOpen ? pill.dataset.openLabel : pill.dataset.closedLabel;
        pill.classList.toggle('is-open', isOpen);
      });
    }

    update();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initOpenStatus);
  } else {
    initOpenStatus();
  }
})();
