/**
 * CSI Wesley Church Palliwada — Christmas Celebration 2026
 * Registration Popup Controller
 * - Compact two-column layout with DOB (DD-MM-YYYY), Marital Status, & dynamic Family Members
 * - Allows multiple registrations with the same mobile number/email
 * - Prevents accidental duplicate submissions using a unique Submission ID + in-flight lock
 * - Sends type="registration" via URLSearchParams POST (mode: 'cors') to unified Google Apps Script
 */

(function () {
  'use strict';

  var GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxjznCHfJMBRZzRNi41UZVPUJyX3qrH45llen3PNluVEzValH8R9P5d8aZcnmGTJgyNIw/exec';
  var MAX_FAMILY_MEMBERS = 25;
  var ALLOWED_RELATIONSHIPS = ['Husband', 'Wife', 'Son', 'Daughter', 'Other'];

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

  /* ---------- Utilities: IDs, Mobile, DOB Formatting & Validation ---------- */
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

  function formatDobDigits(rawDigits) {
    var digits = String(rawDigits || '').replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return digits.slice(0, 2) + '-' + digits.slice(2);
    return digits.slice(0, 2) + '-' + digits.slice(2, 4) + '-' + digits.slice(4);
  }

  function getTodayIstParts() {
    var now = new Date();
    // Convert current UTC epoch to IST (UTC+05:30)
    var ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    return {
      year: ist.getFullYear(),
      month: ist.getMonth() + 1,
      day: ist.getDate()
    };
  }

  function validateDob(value) {
    var str = String(value || '').trim();
    if (!str) return 'Enter date of birth (DD-MM-YYYY).';
    if (!/^\d{2}-\d{2}-\d{4}$/.test(str)) {
      return 'Use DD-MM-YYYY format.';
    }
    var parts = str.split('-');
    var day = parseInt(parts[0], 10);
    var month = parseInt(parts[1], 10);
    var year = parseInt(parts[2], 10);

    if (year < 1900) return 'Enter a valid year (1900 or later).';
    if (month < 1 || month > 12) return 'Enter a valid month (01–12).';

    var candidate = new Date(year, month - 1, day);
    if (
      candidate.getFullYear() !== year ||
      candidate.getMonth() !== month - 1 ||
      candidate.getDate() !== day
    ) {
      return 'Enter a valid calendar date.';
    }

    var today = getTodayIstParts();
    var candidateNum = year * 10000 + month * 100 + day;
    var todayNum = today.year * 10000 + today.month * 100 + today.day;
    if (candidateNum > todayNum) {
      return 'Date of birth cannot be in the future.';
    }
    return '';
  }

  function bindDobInputFormatting(input, onAfterChange) {
    if (!input) return;
    var prevValue = input.value || '';

    input.addEventListener('input', function (e) {
      var raw = String(input.value || '');
      var isDeleting = e && (e.inputType === 'deleteContentBackward' || e.inputType === 'deleteContentForward');
      var digitsOnly = raw.replace(/\D/g, '').slice(0, 8);
      var formatted;

      // Avoid fighting the user when backspacing across a hyphen
      if (isDeleting && raw.length < prevValue.length && /^\d{2}$|^\d{2}-\d{2}$/.test(raw)) {
        formatted = raw;
      } else {
        formatted = formatDobDigits(digitsOnly);
      }

      if (input.value !== formatted) {
        input.value = formatted;
      }
      prevValue = input.value;
      if (typeof onAfterChange === 'function') onAfterChange();
    });

    input.addEventListener('blur', function () {
      var digitsOnly = String(input.value || '').replace(/\D/g, '').slice(0, 8);
      if (digitsOnly.length === 8) {
        input.value = formatDobDigits(digitsOnly);
      }
      prevValue = input.value;
    });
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

  function setWrapperError(wrapper, errEl, inputEl, message) {
    if (wrapper) {
      if (message) wrapper.classList.add('pv-field--err');
      else wrapper.classList.remove('pv-field--err');
    }
    if (inputEl) {
      inputEl.setAttribute('aria-invalid', message ? 'true' : 'false');
    }
    if (errEl) {
      errEl.textContent = message || '';
    }
    if (message && wrapper) {
      shakeElement(wrapper);
    }
  }

  function setFieldError(fieldKey, message) {
    var wrapper = document.querySelector('[data-pv-field="' + fieldKey + '"]');
    var errEl = document.getElementById('pv-err-' + fieldKey);
    var input = wrapper ? wrapper.querySelector('input:not([type="radio"]), select, textarea') : null;
    setWrapperError(wrapper, errEl, input, message);
  }

  function clearAllErrors() {
    ['fullName', 'dob', 'mobile', 'email', 'location', 'maritalStatus'].forEach(function (key) {
      setFieldError(key, '');
    });
    document.querySelectorAll('#pv-family-list .pv-field').forEach(function (wrapper) {
      var errEl = wrapper.querySelector('.pv-field__err');
      var input = wrapper.querySelector('input, select');
      setWrapperError(wrapper, errEl, input, '');
    });
    var alertBox = document.getElementById('registration-error-message');
    if (alertBox) alertBox.classList.add('d-none');
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (window.__WCP_MAINTENANCE__) return;
    var modal = document.getElementById('registration-modal');
    var card = document.getElementById('pv-registration-card');
    var form = document.getElementById('christmas-registration-form');
    if (!form) return;

    initParallax(card);

    var nameInput = document.getElementById('reg-full-name');
    var dobInput = document.getElementById('reg-dob');
    var mobileInput = document.getElementById('reg-mobile');
    var emailInput = document.getElementById('reg-email');
    var locationInput = document.getElementById('reg-location');
    var marriedRadio = document.getElementById('reg-marital-married');
    var unmarriedRadio = document.getElementById('reg-marital-unmarried');
    var maritalRadios = form.querySelectorAll('input[name="maritalStatus"]');

    var familySection = document.getElementById('pv-family-section');
    var familyList = document.getElementById('pv-family-list');
    var addMemberBtn = document.getElementById('pv-add-member-btn');
    var totalAttendeesEl = document.getElementById('pv-total-attendees');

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
    var isSubmitting = false;
    var currentSubmissionId = createSubmissionId();
    var memberSeq = 0;

    if (widePanelPath) {
      widePanelPath.setAttribute('d', restPath(0));
    }

    function getSelectedMaritalStatus() {
      if (marriedRadio && marriedRadio.checked) return 'Married';
      if (unmarriedRadio && unmarriedRadio.checked) return 'Unmarried';
      return '';
    }

    function updateTotalAttendees() {
      var status = getSelectedMaritalStatus();
      var memberCount = (status === 'Married' && familyList)
        ? familyList.querySelectorAll('.pv-member-card').length
        : 0;
      var total = 1 + memberCount;
      if (totalAttendeesEl) {
        totalAttendeesEl.textContent = String(total);
      }
      if (addMemberBtn) {
        addMemberBtn.disabled = memberCount >= MAX_FAMILY_MEMBERS;
      }
      return total;
    }

    function renumberFamilyCards() {
      if (!familyList) return;
      var cards = familyList.querySelectorAll('.pv-member-card');
      cards.forEach(function (memberCard, idx) {
        var lbl = memberCard.querySelector('.pv-member-card__label');
        if (lbl) lbl.textContent = 'Family Member ' + (idx + 1);
        var rmBtn = memberCard.querySelector('.pv-remove-member-btn');
        if (rmBtn) rmBtn.setAttribute('aria-label', 'Remove family member ' + (idx + 1));
      });
    }

    function syncMaritalStatusUI() {
      var status = getSelectedMaritalStatus();
      var showFamily = status === 'Married';
      if (familySection) {
        familySection.classList.toggle('d-none', !showFamily);
        familySection.setAttribute('aria-hidden', showFamily ? 'false' : 'true');
      }
      if (!showFamily && familyList) {
        familyList.querySelectorAll('.pv-field--err').forEach(function (w) {
          var errEl = w.querySelector('.pv-field__err');
          var input = w.querySelector('input, select');
          setWrapperError(w, errEl, input, '');
        });
      }
      updateTotalAttendees();
    }

    function addFamilyMemberCard(focusNew) {
      if (!familyList) return;
      if (familyList.querySelectorAll('.pv-member-card').length >= MAX_FAMILY_MEMBERS) return;

      memberSeq += 1;
      var uid = String(memberSeq);
      var memberCard = document.createElement('div');
      memberCard.className = 'pv-member-card';
      memberCard.setAttribute('data-member-uid', uid);

      var head = document.createElement('div');
      head.className = 'pv-member-card__head';

      var labelSpan = document.createElement('span');
      labelSpan.className = 'pv-member-card__label';
      labelSpan.textContent = 'Family Member';

      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'pv-remove-member-btn';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', function () {
        if (memberCard.parentNode) memberCard.parentNode.removeChild(memberCard);
        renumberFamilyCards();
        updateTotalAttendees();
        if (addMemberBtn) addMemberBtn.focus({ preventScroll: true });
      });

      head.appendChild(labelSpan);
      head.appendChild(removeBtn);

      // Row 1: Full Name (full width)
      var nameId = 'fam-name-' + uid;
      var nameErrId = 'fam-name-err-' + uid;
      var nameField = document.createElement('div');
      nameField.className = 'pv-field';
      nameField.setAttribute('data-member-field', 'fullName');

      var nameLbl = document.createElement('label');
      nameLbl.setAttribute('for', nameId);
      nameLbl.textContent = 'Full Name';

      var nameBox = document.createElement('div');
      nameBox.className = 'pv-field__box';

      var famNameInput = document.createElement('input');
      famNameInput.type = 'text';
      famNameInput.id = nameId;
      famNameInput.maxLength = 140;
      famNameInput.placeholder = 'Enter full name';
      famNameInput.autocomplete = 'off';
      famNameInput.setAttribute('aria-describedby', nameErrId);
      famNameInput.required = true;

      var nameErr = document.createElement('p');
      nameErr.className = 'pv-field__err';
      nameErr.id = nameErrId;
      nameErr.setAttribute('role', 'alert');

      famNameInput.addEventListener('input', function () {
        setWrapperError(nameField, nameErr, famNameInput, '');
      });

      nameBox.appendChild(famNameInput);
      nameField.appendChild(nameLbl);
      nameField.appendChild(nameBox);
      nameField.appendChild(nameErr);

      // Row 2: Relationship | Date of Birth
      var row2 = document.createElement('div');
      row2.className = 'pv-grid-2';

      var relId = 'fam-rel-' + uid;
      var relErrId = 'fam-rel-err-' + uid;
      var relField = document.createElement('div');
      relField.className = 'pv-field';
      relField.setAttribute('data-member-field', 'relationship');

      var relLbl = document.createElement('label');
      relLbl.setAttribute('for', relId);
      relLbl.textContent = 'Relationship';

      var relBox = document.createElement('div');
      relBox.className = 'pv-field__box';

      var relSelect = document.createElement('select');
      relSelect.id = relId;
      relSelect.setAttribute('aria-describedby', relErrId);
      relSelect.required = true;

      var defaultOpt = document.createElement('option');
      defaultOpt.value = '';
      defaultOpt.textContent = 'Select';
      relSelect.appendChild(defaultOpt);

      ALLOWED_RELATIONSHIPS.forEach(function (rel) {
        var opt = document.createElement('option');
        opt.value = rel;
        opt.textContent = rel;
        relSelect.appendChild(opt);
      });

      var relErr = document.createElement('p');
      relErr.className = 'pv-field__err';
      relErr.id = relErrId;
      relErr.setAttribute('role', 'alert');

      relSelect.addEventListener('change', function () {
        setWrapperError(relField, relErr, relSelect, '');
      });

      relBox.appendChild(relSelect);
      relField.appendChild(relLbl);
      relField.appendChild(relBox);
      relField.appendChild(relErr);

      var dobId = 'fam-dob-' + uid;
      var dobErrId = 'fam-dob-err-' + uid;
      var dobField = document.createElement('div');
      dobField.className = 'pv-field';
      dobField.setAttribute('data-member-field', 'dob');

      var dobLbl = document.createElement('label');
      dobLbl.setAttribute('for', dobId);
      dobLbl.textContent = 'Date of Birth';

      var dobBox = document.createElement('div');
      dobBox.className = 'pv-field__box';

      var famDobInput = document.createElement('input');
      famDobInput.type = 'text';
      famDobInput.id = dobId;
      famDobInput.inputMode = 'numeric';
      famDobInput.maxLength = 10;
      famDobInput.placeholder = 'DD-MM-YYYY';
      famDobInput.autocomplete = 'off';
      famDobInput.setAttribute('aria-describedby', dobErrId);
      famDobInput.required = true;

      var famDobErr = document.createElement('p');
      famDobErr.className = 'pv-field__err';
      famDobErr.id = dobErrId;
      famDobErr.setAttribute('role', 'alert');

      bindDobInputFormatting(famDobInput, function () {
        setWrapperError(dobField, famDobErr, famDobInput, '');
      });

      dobBox.appendChild(famDobInput);
      dobField.appendChild(dobLbl);
      dobField.appendChild(dobBox);
      dobField.appendChild(famDobErr);

      row2.appendChild(relField);
      row2.appendChild(dobField);

      memberCard.appendChild(head);
      memberCard.appendChild(nameField);
      memberCard.appendChild(row2);

      familyList.appendChild(memberCard);
      renumberFamilyCards();
      updateTotalAttendees();

      if (focusNew) {
        famNameInput.focus({ preventScroll: false });
      }
    }

    function resetFormCompletely() {
      clearAllErrors();
      form.reset();
      if (familyList) familyList.innerHTML = '';
      syncMaritalStatusUI();
      currentSubmissionId = createSubmissionId();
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
        resetFormCompletely();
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

    // Wire DOB auto-hyphenation & field listeners
    bindDobInputFormatting(dobInput, function () {
      setFieldError('dob', '');
    });

    [
      { el: nameInput, key: 'fullName' },
      { el: mobileInput, key: 'mobile' },
      { el: emailInput, key: 'email' },
      { el: locationInput, key: 'location' }
    ].forEach(function (pair) {
      if (!pair.el) return;
      pair.el.addEventListener('input', function () {
        setFieldError(pair.key, '');
      });
    });

    maritalRadios.forEach(function (radio) {
      radio.addEventListener('change', function () {
        setFieldError('maritalStatus', '');
        syncMaritalStatusUI();
      });
    });

    if (addMemberBtn) {
      addMemberBtn.addEventListener('click', function () {
        if (getSelectedMaritalStatus() !== 'Married') return;
        addFamilyMemberCard(true);
      });
    }

    syncMaritalStatusUI();

    // Open registration popup immediately on initial visit (replaces the 3-second intro)
    openRegistrationModal(null);

    function showBannerError(msg) {
      if (errorText) errorText.textContent = msg;
      if (errorAlert) {
        errorAlert.classList.remove('d-none');
        errorAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    if (regAnotherBtn) {
      regAnotherBtn.addEventListener('click', function () {
        resetFormCompletely();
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
      var dob = (dobInput ? dobInput.value : '').trim();
      var mobile = normalizeIndianMobile(mobileInput ? mobileInput.value : '');
      var email = (emailInput ? emailInput.value : '').trim();
      var location = (locationInput ? locationInput.value : '').trim();
      var maritalStatus = getSelectedMaritalStatus();

      var firstInvalid = null;

      if (!fullName) {
        setFieldError('fullName', 'Enter your full name.');
        firstInvalid = firstInvalid || nameInput;
      }
      var dobErr = validateDob(dob);
      if (dobErr) {
        setFieldError('dob', dobErr);
        firstInvalid = firstInvalid || dobInput;
      }
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        setFieldError('mobile', 'Enter a valid 10-digit mobile number.');
        firstInvalid = firstInvalid || mobileInput;
      }
      if (!email) {
        setFieldError('email', 'Enter your email address.');
        firstInvalid = firstInvalid || emailInput;
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setFieldError('email', 'Enter a valid email address.');
        firstInvalid = firstInvalid || emailInput;
      }
      if (!location) {
        setFieldError('location', 'Enter village or city.');
        firstInvalid = firstInvalid || locationInput;
      }
      if (!maritalStatus) {
        setFieldError('maritalStatus', 'Select Married or Unmarried.');
        firstInvalid = firstInvalid || marriedRadio;
      }

      // Collect & validate family members ONLY when Married is selected
      var familyMembers = [];
      if (maritalStatus === 'Married' && familyList) {
        var memberCards = familyList.querySelectorAll('.pv-member-card');
        memberCards.forEach(function (mCard) {
          var nf = mCard.querySelector('[data-member-field="fullName"]');
          var nIn = nf ? nf.querySelector('input') : null;
          var nEr = nf ? nf.querySelector('.pv-field__err') : null;

          var rf = mCard.querySelector('[data-member-field="relationship"]');
          var rIn = rf ? rf.querySelector('select') : null;
          var rEr = rf ? rf.querySelector('.pv-field__err') : null;

          var df = mCard.querySelector('[data-member-field="dob"]');
          var dIn = df ? df.querySelector('input') : null;
          var dEr = df ? df.querySelector('.pv-field__err') : null;

          var mName = (nIn ? nIn.value : '').trim();
          var mRel = (rIn ? rIn.value : '').trim();
          var mDob = (dIn ? dIn.value : '').trim();

          if (!mName) {
            setWrapperError(nf, nEr, nIn, 'Enter full name.');
            firstInvalid = firstInvalid || nIn;
          }
          if (ALLOWED_RELATIONSHIPS.indexOf(mRel) === -1) {
            setWrapperError(rf, rEr, rIn, 'Select relationship.');
            firstInvalid = firstInvalid || rIn;
          }
          var mDobErr = validateDob(mDob);
          if (mDobErr) {
            setWrapperError(df, dEr, dIn, mDobErr);
            firstInvalid = firstInvalid || dIn;
          }

          familyMembers.push({
            fullName: mName,
            relationship: mRel,
            dob: mDob
          });
        });
      }

      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      var totalAttendees = 1 + (maritalStatus === 'Married' ? familyMembers.length : 0);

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
      params.append('dob', dob);
      params.append('Date of Birth', dob);
      params.append('mobile', mobile);
      params.append('Mobile Number', mobile);
      params.append('email', email);
      params.append('Email', email);
      params.append('location', location);
      params.append('Location', location);
      params.append('maritalStatus', maritalStatus);
      params.append('Marital Status', maritalStatus);
      params.append('totalAttendees', String(totalAttendees));
      params.append('Total Attendees', String(totalAttendees));
      params.append('familyMembers', JSON.stringify(maritalStatus === 'Married' ? familyMembers : []));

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
            resetFormCompletely();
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
