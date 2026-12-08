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
        day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(values.weekday),
        minutes: (Number(values.hour) * 60) + Number(values.minute)
      };
    }

    const toMinutes = (time) => {
      const [h, m] = String(time).split(':').map(Number);
      return (h * 60) + m;
    };

    // Hours come from the app's "Работно време" page: { days: [7] }, 0 = Sunday, null = closed
    function update() {
      const now = studioNow();

      pills.forEach(pill => {
        let hours = null;
        try { hours = JSON.parse(pill.dataset.hours || 'null'); } catch (e) { hours = null; }
        const today = hours && Array.isArray(hours.days) ? hours.days[now.day] : null;
        const isOpen = !!today && now.minutes >= toMinutes(today.open) && now.minutes < toMinutes(today.close);
        pill.textContent = isOpen ? pill.dataset.openLabel : pill.dataset.closedLabel;
        pill.classList.toggle('is-open', isOpen);

        // Bold the line that holds today
        const card = pill.closest('.vm-hours-card');
        if (card) {
          card.querySelectorAll('.vm-hours-row[data-days]').forEach(row => {
            row.classList.toggle('highlight', row.dataset.days.split(',').includes(String(now.day)));
          });
        }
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
