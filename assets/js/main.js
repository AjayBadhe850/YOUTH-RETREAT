/**
 * CSI Wesley Church Palliwada
 * Christmas Celebration 2026 — Main JavaScript
 * Handles 3-Second Scriptina Intro, Bottom Navigation, Feedback & Registration Forms, Countdown & Scroll Reveal
 */

(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    if (window.__WCP_MAINTENANCE__) return;
    // 1. Single-Page Smooth Navigation, Hash Sync & Scroll-Spy Active Pill Highlighting (Bottom Nav)
    var sectionIds = ['#top', '#schedule', '#songs', '#feedback'];
    var navAnchorLinks = document.querySelectorAll('.wcp-navbar .nav-link[href^="#"]');
    var navClickLockUntil = 0;
    var lastSyncedHash = '';

    function syncUrlHash(targetHref) {
      if (!targetHref || targetHref === lastSyncedHash) return;
      lastSyncedHash = targetHref;
      if (window.history && typeof window.history.replaceState === 'function') {
        var nextHash = targetHref === '#top' ? '' : targetHref;
        var nextUrl = window.location.pathname + window.location.search + nextHash;
        if (window.location.pathname + window.location.search + window.location.hash !== nextUrl) {
          window.history.replaceState(null, '', nextUrl);
        }
      }
    }

    function setActiveNavHref(targetHref, shouldSyncHash) {
      navAnchorLinks.forEach(function (link) {
        if (link.getAttribute('href') === targetHref) {
          link.classList.add('active');
          link.setAttribute('aria-current', 'true');
        } else {
          link.classList.remove('active');
          link.removeAttribute('aria-current');
        }
      });
      if (shouldSyncHash && sectionIds.indexOf(targetHref) !== -1) {
        syncUrlHash(targetHref);
      }
    }

    document.querySelectorAll('a[href^="#"]').forEach(function (anchor) {
      anchor.addEventListener('click', function (e) {
        if (this.hasAttribute('data-open-registration')) return;
        var href = this.getAttribute('href');
        if (!href || href === '#') return;
        var targetEl = href === '#top' ? document.body : document.querySelector(href);
        if (!targetEl) return;

        e.preventDefault();
        var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (sectionIds.indexOf(href) !== -1) {
          navClickLockUntil = prefersReduced ? 0 : Date.now() + 750;
          setActiveNavHref(href, true);
        }

        if (href === '#top') {
          window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
        } else {
          targetEl.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
        }
      });
    });

    function syncActiveNavOnScroll() {
      if (Date.now() < navClickLockUntil) return;

      var scrollY = window.scrollY || window.pageYOffset || 0;
      var viewportH = window.innerHeight || document.documentElement.clientHeight || 0;
      var docHeight = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);

      if (scrollY <= 72) {
        setActiveNavHref('#top', true);
        return;
      }

      if (viewportH + scrollY >= docHeight - 24) {
        setActiveNavHref('#feedback', true);
        return;
      }

      var navEl = document.querySelector('.wcp-navbar.xmas-bottom-nav');
      var navHeight = navEl ? navEl.getBoundingClientRect().height : 72;
      var viewTop = 0;
      var viewBottom = Math.max(120, viewportH - navHeight);

      var bestId = '#top';
      var bestOverlap = -1;

      var headerEl = document.querySelector('header');
      var scheduleEl = document.querySelector('#schedule');
      var songsEl = document.querySelector('#songs');
      var feedbackEl = document.querySelector('#feedback');

      var sectionPairs = [
        { id: '#top', el: headerEl },
        { id: '#schedule', el: scheduleEl },
        { id: '#songs', el: songsEl },
        { id: '#feedback', el: feedbackEl }
      ];

      sectionPairs.forEach(function (pair) {
        if (!pair.el) return;
        var rect = pair.el.getBoundingClientRect();
        var visibleTop = Math.max(rect.top, viewTop);
        var visibleBottom = Math.min(rect.bottom, viewBottom);
        var overlap = Math.max(0, visibleBottom - visibleTop);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestId = pair.id;
        }
      });

      setActiveNavHref(bestId, true);
    }

    // 1B. Share Invitation Button (Uses canonical production HTTPS URL)
    var PRODUCTION_SHARE_URL = 'https://youth-retreat.onrender.com/';
    var shareBtn = document.getElementById('btn-share-invitation');
    var shareToast = document.getElementById('share-invitation-toast');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        var shareUrl = PRODUCTION_SHARE_URL;
        var shareData = {
          title: 'CSI Wesley Church Palliwada — Christmas Celebration 2026',
          text: 'You are warmly invited to the Christmas Celebration 2026 at CSI Wesley Church Palliwada (25 December 2026, 9:30 AM).',
          url: shareUrl
        };

        function showCopied() {
          if (!shareToast) return;
          shareToast.classList.remove('d-none');
          setTimeout(function () {
            shareToast.classList.add('d-none');
          }, 2600);
        }

        if (navigator.share) {
          navigator.share(shareData).catch(function () {});
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareData.text + '\n' + shareUrl)
            .then(showCopied)
            .catch(showCopied);
        } else {
          showCopied();
        }
      });
    }

    syncActiveNavOnScroll();
    window.addEventListener('scroll', syncActiveNavOnScroll, { passive: true });
    window.addEventListener('resize', syncActiveNavOnScroll, { passive: true });

    // 4. Anonymous Feedback Form Handler (Connected to Google Sheets Web App)
    var feedbackForm = document.getElementById('anonymous-feedback-form');
    if (feedbackForm) {
      var GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxjznCHfJMBRZzRNi41UZVPUJyX3qrH45llen3PNluVEzValH8R9P5d8aZcnmGTJgyNIw/exec';
      var isSubmitting = false;

      feedbackForm.addEventListener('submit', function (e) {
        e.preventDefault();
        if (isSubmitting) return;

        var overallInput = document.getElementById('feedback-overall');
        var testimonyInput = document.getElementById('feedback-testimony');
        var suggestionsInput = document.getElementById('feedback-improvements');

        var FEELING_ID_META = {
          'feel-blessed': { canonical: 'Blessed & Joyful', label: 'Joyful & Blessed' },
          'feel-peaceful': { canonical: 'Peaceful & Calm', label: 'Peaceful & Hopeful' },
          'feel-inspired': { canonical: 'Inspired & Encouraged', label: 'Spiritually Uplifted' },
          'feel-thankful': { canonical: 'Spiritually Renewed', label: 'Deeply Grateful' },
          'feel-connected': { canonical: 'Closer to God', label: 'United in Fellowship' }
        };
        var FEELING_VALUE_TO_CANONICAL = {
          'Joyful & Blessed': 'Blessed & Joyful',
          'Blessed & Joyful': 'Blessed & Joyful',
          'Peaceful & Hopeful': 'Peaceful & Calm',
          'Peaceful & Calm': 'Peaceful & Calm',
          'Spiritually Uplifted': 'Inspired & Encouraged',
          'Inspired & Encouraged': 'Inspired & Encouraged',
          'Deeply Grateful': 'Spiritually Renewed',
          'Spiritually Renewed': 'Spiritually Renewed',
          'United in Fellowship': 'Closer to God',
          'Closer to God': 'Closer to God'
        };

        var overall = (overallInput ? overallInput.value : '').trim();
        var testimony = (testimonyInput ? testimonyInput.value : '').trim();
        var suggestions = (suggestionsInput ? suggestionsInput.value : '').trim();

        var selectedFeelings = [];
        var selectedUiLabels = [];
        var checkedPills = feedbackForm.querySelectorAll('input[name="feelings"]:checked');
        checkedPills.forEach(function (pill) {
          var meta = FEELING_ID_META[pill.id];
          var canonical = meta
            ? meta.canonical
            : (FEELING_VALUE_TO_CANONICAL[pill.value] || '');
          if (canonical && selectedFeelings.indexOf(canonical) === -1) {
            selectedFeelings.push(canonical);
          }
          var uiLabel = meta ? meta.label : pill.value;
          if (uiLabel && selectedUiLabels.indexOf(uiLabel) === -1) {
            selectedUiLabels.push(uiLabel);
          }
        });
        var feelingDetails = selectedUiLabels.join(', ');

        var successAlert = document.getElementById('feedback-success-message');
        var errorAlert = document.getElementById('feedback-error-message');
        var errorText = document.getElementById('feedback-error-text');

        // Hide previous messages
        if (successAlert) successAlert.classList.add('d-none');
        if (errorAlert) errorAlert.classList.add('d-none');

        // Front-end validation for required sections
        if (!overall) {
          showFormError('Please enter your Christmas Greetings & Overall Impression in Question 1.');
          if (overallInput) overallInput.focus();
          return;
        }
        if (selectedFeelings.length === 0) {
          showFormError('Please select at least one feeling in Question 2.');
          var firstFeeling = feedbackForm.querySelector('input[name="feelings"]');
          if (firstFeeling) firstFeeling.focus();
          return;
        }
        // Testimony, prayer requests, and suggestions are optional
        var testimonyToSend = testimony || '-';
        var suggestionsToSend = suggestions || '-';

        function showFormError(msg) {
          if (errorAlert) {
            if (errorText) errorText.textContent = msg;
            errorAlert.classList.remove('d-none');
            errorAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          } else {
            alert(msg);
          }
        }

        var submitBtn = document.getElementById('feedback-submit-btn');
        var originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span> Sending feedback...';
        }
        isSubmitting = true;

        // Formulate readable timestamp
        var now = new Date();
        var timestamp = now.getFullYear() + '-' +
          String(now.getMonth() + 1).padStart(2, '0') + '-' +
          String(now.getDate()).padStart(2, '0') + ' ' +
          String(now.getHours()).padStart(2, '0') + ':' +
          String(now.getMinutes()).padStart(2, '0') + ':' +
          String(now.getSeconds()).padStart(2, '0');

        // Build URLSearchParams with both lowerCamelCase and title casing
        var params = new URLSearchParams();
        params.append('type', 'feedback');
        params.append('overall', overall);
        params.append('Overall Feedback', overall);
        params.append('feelings', JSON.stringify(selectedFeelings));
        params.append('Selected Feelings', selectedFeelings.join(', '));
        params.append('feelingDetails', feelingDetails);
        params.append('Feeling Details', feelingDetails);
        params.append('testimony', testimonyToSend);
        params.append('Testimony', testimonyToSend);
        params.append('suggestions', suggestionsToSend);
        params.append('Improvement Suggestions', suggestionsToSend);
        params.append('timestamp', timestamp);
        params.append('Timestamp', timestamp);

        function postFeedbackWithRetry(attempt) {
          var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          var timeoutId = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;

          var fetchOptions = {
            method: 'POST',
            mode: 'cors',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
            },
            body: params.toString()
          };
          if (controller) fetchOptions.signal = controller.signal;

          return fetch(GOOGLE_APPS_SCRIPT_URL, fetchOptions)
            .then(function (res) {
              if (timeoutId) clearTimeout(timeoutId);
              if (res.status === 429 || res.status >= 500) {
                var retryErr = new Error('Server busy (HTTP ' + res.status + ')');
                retryErr.retryable = true;
                throw retryErr;
              }
              if (!res.ok) {
                throw new Error('Server returned HTTP ' + res.status);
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
                    resolve(postFeedbackWithRetry(attempt + 1));
                  }, jitterMs);
                });
              }
              throw err;
            });
        }

        postFeedbackWithRetry(0)
        .then(function (text) {
          var trimmed = (text || '').trim();
          if (trimmed === 'Success') {
            // Confirmed storage in Google Sheets
            if (errorAlert) errorAlert.classList.add('d-none');
            if (successAlert) {
              successAlert.classList.remove('d-none');
              successAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
            // Only reset form upon confirmed storage
            feedbackForm.reset();
            var checkboxes = feedbackForm.querySelectorAll('input[type="checkbox"]');
            checkboxes.forEach(function (chk) { chk.checked = false; });
          } else {
            // Server returned an error like "Required fields are missing" or "Invalid feelings"
            throw new Error(trimmed || 'Unexpected response from Google Apps Script');
          }
        })
        .catch(function (err) {
          console.error('Feedback submission error:', err);
          if (successAlert) successAlert.classList.add('d-none');
          var errLabel = (err && err.name === 'AbortError')
            ? 'Request timed out'
            : ((err && err.message) || 'Network error');
          showFormError('Unable to save feedback to Google Sheets (' + errLabel + '). Your responses have been kept below. Please check your connection and click Submit again.');
          // Form is intentionally NOT reset here so the visitor never loses their entered text
        })
        .finally(function () {
          isSubmitting = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnHtml;
          }
        });
      });
    }

    // 5. Event Countdown Timer (Target: 25 December 2026, 12:00 AM IST / Asia/Kolkata)
    function initCountdown() {
      var countdownExists = document.getElementById('countdown-days') || document.querySelector('[data-countdown="days"]');
      if (!countdownExists) return;

      // 25 December 2026, 12:00 AM IST (Asia/Kolkata, UTC+05:30)
      var targetDate = new Date('2026-12-25T00:00:00+05:30').getTime();
      var countdownTimerId = null;

      function updateCountdown() {
        var now = new Date().getTime();
        var diff = targetDate - now;

        if (diff <= 0) {
          setAllCountdown('00', '00', '00', '00');
          var statusEls = document.querySelectorAll('.countdown-status-text');
          statusEls.forEach(function (el) { el.textContent = 'Merry Christmas!'; });
          var endedBanner = document.getElementById('countdown-ended-banner');
          if (endedBanner) endedBanner.classList.remove('d-none');
          var timerGrid = document.getElementById('countdown-timer-grid');
          if (timerGrid) timerGrid.classList.add('d-none');
          if (countdownTimerId) {
            clearInterval(countdownTimerId);
            countdownTimerId = null;
          }
          return;
        }

        var days = Math.floor(diff / (1000 * 60 * 60 * 24));
        var hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        var minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        var seconds = Math.floor((diff % (1000 * 60)) / 1000);

        setAllCountdown(
          String(days).padStart(2, '0'),
          String(hours).padStart(2, '0'),
          String(minutes).padStart(2, '0'),
          String(seconds).padStart(2, '0')
        );
      }

      function setAllCountdown(d, h, m, s) {
        setVal('days', d);
        setVal('hours', h);
        setVal('minutes', m);
        setVal('seconds', s);
      }

      function setVal(type, val) {
        var idEl = document.getElementById('countdown-' + type);
        if (idEl) idEl.textContent = val;
        var dataEls = document.querySelectorAll('[data-countdown="' + type + '"]');
        dataEls.forEach(function (el) {
          el.textContent = val;
        });
      }

      updateCountdown();
      if (targetDate - new Date().getTime() > 0) {
        countdownTimerId = setInterval(updateCountdown, 1000);
      }
    }

    initCountdown();

    // 6. Scroll Reveal Motion Controller (Intersection Observer)
    var revealObserver = null;

    function initScrollReveal() {
      var prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var targets = document.querySelectorAll('.reveal-on-scroll, .wcp-card, .hero-verse-box');

      if (prefersReducedMotion || !('IntersectionObserver' in window)) {
        targets.forEach(function (el) {
          el.classList.add('revealed');
        });
        return;
      }

      if (!revealObserver) {
        revealObserver = new IntersectionObserver(function (entries, obs) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('revealed');
              obs.unobserve(entry.target);
            }
          });
        }, {
          threshold: 0.08,
          rootMargin: '0px 0px -30px 0px'
        });
      }

      targets.forEach(function (el) {
        if (el.classList.contains('revealed') || el.getAttribute('data-reveal-bound') === '1') {
          return;
        }
        el.setAttribute('data-reveal-bound', '1');
        if (!el.classList.contains('reveal-on-scroll')) {
          el.classList.add('reveal-on-scroll');
        }
        revealObserver.observe(el);
      });
    }

    window.wcpTriggerScrollReveal = initScrollReveal;
    initScrollReveal();

    // 7. Kinetic Typography Choreography for Main Hero ("MERRY CHRISTMAS 2026")
    var prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function initHeroTypography() {
      var heroShowcase = document.getElementById('xmas-hero-showcase');
      var heroSvg = document.getElementById('xmas-hero-title-svg');
      if (!heroShowcase && !heroSvg) return function () {};

      var triggered = false;
      function playAnimation() {
        triggered = true;
        var runSequence = function () {
          if (heroShowcase) heroShowcase.classList.remove('is-lit');
          if (heroSvg) heroSvg.classList.remove('is-lit');

          requestAnimationFrame(function () {
            if (heroShowcase) void heroShowcase.offsetWidth;
            if (heroShowcase) heroShowcase.classList.add('is-lit');
            if (heroSvg) heroSvg.classList.add('is-lit');
          });
        };

        if (document.fonts && typeof document.fonts.load === 'function') {
          Promise.race([
            document.fonts.load('400 52px "Great Vibes"'),
            new Promise(function (resolve) { setTimeout(resolve, 180); })
          ]).then(runSequence).catch(runSequence);
        } else {
          runSequence();
        }
      }

      if (prefersReducedMotion) {
        if (heroShowcase) heroShowcase.classList.add('is-lit');
        if (heroSvg) heroSvg.classList.add('is-lit');
        return playAnimation;
      }

      if (heroShowcase) {
        heroShowcase.classList.add('xmas-hero-armed');
        heroShowcase.addEventListener('click', playAnimation);
        heroShowcase.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            playAnimation();
          }
        });
      }

      // Safety net so hero typography is never left hidden if intro timer skips
      setTimeout(function () {
        if (!triggered) playAnimation();
      }, 3600);

      return playAnimation;
    }

    var replayHeroTypography = initHeroTypography();

    // 8. 3-Second Handwritten Scriptina Intro Overlay ("Merry Christmas")
    function initThreeSecondIntro() {
      var intro = document.getElementById('xmas-scriptina-intro');
      var wrap = document.getElementById('xmas-scriptina-greeting');
      if (!intro || !wrap) {
        document.body.classList.remove('xmas-intro-active');
        replayHeroTypography();
        return;
      }

      var maskStrokes = Array.prototype.slice.call(wrap.querySelectorAll('.xmas-hw-mask'));
      var sparkPaths = Array.prototype.slice.call(wrap.querySelectorAll('.xmas-hw-spark'));
      var spark = document.getElementById('xmas-pen-spark');
      var rafId = null;
      var dismissTimer = null;
      var failsafeTimer = null;
      var dismissed = false;

      function onIntroKeydown(e) {
        if (!dismissed && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) {
          if (e.key === ' ') e.preventDefault();
          dismissIntro();
        }
      }

      function dismissIntro() {
        if (dismissed) return;
        dismissed = true;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (dismissTimer) {
          clearTimeout(dismissTimer);
          dismissTimer = null;
        }
        if (failsafeTimer) {
          clearTimeout(failsafeTimer);
          failsafeTimer = null;
        }
        document.removeEventListener('keydown', onIntroKeydown);
        intro.classList.add('fade-out');
        intro.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('xmas-intro-active');
        replayHeroTypography();
      }

      var skipIntroBtn = document.getElementById('xmas-skip-intro-btn');
      if (skipIntroBtn) {
        skipIntroBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          dismissIntro();
        });
      }
      intro.addEventListener('click', dismissIntro);
      document.addEventListener('keydown', onIntroKeydown);
      failsafeTimer = setTimeout(dismissIntro, 3000);

      if (!maskStrokes.length && !sparkPaths.length) {
        wrap.classList.add('is-ready');
        dismissTimer = setTimeout(dismissIntro, 2200);
        return;
      }

      function buildTimeline(paths) {
        var elapsedAcc = 0;
        return paths.map(function (path) {
          var len = path.getTotalLength();
          var duration = parseInt(path.getAttribute('data-duration'), 10) || 450;
          var pause = parseInt(path.getAttribute('data-pause'), 10) || 0;
          var startMs = elapsedAcc;
          var endMs = startMs + duration;
          elapsedAcc = endMs + pause;
          return { el: path, len: len, duration: duration, startMs: startMs, endMs: endMs };
        });
      }

      var maskMetrics = buildTimeline(maskStrokes);
      var sparkMetrics = buildTimeline(sparkPaths);

      var totalMs = 0;
      maskMetrics.concat(sparkMetrics).forEach(function (item) {
        if (item.endMs > totalMs) totalMs = item.endMs;
      });

      function revealAllImmediate() {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        maskMetrics.forEach(function (item) {
          item.el.style.strokeDasharray = item.len;
          item.el.style.strokeDashoffset = '0';
        });
        var fullRevealRect = document.getElementById('xmas-scriptina-full-reveal');
        if (fullRevealRect) fullRevealRect.setAttribute('opacity', '1');
        if (spark) spark.setAttribute('opacity', '0');
        wrap.classList.add('is-ready', 'is-complete');
      }

      if (prefersReducedMotion) {
        revealAllImmediate();
        dismissTimer = setTimeout(dismissIntro, 1800);
        return;
      }

      function easeInOutSine(t) {
        return -(Math.cos(Math.PI * t) - 1) / 2;
      }

      function resetStrokes() {
        maskMetrics.forEach(function (item) {
          item.el.style.strokeDasharray = item.len;
          item.el.style.strokeDashoffset = String(item.len);
        });
        var fullRevealRect = document.getElementById('xmas-scriptina-full-reveal');
        if (fullRevealRect) fullRevealRect.setAttribute('opacity', '0');
        if (spark) spark.setAttribute('opacity', '0');
        wrap.classList.remove('is-complete');
      }

      function startWriting() {
        if (dismissed) return;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        resetStrokes();
        wrap.classList.add('is-ready');

        var startTime = null;
        function frame(now) {
          if (dismissed) return;
          if (!startTime) startTime = now;
          var elapsed = now - startTime;
          var activePoint = null;

          for (var i = 0; i < maskMetrics.length; i++) {
            var m = maskMetrics[i];
            if (elapsed >= m.endMs) {
              m.el.style.strokeDashoffset = '0';
            } else if (elapsed > m.startMs) {
              var mProg = (elapsed - m.startMs) / m.duration;
              var mEased = easeInOutSine(Math.min(1, Math.max(0, mProg)));
              m.el.style.strokeDashoffset = String(m.len * (1 - mEased));
            } else {
              m.el.style.strokeDashoffset = String(m.len);
            }
          }

          for (var j = 0; j < sparkMetrics.length; j++) {
            var s = sparkMetrics[j];
            if (elapsed > s.startMs && elapsed < s.endMs) {
              var sProg = (elapsed - s.startMs) / s.duration;
              var sEased = easeInOutSine(Math.min(1, Math.max(0, sProg)));
              try {
                activePoint = s.el.getPointAtLength(s.len * sEased);
              } catch (e) {}
              break;
            }
          }

          if (spark) {
            if (activePoint) {
              spark.setAttribute('cx', activePoint.x.toFixed(1));
              spark.setAttribute('cy', activePoint.y.toFixed(1));
              spark.setAttribute('opacity', '0.92');
            } else {
              spark.setAttribute('opacity', '0');
            }
          }

          if (elapsed < totalMs) {
            rafId = requestAnimationFrame(frame);
          } else {
            revealAllImmediate();
          }
        }

        rafId = requestAnimationFrame(frame);
        dismissTimer = setTimeout(dismissIntro, 2200);
      }

      resetStrokes();

      var started = false;
      function launchOnceReady() {
        if (started || dismissed) return;
        started = true;
        startWriting();
      }

      if (document.fonts && typeof document.fonts.load === 'function') {
        Promise.race([
          document.fonts.load('400 120px Scriptina'),
          new Promise(function (resolve) { setTimeout(resolve, 350); })
        ]).then(launchOnceReady).catch(launchOnceReady);
      } else {
        setTimeout(launchOnceReady, 80);
      }
    }

    initThreeSecondIntro();
  });
})();

