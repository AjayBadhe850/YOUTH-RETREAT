/**
 * CSI Wesley Church Palliwada
 * Christmas Celebration 2026 — Schedule Table Loader
 * Loads and renders the 8-session table from data/schedule.json
 */

(function () {
  'use strict';

  function fetchScheduleWithRetry(attempt) {
    return fetch('data/schedule.json')
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .catch(function (err) {
        if (attempt < 2) {
          return new Promise(function (resolve) {
            setTimeout(function () {
              resolve(fetchScheduleWithRetry(attempt + 1));
            }, 450 * (attempt + 1));
          });
        }
        throw err;
      });
  }

  function loadSchedule() {
    if (window.__WCP_MAINTENANCE__) return;
    var tableBody = document.getElementById('schedule-table-body');
    if (!tableBody) return;

    fetchScheduleWithRetry(0)
      .then(function (items) {
        if (!Array.isArray(items) || items.length === 0) return;

        items.sort(function (a, b) {
          return (a.display_order || 0) - (b.display_order || 0);
        });

        renderScheduleTable(tableBody, items);

        if (window.wcpTriggerScrollReveal) {
          setTimeout(window.wcpTriggerScrollReveal, 50);
        }
      })
      .catch(function (err) {
        console.warn('Could not load data/schedule.json:', err);
        tableBody.innerHTML =
          '<tr><td colspan="3" class="text-center py-4">' +
            '<span class="text-muted me-2">Unable to load schedule.</span>' +
            '<button type="button" class="btn btn-sm btn-wcp-outline rounded-pill" id="retry-schedule-btn">Retry</button>' +
          '</td></tr>';
        var retryBtn = document.getElementById('retry-schedule-btn');
        if (retryBtn) retryBtn.addEventListener('click', loadSchedule);
      });
  }

  document.addEventListener('DOMContentLoaded', loadSchedule);

  function renderScheduleTable(tableBody, items) {
    tableBody.innerHTML = '';
    var hasAnyTime = items.some(function (it) {
      return String(it.start_time || '').trim().length > 0;
    });

    items.forEach(function (item, idx) {
      if (!item.title) return;
      var tr = document.createElement('tr');
      var orderNum = item.display_order || (idx + 1);
      var orderLabel = String(orderNum).padStart(2, '0');
      var timeText = String(item.start_time || '').trim();

      var timeCell = timeText
        ? '<span class="xmas-table-time-pill is-primary"><i class="bi bi-clock me-1" aria-hidden="true"></i>' + escapeHTML(timeText) + '</span>'
        : '<span class="small text-muted">—</span>';

      tr.innerHTML =
        '<td class="py-3 ps-3 ps-md-4 text-center"><span class="xmas-table-order-pill">' + escapeHTML(orderLabel) + '</span></td>' +
        '<td class="py-3"><div class="xmas-table-session-title">' + escapeHTML(item.title) + '</div></td>' +
        (hasAnyTime ? '<td class="py-3 pe-3 pe-md-4 text-end">' + timeCell + '</td>' : '');

      tableBody.appendChild(tr);
    });
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();
