/**
 * CSI Wesley Church Palliwada — Christmas Celebration 2026
 * Registration Popup Controller (Matches the working Feedback Google Apps Script architecture)
 * Sends type="registration" via URLSearchParams POST (mode: 'cors') with retry & duplicate protection.
 */

(function () {
  'use strict';

  var GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxjznCHfJMBRZzRNi41UZVPUJyX3qrH45llen3PNluVEzValH8R9P5d8aZcnmGTJgyNIw/exec';

  /* ---------- Pinevale liquid-edge spline math (exact port of liquidEdge.ts) ---------- */
  var EDGE_K = 213;
  var EDGE_TRAVEL = EDGE_K - 100; // 113: form -> registered swapped side
  var EDGE_SEGMENTS = [
    [[44, 0], [49, 12], [46, 34], [45, 55]],
    [[45, 55], [44, 74], [47, 88], [45, 100]]
  ];

  function bez(a, b, c, d, t) {
    var u = 1 - t;
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  }

  var EDGE_SAMPLES = (function () {
    var out = [];
    for (var s = 0; s < EDGE_SEGMENTS.length; s++) {
      var seg = EDGE_SEGMENTS[s];
      for (var i = 0; i < 48; i++) {
        var t = i / 48;
        out.push([bez(seg[0][0], seg[1][0], seg[2][0], seg[3][0], t), bez(seg[0][1], seg[1][1], seg[2][1], seg[3][1], t)]);
      }
    }
    out.push([45, 100]);
    return out;
  })();

  function edgeX(y) {
    var yy = Math.min(100, Math.max(0, y));
    for (var i = 1; i < EDGE_SAMPLES.length; i++) {
      var x1 = EDGE_SAMPLES[i][0], y1 = EDGE_SAMPLES[i][1];
      if (y1 >= yy) {
        var x0 = EDGE_SAMPLES[i - 1][0], y0 = EDGE_SAMPLES[i - 1][1];
        return y1 === y0 ? x1 : x0 + ((x1 - x0) * (yy - y0)) / (y1 - y0);
      }
    }
    return EDGE_SAMPLES[EDGE_SAMPLES.length - 1][0];
  }

  var EDGE_ROWS = [];
  var EDGE_BASE = [];
  for (var ri = 0; ri < 12; ri++) {
    var ry = -10 + (ri * 120) / 11;
    EDGE_ROWS.push(ry);
    EDGE_BASE.push(edgeX(ry));
  }

  function splinePath(pts) {
    var d = '';
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i];
      var p1 = pts[i];
      var p2 = pts[i + 1];
      var p3 = pts[i + 2] || p2;
      var c1x = p1[0] + (p2[0] - p0[0]) / 6;
      var c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6;
      var c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ' C' + c1x.toFixed(2) + ' ' + c1y.toFixed(2) + ' ' + c2x.toFixed(2) + ' ' + c2y.toFixed(2) + ' ' + p2[0].toFixed(2) + ' ' + p2[1].toFixed(2);
    }
    return d;
  }

  function panelPath(T) {
    var left = [];
    var right = [];
    for (var i = 0; i < EDGE_ROWS.length; i++) {
      var y = EDGE_ROWS[i];
      left.push([EDGE_BASE[i] - T[i], y]);
      right.push([EDGE_K - EDGE_BASE[i] - T[i], y]);
    }
    right.reverse();
    return 'M' + left[0][0].toFixed(2) + ' ' + left[0][1].toFixed(2) + splinePath(left) +
      ' L' + right[0][0].toFixed(2) + ' ' + right[0][1].toFixed(2) + splinePath(right) + ' Z';
  }

  function restPath(travel) {
    return panelPath(EDGE_ROWS.map(function () { return travel; }));
  }

  function rowOffsets() {
    var a = Math.random() * Math.PI * 2;
    var b = Math.random() * Math.PI * 2;
    var raw = EDGE_ROWS.map(function (_, i) {
      return 0.65 * Math.sin(a + i * 0.62) + 0.35 * Math.sin(b + i * 1.45);
    });
    var lo = Math.min.apply(null, raw);
    var hi = Math.max.apply(null, raw);
    return raw.map(function (v) { return hi === lo ? 0.5 : (v - lo) / (hi - lo); });
  }

  function easeInOutQuad(p) {
    return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  }

  function createSubmissionId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return 'sub-' + window.crypto.randomUUID();
    }
    return 'sub-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function normalizeIndianMobile(raw) {
    var digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.indexOf('91') === 0) {
      digits = digits.slice(2);
    } else if (digits.length === 11 && digits.indexOf('0') === 0) {
      digits = digits.slice(1);
    }
    return digits;
  }

  function shakeElement(el) {
    if (!el) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.remove('pv-shake');
    void el.offsetWidth;
    el.classList.add('pv-shake');
  }

  function initParallax(card) {
    if (!card) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var layers = card.querySelectorAll('.pv-depth[data-depth]');
    if (!layers.length) return;

    var rafId = null;
    var targetX = 0;
    var targetY = 0;

    function applyParallax() {
      rafId = null;
      layers.forEach(function (layer) {
        var depth = Number(layer.getAttribute('data-depth')) || 10;
        var tx = (targetX * depth).toFixed(2);
        var ty = (targetY * depth).toFixed(2);
        layer.style.transform = 'translate3d(' + tx + 'px, ' + ty + 'px, 0)';
      });
    }

    card.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var rect = card.getBoundingClientRect();
      targetX = (e.clientX - rect.left) / rect.width - 0.5;
      targetY = (e.clientY - rect.top) / rect.height - 0.5;
      if (!rafId) rafId = window.requestAnimationFrame(applyParallax);
    });

    card.addEventListener('pointerleave', function () {
      targetX = 0;
      targetY = 0;
      if (!rafId) rafId = window.requestAnimationFrame(applyParallax);
    });
  }

  function setFieldError(fieldKey, message) {
    var wrapper = document.querySelector('[data-pv-field="' + fieldKey + '"]');
    var errEl = document.getElementById('pv-err-' + fieldKey);
    var input = wrapper ? wrapper.querySelector('input, textarea') : null;

    if (wrapper) {
      if (message) wrapper.classList.add('pv-field--err');
      else wrapper.classList.remove('pv-field--err');
    }
    if (input) {
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
    }
    if (errEl) {
      errEl.textContent = message || '';
    }
    if (message && wrapper) {
      shakeElement(wrapper);
    }
  }

  function clearAllErrors() {
    ['fullName', 'mobile', 'email', 'location', 'attendees', 'notes'].forEach(function (key) {
      setFieldError(key, '');
    });
    var alertBox = document.getElementById('registration-error-message');
    if (alertBox) alertBox.classList.add('d-none');
  }

  document.addEventListener('DOMContentLoaded', function () {
    var modal = document.getElementById('registration-modal');
    var card = document.getElementById('pv-registration-card');
    var form = document.getElementById('christmas-registration-form');
    if (!form) return;

    initParallax(card);

    var nameInput = document.getElementById('reg-full-name');
    var mobileInput = document.getElementById('reg-mobile');
    var emailInput = document.getElementById('reg-email');
    var locationInput = document.getElementById('reg-location');
    var attendeesInput = document.getElementById('reg-attendees');
    var notesInput = document.getElementById('reg-notes');

    var submitBtn = document.getElementById('registration-submit-btn');
    var submitLabel = submitBtn ? submitBtn.querySelector('.pv-btn__label') : null;
    var originalLabel = submitLabel ? submitLabel.textContent : 'Register Now';

    var formView = document.getElementById('pv-reg-form-view');
    var successView = document.getElementById('registration-success-message');
    var errorAlert = document.getElementById('registration-error-message');
    var errorText = document.getElementById('registration-error-text');
    var regAnotherBtn = document.getElementById('pv-register-another-btn');
    var closeBtn = document.getElementById('pv-modal-close-btn');
    var widePanelPath = document.getElementById('pv-wide-panel-path');
    var swapOverlayPath = document.getElementById('pv-swap-overlay-path');
    var lastFocusedEl = null;
    var isSwapping = false;

    if (widePanelPath) {
      widePanelPath.setAttribute('d', restPath(0));
    }

    function playLiquidSwap(toSuccess, onAfter) {
      var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var isWide = window.innerWidth >= 901;

      function applyLayout() {
        if (toSuccess) {
          if (card) card.classList.add('is-reg');
          if (formView) formView.classList.add('d-none');
          if (successView) {
            successView.classList.remove('d-none');
            successView.classList.remove('is-shown');
            void successView.offsetWidth;
            successView.classList.add('is-shown');
          }
          if (widePanelPath) widePanelPath.setAttribute('d', restPath(EDGE_TRAVEL));
        } else {
          if (card) card.classList.remove('is-reg');
          if (successView) {
            successView.classList.remove('is-shown');
            successView.classList.add('d-none');
          }
          if (formView) formView.classList.remove('d-none');
          if (widePanelPath) widePanelPath.setAttribute('d', restPath(0));
        }
      }

      if (!card || !swapOverlayPath || prefersReduced || !isWide) {
        applyLayout();
        if (typeof onAfter === 'function') onAfter();
        return;
      }

      if (isSwapping) return;
      isSwapping = true;

      var from = toSuccess ? 0 : EDGE_TRAVEL;
      var to = toSuccess ? EDGE_TRAVEL : 0;
      var SWEEP_MS = 1350;
      var SPREAD_MS = 320;
      var runMs = SWEEP_MS - SPREAD_MS;
      var offsets = rowOffsets().map(function (o) { return o * SPREAD_MS; });
      var switched = false;
      var startTime = null;

      swapOverlayPath.setAttribute('d', restPath(from));
      card.classList.add('is-swapping', 'is-leaving');
      card.classList.remove('is-entering');

      function frame(now) {
        if (!startTime) startTime = now;
        var elapsed = now - startTime;
        var T = new Array(EDGE_ROWS.length);
        for (var i = 0; i < EDGE_ROWS.length; i++) {
          var p = Math.min(1, Math.max(0, (elapsed - offsets[i]) / runMs));
          T[i] = from + (to - from) * easeInOutQuad(p);
        }
        swapOverlayPath.setAttribute('d', panelPath(T));

        if (!switched && elapsed >= SWEEP_MS * 0.5) {
          switched = true;
          applyLayout();
          card.classList.remove('is-leaving');
          card.classList.add('is-entering');
        }

        if (elapsed < SWEEP_MS) {
          window.requestAnimationFrame(frame);
        } else {
          swapOverlayPath.setAttribute('d', restPath(to));
          card.classList.remove('is-swapping', 'is-leaving');
          isSwapping = false;
          setTimeout(function () {
            if (card) card.classList.remove('is-entering');
          }, 760);
          if (typeof onAfter === 'function') onAfter();
        }
      }

      window.requestAnimationFrame(frame);
    }

    function getFocusableElements(container) {
      if (!container) return [];
      return Array.prototype.slice.call(
        container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter(function (el) {
        return el.offsetParent !== null;
      });
    }

    function openRegistrationModal(triggerEl) {
      if (!modal) return;
      lastFocusedEl = triggerEl || document.activeElement;
      clearAllErrors();
      if (successView && !successView.classList.contains('d-none')) {
        if (card) {
          card.classList.remove('is-reg', 'is-swapping', 'is-leaving', 'is-entering');
        }
        successView.classList.remove('is-shown');
        successView.classList.add('d-none');
        if (formView) formView.classList.remove('d-none');
        if (widePanelPath) widePanelPath.setAttribute('d', restPath(0));
        form.reset();
        if (attendeesInput) attendeesInput.value = '1';
        currentSubmissionId = createSubmissionId();
      }
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      document.documentElement.classList.add('pv-modal-open');
      document.body.classList.add('pv-modal-open');
      setTimeout(function () {
        if (nameInput && formView && !formView.classList.contains('d-none')) {
          nameInput.focus({ preventScroll: true });
        } else if (closeBtn) {
          closeBtn.focus({ preventScroll: true });
        }
      }, 100);
    }

    function closeRegistrationModal() {
      if (!modal) return;
      clearAllErrors();
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
      document.documentElement.classList.remove('pv-modal-open');
      document.body.classList.remove('pv-modal-open');
      if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
        lastFocusedEl.focus({ preventScroll: true });
      }
      if (window.location.hash === '#registration' && history && history.replaceState) {
        history.replaceState(null, '', window.location.pathname + window.location.search + '#top');
      }
    }

    window.wcpOpenRegistrationModal = openRegistrationModal;

    document.querySelectorAll('[data-open-registration]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        openRegistrationModal(this);
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener('click', closeRegistrationModal);
    }
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeRegistrationModal();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (!modal || !modal.classList.contains('is-open')) return;
      if (e.key === 'Escape') {
        closeRegistrationModal();
        return;
      }
      if (e.key === 'Tab') {
        var focusable = getFocusableElements(modal);
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    // Open registration popup immediately on initial visit (replaces the 3-second intro)
    openRegistrationModal(null);

    var isSubmitting = false;
    var currentSubmissionId = createSubmissionId();

    function showBannerError(msg) {
      if (errorText) errorText.textContent = msg;
      if (errorAlert) {
        errorAlert.classList.remove('d-none');
        errorAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    // Clear individual field errors as user types
    [
      { el: nameInput, key: 'fullName' },
      { el: mobileInput, key: 'mobile' },
      { el: emailInput, key: 'email' },
      { el: locationInput, key: 'location' },
      { el: attendeesInput, key: 'attendees' }
    ].forEach(function (pair) {
      if (!pair.el) return;
      pair.el.addEventListener('input', function () {
        setFieldError(pair.key, '');
      });
    });

    if (regAnotherBtn) {
      regAnotherBtn.addEventListener('click', function () {
        clearAllErrors();
        form.reset();
        if (attendeesInput) attendeesInput.value = '1';
        currentSubmissionId = createSubmissionId();
        playLiquidSwap(false, function () {
          if (nameInput) nameInput.focus({ preventScroll: true });
        });
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (isSubmitting) return;

      clearAllErrors();

      var fullName = (nameInput ? nameInput.value : '').trim();
      var mobile = normalizeIndianMobile(mobileInput ? mobileInput.value : '');
      var email = (emailInput ? emailInput.value : '').trim();
      var location = (locationInput ? locationInput.value : '').trim();
      var attendees = parseInt(attendeesInput ? attendeesInput.value : '1', 10);
      var notes = (notesInput ? notesInput.value : '').trim();

      var firstInvalid = null;

      if (!fullName) {
        setFieldError('fullName', 'Enter your full name.');
        firstInvalid = firstInvalid || nameInput;
      }
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        setFieldError('mobile', 'Enter a valid 10-digit mobile number.');
        firstInvalid = firstInvalid || mobileInput;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFieldError('email', 'Enter a valid email address.');
        firstInvalid = firstInvalid || emailInput;
      }
      if (!location) {
        setFieldError('location', 'Enter your church or location.');
        firstInvalid = firstInvalid || locationInput;
      }
      if (isNaN(attendees) || attendees < 1 || attendees > 100) {
        setFieldError('attendees', 'Enter 1–100.');
        firstInvalid = firstInvalid || attendeesInput;
      }

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      isSubmitting = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.classList.add('pv-btn--busy');
      }
      if (submitLabel) submitLabel.textContent = 'Submitting…';

      var now = new Date();
      var timestamp = now.getFullYear() + '-' +
        String(now.getMonth() + 1).padStart(2, '0') + '-' +
        String(now.getDate()).padStart(2, '0') + ' ' +
        String(now.getHours()).padStart(2, '0') + ':' +
        String(now.getMinutes()).padStart(2, '0') + ':' +
        String(now.getSeconds()).padStart(2, '0');

      var params = new URLSearchParams();
      params.append('type', 'registration');
      params.append('submissionId', currentSubmissionId);
      params.append('Submission ID', currentSubmissionId);
      params.append('timestamp', timestamp);
      params.append('Timestamp', timestamp);
      params.append('fullName', fullName);
      params.append('Full Name', fullName);
      params.append('mobile', mobile);
      params.append('Mobile Number', mobile);
      params.append('email', email);
      params.append('Email ID', email);
      params.append('location', location);
      params.append('Church / Location', location);
      params.append('attendees', String(attendees));
      params.append('Attendee Count', String(attendees));
      params.append('notes', notes);
      params.append('Notes', notes);

      function postRegistrationWithRetry(attempt) {
        var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timeoutId = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;

        var fetchOpts = {
          method: 'POST',
          mode: 'cors',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
          },
          body: params.toString()
        };
        if (controller) fetchOpts.signal = controller.signal;

        return fetch(GOOGLE_APPS_SCRIPT_URL, fetchOpts)
          .then(function (res) {
            if (timeoutId) clearTimeout(timeoutId);
            if (res.status === 429 || res.status >= 500) {
              var retryErr = new Error('Server busy (HTTP ' + res.status + ')');
              retryErr.retryable = true;
              throw retryErr;
            }
            if (!res.ok) {
              throw new Error('Unable to complete registration (HTTP ' + res.status + ').');
            }
            return res.text();
          })
          .catch(function (err) {
            if (timeoutId) clearTimeout(timeoutId);
            var isTimeoutOrNetwork = err && (err.name === 'AbortError' || err instanceof TypeError || err.retryable);
            if (isTimeoutOrNetwork && attempt < 2) {
              var jitterMs = 600 + Math.floor(Math.random() * 800) + attempt * 500;
              return new Promise(function (resolve) {
                setTimeout(function () {
                  resolve(postRegistrationWithRetry(attempt + 1));
                }, jitterMs);
              });
            }
            throw err;
          });
      }

      postRegistrationWithRetry(0)
        .then(function (text) {
          var trimmed = (text || '').trim();
          if (trimmed === 'Success') {
            if (errorAlert) errorAlert.classList.add('d-none');
            form.reset();
            if (attendeesInput) attendeesInput.value = '1';
            currentSubmissionId = createSubmissionId();
            playLiquidSwap(true, function () {
              if (regAnotherBtn) regAnotherBtn.focus({ preventScroll: true });
            });
          } else {
            throw new Error(trimmed || 'Unable to save registration right now. Please try again.');
          }
        })
        .catch(function (err) {
          var msg = (err && err.name === 'AbortError')
            ? 'Request timed out. Please check your connection and try again.'
            : ((err && err.message) || 'Unable to save registration right now. Please try again.');
          showBannerError(msg);
        })
        .finally(function () {
          isSubmitting = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.classList.remove('pv-btn--busy');
          }
          if (submitLabel) submitLabel.textContent = originalLabel;
        });
    });
  });
})();
