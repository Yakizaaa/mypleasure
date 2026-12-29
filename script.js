(() => {
  'use strict';

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasFinePointer = window.matchMedia('(pointer: fine)').matches;
  const isCompactViewport = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
  const allowBlurEffects = !isCompactViewport;
  const useSmoothScroll = !prefersReducedMotion && hasFinePointer && !isCompactViewport;

  /* --------------------------------------------------------------------------
     1. Text Splitting Utility (Preserves inline highlight spans & word wrap)
     -------------------------------------------------------------------------- */
  const appendSplitSegment = (parent, text, mode, targets, isFirstSegment) => {
    const cleaned = text.replace(/\s+/g, ' ');
    const leadingSpace = /^\s/.test(cleaned);
    const trailingSpace = /\s$/.test(cleaned);
    const trimmed = cleaned.trim();

    if (!trimmed) {
      if (cleaned.length > 0 && !isFirstSegment) {
        parent.appendChild(document.createTextNode(' '));
      }
      return;
    }

    if (leadingSpace && !isFirstSegment) {
      parent.appendChild(document.createTextNode(' '));
    }

    const words = trimmed.split(' ');
    words.forEach((word, wordIdx) => {
      if (mode === 'words') {
        const wordSpan = document.createElement('span');
        wordSpan.className = 'split-word';
        wordSpan.setAttribute('aria-hidden', 'true');
        wordSpan.textContent = word;
        parent.appendChild(wordSpan);
        targets.push(wordSpan);
      } else {
        const wordGroup = document.createElement('span');
        wordGroup.style.display = 'inline-block';
        wordGroup.style.whiteSpace = 'nowrap';
        wordGroup.setAttribute('aria-hidden', 'true');

        Array.from(word).forEach((char) => {
          if (mode === 'chars-mask') {
            const mask = document.createElement('span');
            mask.className = 'split-char-mask';
            const charSpan = document.createElement('span');
            charSpan.className = 'split-char';
            charSpan.textContent = char;
            mask.appendChild(charSpan);
            wordGroup.appendChild(mask);
            targets.push(charSpan);
          } else {
            const charSpan = document.createElement('span');
            charSpan.className = 'split-char';
            charSpan.textContent = char;
            wordGroup.appendChild(charSpan);
            targets.push(charSpan);
          }
        });

        parent.appendChild(wordGroup);
      }

      if (wordIdx < words.length - 1) {
        parent.appendChild(document.createTextNode(' '));
      }
    });

    if (trailingSpace) {
      parent.appendChild(document.createTextNode(' '));
    }
  };

  const splitElementText = (element, mode) => {
    if (!element || element.dataset.splitted === 'true') return [];
    const rawText = element.textContent.replace(/\s+/g, ' ').trim();
    if (!rawText) return [];

    const childNodes = Array.from(element.childNodes);
    element.setAttribute('aria-label', rawText);
    element.textContent = '';
    element.dataset.splitted = 'true';

    const targets = [];

    childNodes.forEach((node, idx) => {
      if (node.nodeType === Node.TEXT_NODE) {
        appendSplitSegment(element, node.textContent || '', mode, targets, idx === 0);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const clone = node.cloneNode(false);
        clone.setAttribute('aria-hidden', 'true');
        appendSplitSegment(clone, node.textContent || '', mode, targets, true);
        element.appendChild(clone);
      }
    });

    return targets;
  };

  const pagePreloader = document.getElementById('pagePreloader');
  const isPreloaderActive = Boolean(
    pagePreloader && !pagePreloader.hidden && !pagePreloader.classList.contains('is-leaving')
  );
  let isRevealed = !isPreloaderActive;
  let heroTl = null;
  let startAmbientParticles = null;

  /* --------------------------------------------------------------------------
     2. Lenis Smooth Scroll & GSAP ScrollTrigger Setup
     -------------------------------------------------------------------------- */
  const hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const hasLenis = typeof window.Lenis !== 'undefined';

  let lenis = null;

  if (hasGSAP) {
    window.gsap.registerPlugin(window.ScrollTrigger);
    window.ScrollTrigger.config({ ignoreMobileResize: true });
  }

  if (hasLenis && useSmoothScroll) {
    lenis = new window.Lenis({
      duration: 1.35,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.4,
    });

    if (isPreloaderActive) {
      lenis.stop();
    }

    if (hasGSAP) {
      lenis.on('scroll', window.ScrollTrigger.update);
      window.gsap.ticker.add((time) => {
        lenis.raf(time * 1000);
      });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      const rafLoop = (time) => {
        lenis.raf(time);
        window.requestAnimationFrame(rafLoop);
      };
      window.requestAnimationFrame(rafLoop);
    }
  }

  const smoothScrollTo = (targetSelector, offset = -20) => {
    const targetEl = document.querySelector(targetSelector);
    if (!targetEl) return;

    if (lenis) {
      lenis.scrollTo(targetEl, {
        offset,
        duration: 1.45,
        easing: (t) => 1 - Math.pow(1 - t, 4),
      });
    } else {
      targetEl.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  /* --------------------------------------------------------------------------
     3. Progress Bar & Active Chapter Header Indicator
     -------------------------------------------------------------------------- */
  const progressBar = document.getElementById('progressBar');
  const headerChapter = document.getElementById('headerChapter');
  const chapterSections = Array.from(document.querySelectorAll('[data-chapter]'));
  let progressRaf = false;

  const updateProgressAndChapter = () => {
    progressRaf = false;

    if (progressBar) {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const maxScroll =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const ratio = maxScroll > 0 ? Math.min(Math.max(scrollTop / maxScroll, 0), 1) : 0;
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    if (headerChapter && chapterSections.length > 0) {
      const triggerY = window.innerHeight * 0.42;
      let activeLabel = chapterSections[0].dataset.chapter || 'PROLOG';

      for (const sec of chapterSections) {
        const rect = sec.getBoundingClientRect();
        if (rect.top <= triggerY) {
          activeLabel = sec.dataset.chapter || activeLabel;
        }
      }

      if (headerChapter.textContent !== activeLabel) {
        headerChapter.textContent = activeLabel;
      }
    }
  };

  const scheduleProgressUpdate = () => {
    if (!progressRaf) {
      progressRaf = true;
      window.requestAnimationFrame(updateProgressAndChapter);
    }
  };

  window.addEventListener('scroll', scheduleProgressUpdate, { passive: true });
  window.addEventListener('resize', scheduleProgressUpdate, { passive: true });
  if (lenis) {
    lenis.on('scroll', scheduleProgressUpdate);
  }
  updateProgressAndChapter();

  /* --------------------------------------------------------------------------
     4. Lightweight Sparkle Burst FX & Floating Heart Toast
     -------------------------------------------------------------------------- */
  const fxLayer = document.getElementById('fxLayer');
  const heartToast = document.getElementById('heartToast');
  let toastTimeout = null;

  const spawnSparkles = (x, y) => {
    if (!fxLayer || prefersReducedMotion) return;

    const count = isCompactViewport ? 7 : 11;
    const distanceMin = isCompactViewport ? 24 : 32;
    const distanceMax = isCompactViewport ? 56 : 78;

    for (let i = 0; i < count; i += 1) {
      const particle = document.createElement('span');
      particle.className = 'sparkle-particle';
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const dist = distanceMin + Math.random() * (distanceMax - distanceMin);
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist - 10;
      const scale = 0.65 + Math.random() * 0.75;

      particle.style.transform = `translate3d(${x}px, ${y}px, 0) scale(0.3)`;
      particle.style.opacity = '1';
      fxLayer.appendChild(particle);

      if (typeof particle.animate === 'function') {
        const anim = particle.animate(
          [
            {
              transform: `translate3d(${x}px, ${y}px, 0) scale(0.3) rotate(0deg)`,
              opacity: 1,
            },
            {
              transform: `translate3d(${x + tx}px, ${y + ty}px, 0) scale(${scale}) rotate(95deg)`,
              opacity: 0,
            },
          ],
          {
            duration: 620 + Math.random() * 180,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards',
          }
        );
        anim.onfinish = () => particle.remove();
      } else {
        window.setTimeout(() => particle.remove(), 650);
      }
    }
  };

  const showToast = (message) => {
    if (!heartToast || !message) return;
    heartToast.textContent = message;
    heartToast.setAttribute('aria-hidden', 'false');
    heartToast.classList.add('is-visible');

    if (toastTimeout) window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => {
      heartToast.classList.remove('is-visible');
      heartToast.setAttribute('aria-hidden', 'true');
    }, 3200);
  };

  document.addEventListener('click', (event) => {
    const sparkleTrigger = event.target.closest('[data-sparkle="true"]');
    if (!sparkleTrigger) return;

    let x = event.clientX;
    let y = event.clientY;
    if (!x && !y) {
      const rect = sparkleTrigger.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
    spawnSparkles(x, y);
  });

  document.querySelectorAll('.interactive-heart-btn').forEach((heartBtn) => {
    heartBtn.addEventListener('click', () => {
      const rect = heartBtn.getBoundingClientRect();
      spawnSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2);
      heartBtn.classList.add('is-popped');
      showToast(heartBtn.dataset.heartNote || '');
    });
  });

  /* --------------------------------------------------------------------------
     5. GSAP Cinematic Choreography & Scroll-Triggered Storytelling
     -------------------------------------------------------------------------- */
  const setupAnimations = () => {
    if (!hasGSAP || prefersReducedMotion) {
      document.querySelectorAll('.animated-underline').forEach((el) => {
        el.style.transform = 'scaleX(1)';
      });
      document.querySelectorAll('.animated-highlight').forEach((el) => {
        el.style.setProperty('--hl-scale', '1');
      });
      const tlRail = document.getElementById('timelineProgressLine');
      if (tlRail) tlRail.style.transform = 'scaleY(1)';
      return;
    }

    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    const blurVars = (px) => (allowBlurEffects ? { filter: `blur(${px}px)`, clearProps: 'filter' } : {});

    // 5a. Hero Entrance
    const heroHeading = document.getElementById('hero-heading');
    const heroTargets = splitElementText(heroHeading, isCompactViewport ? 'words' : 'chars');

    heroTl = gsap.timeline({
      paused: isPreloaderActive,
      defaults: { ease: 'power3.out' },
    });
    heroTl
      .from('.hero-badge-row', { y: 12, opacity: 0, duration: isCompactViewport ? 0.55 : 0.7 })
      .from(
        heroTargets,
        {
          y: isCompactViewport ? 18 : 26,
          opacity: 0,
          ...blurVars(6),
          duration: isCompactViewport ? 0.62 : 0.8,
          stagger: isCompactViewport ? 0.042 : 0.017,
        },
        '-=0.35'
      )
      .from('.hero-subtext', { y: 16, opacity: 0, duration: isCompactViewport ? 0.65 : 0.85 }, '-=0.4')
      .from('.hero-actions', { y: 14, opacity: 0, duration: isCompactViewport ? 0.6 : 0.8 }, '-=0.48');

    // 5b. Ambient Orbs & Floating Watermarks Parallax (Desktop only)
    if (!isCompactViewport) {
      document.querySelectorAll('[data-parallax]').forEach((el) => {
        const speed = parseFloat(el.dataset.parallax || '0.12');
        gsap.to(el, {
          yPercent: speed * 140,
          ease: 'none',
          scrollTrigger: {
            trigger: el.closest('section') || document.body,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 1.2,
          },
        });
      });
    }

    // 5c. Story Interlude: Word-by-Word + Animated Highlight + Underline
    const storyLead = document.querySelector('.story-statement');
    const storyWords = splitElementText(storyLead, 'words');
    if (storyWords.length) {
      gsap.from(storyWords, {
        y: isCompactViewport ? 16 : 24,
        opacity: 0,
        ...blurVars(5),
        duration: isCompactViewport ? 0.65 : 0.85,
        stagger: isCompactViewport ? 0.032 : 0.045,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.story-interlude',
          start: 'top 80%',
          once: true,
        },
      });
    }

    gsap.fromTo(
      '.animated-highlight',
      { '--hl-scale': 0 },
      {
        '--hl-scale': 1,
        duration: 0.9,
        delay: 0.25,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.story-interlude',
          start: 'top 78%',
          once: true,
        },
      }
    );

    gsap.from('[data-blur-reveal]', {
      opacity: 0,
      ...blurVars(6),
      y: 12,
      duration: isCompactViewport ? 0.68 : 0.9,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: '.story-underline-wrap',
        start: 'top 86%',
        once: true,
      },
    });

    gsap.to('.animated-underline', {
      scaleX: 1,
      duration: isCompactViewport ? 0.8 : 1.1,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.story-underline-wrap',
        start: 'top 86%',
        once: true,
      },
    });

    // 5d. Digital Envelope Section Entrance
    const envelopeHeading = document.getElementById('envelope-heading');
    const envelopeWords = splitElementText(envelopeHeading, 'words');
    if (envelopeWords.length) {
      gsap.from(envelopeWords, {
        y: 18,
        opacity: 0,
        duration: 0.65,
        stagger: 0.04,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.envelope-section',
          start: 'top 82%',
          once: true,
        },
      });
    }

    gsap.from('.envelope-card', {
      y: 28,
      opacity: 0,
      scale: isCompactViewport ? 1 : 0.96,
      duration: 0.8,
      ease: 'power3.out',
      clearProps: 'transform',
      scrollTrigger: {
        trigger: '.envelope-stage',
        start: 'top 84%',
        once: true,
      },
    });

    // 5e. Stationery Sheet & Section 1 (Asymmetric Confession)
    gsap.from('.letter-sheet', {
      y: isCompactViewport ? 22 : 36,
      opacity: 0.72,
      duration: isCompactViewport ? 0.75 : 1,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.letter-paper-wrapper',
        start: 'top 86%',
        once: true,
      },
    });

    const pengakuanTitle = document.getElementById('pengakuan-heading');
    const pengakuanTargets = splitElementText(
      pengakuanTitle,
      isCompactViewport ? 'words' : 'chars-mask'
    );
    if (pengakuanTargets.length) {
      gsap.from(pengakuanTargets, {
        yPercent: isCompactViewport ? 35 : 115,
        opacity: 0,
        duration: isCompactViewport ? 0.6 : 0.78,
        stagger: isCompactViewport ? 0.045 : 0.014,
        ease: 'power4.out',
        scrollTrigger: {
          trigger: '.section-confession',
          start: 'top 80%',
          once: true,
        },
      });
    }

    gsap.from('.editorial-rule', {
      scaleX: 0,
      transformOrigin: 'left center',
      duration: 0.8,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.section-confession',
        start: 'top 76%',
        once: true,
      },
    });

    gsap.from('.section-confession .stagger-paragraph', {
      y: isCompactViewport ? 16 : 24,
      opacity: 0,
      ...blurVars(4),
      duration: isCompactViewport ? 0.65 : 0.9,
      stagger: 0.14,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.section-confession .prose',
        start: 'top 82%',
        once: true,
      },
    });

    // 5f. Section 2 (Full-Screen Atmospheric Quote)
    gsap.from('.quote-mark-svg', {
      y: 12,
      opacity: 0,
      duration: 0.7,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.section-validation',
        start: 'top 78%',
        once: true,
      },
    });

    const quoteEl = document.querySelector('.pull-quote');
    const quoteWords = splitElementText(quoteEl, 'words');
    if (quoteWords.length) {
      gsap.from(quoteWords, {
        opacity: 0.16,
        y: isCompactViewport ? 10 : 14,
        duration: isCompactViewport ? 0.55 : 0.7,
        stagger: isCompactViewport ? 0.028 : 0.04,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: '.section-validation',
          start: 'top 78%',
          once: true,
        },
      });
    }

    if (!isCompactViewport) {
      gsap.to('.pull-quote', {
        y: -12,
        ease: 'none',
        scrollTrigger: {
          trigger: '.section-validation',
          start: 'top bottom',
          end: 'bottom top',
          scrub: 1,
        },
      });
    }

    gsap.from('.section-validation .blur-paragraph', {
      opacity: 0,
      ...blurVars(6),
      y: 16,
      duration: isCompactViewport ? 0.7 : 0.95,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.validation-card',
        start: 'top 85%',
        once: true,
      },
    });

    // 5g. Interactive Reflection Timeline
    const timelineHeading = document.getElementById('timeline-heading');
    const timelineWords = splitElementText(timelineHeading, 'words');
    if (timelineWords.length) {
      gsap.from(timelineWords, {
        y: 18,
        opacity: 0,
        duration: 0.65,
        stagger: 0.04,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.timeline-section',
          start: 'top 80%',
          once: true,
        },
      });
    }

    gsap.to('#timelineProgressLine', {
      scaleY: 1,
      duration: 1.15,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: '.timeline-track-wrap',
        start: 'top 78%',
        once: true,
      },
    });

    gsap.from('.timeline-item', {
      x: isCompactViewport ? 0 : 18,
      y: 18,
      opacity: 0,
      duration: 0.68,
      stagger: 0.14,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.timeline-items',
        start: 'top 82%',
        once: true,
      },
    });

    // 5h. Section 3 (Layered Commitment Cards)
    const langkahTitle = document.getElementById('langkah-heading');
    const langkahWords = splitElementText(langkahTitle, 'words');
    if (langkahWords.length) {
      gsap.from(langkahWords, {
        y: 20,
        opacity: 0,
        duration: 0.7,
        stagger: 0.05,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.section-commitments',
          start: 'top 78%',
          once: true,
        },
      });
    }

    gsap.fromTo(
      '.has-animated-line',
      { '--line-scale': 0 },
      {
        '--line-scale': 1,
        duration: 0.9,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.section-commitments',
          start: 'top 76%',
          once: true,
        },
      }
    );

    gsap.from('.section-commitments .section-intro', {
      opacity: 0,
      y: 14,
      ...blurVars(4),
      duration: isCompactViewport ? 0.65 : 0.85,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.section-commitments .section-intro',
        start: 'top 85%',
        once: true,
      },
    });

    gsap.from('.commitment-card', {
      y: isCompactViewport ? 22 : 34,
      opacity: 0,
      scale: isCompactViewport ? 1 : 0.97,
      duration: isCompactViewport ? 0.65 : 0.85,
      stagger: isCompactViewport ? 0.1 : 0.14,
      ease: 'power3.out',
      clearProps: 'transform',
      scrollTrigger: {
        trigger: '.commitment-list',
        start: 'top 84%',
        once: true,
      },
    });

    // 5i. Secret & Surprise Section
    const secretHeading = document.getElementById('secret-heading');
    const secretWords = splitElementText(secretHeading, 'words');
    if (secretWords.length) {
      gsap.from(secretWords, {
        y: isCompactViewport ? 14 : 22,
        opacity: 0,
        duration: isCompactViewport ? 0.6 : 0.8,
        stagger: isCompactViewport ? 0.035 : 0.05,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.secret-section',
          start: 'top 80%',
          once: true,
        },
      });
    }

    gsap.from('.secret-trigger-wrap', {
      y: 16,
      opacity: 0,
      duration: isCompactViewport ? 0.6 : 0.8,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.secret-trigger-wrap',
        start: 'top 86%',
        once: true,
      },
    });

    // 5j. Section 4 (Closing Card)
    const penutupTitle = document.getElementById('penutup-heading');
    const penutupTargets = splitElementText(
      penutupTitle,
      isCompactViewport ? 'words' : 'chars-mask'
    );
    if (penutupTargets.length) {
      gsap.from(penutupTargets, {
        yPercent: isCompactViewport ? 35 : 115,
        opacity: 0,
        duration: isCompactViewport ? 0.6 : 0.78,
        stagger: isCompactViewport ? 0.045 : 0.013,
        ease: 'power4.out',
        scrollTrigger: {
          trigger: '.closing-card',
          start: 'top 80%',
          once: true,
        },
      });
    }

    gsap.from('.closing-card .stagger-paragraph, .closing-actions, .micro-hint', {
      y: 16,
      opacity: 0,
      duration: isCompactViewport ? 0.65 : 0.85,
      stagger: 0.12,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.closing-card',
        start: 'top 76%',
        once: true,
      },
    });

    // 5k. Emotional Final Climax Section
    const finalHeading = document.getElementById('final-heading');
    const finalWords = splitElementText(finalHeading, 'words');
    if (finalWords.length) {
      gsap.from(finalWords, {
        y: isCompactViewport ? 18 : 30,
        opacity: 0,
        ...blurVars(6),
        duration: isCompactViewport ? 0.75 : 1.05,
        stagger: isCompactViewport ? 0.04 : 0.065,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.final-climax',
          start: 'top 75%',
          once: true,
        },
      });
    }

    gsap.from('.final-glow', {
      scale: 0.75,
      opacity: 0,
      duration: 1.4,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: '.final-climax',
        start: 'top 78%',
        once: true,
      },
    });

    gsap.from('.final-action-wrap', {
      y: 18,
      opacity: 0,
      duration: 0.85,
      delay: 0.2,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.final-climax',
        start: 'top 74%',
        once: true,
      },
    });

    ScrollTrigger.refresh();
  };

  setupAnimations();

  /* --------------------------------------------------------------------------
     6. Hero "Open My Letter" Cinematic Transition & Scroll Anchor Handling
     -------------------------------------------------------------------------- */
  const openLetterBtn = document.getElementById('openLetterBtn');
  const openingVeil = document.getElementById('openingVeil');

  if (openLetterBtn) {
    openLetterBtn.addEventListener('click', () => {
      if (typeof window.__tryStartLetterAudio === 'function') {
        window.__tryStartLetterAudio();
      }

      if (hasGSAP && openingVeil && !prefersReducedMotion) {
        const tl = window.gsap.timeline();
        tl.to(openingVeil, { opacity: 0.75, duration: 0.3, ease: 'power2.out' })
          .add(() => smoothScrollTo('#amplop-digital', -24))
          .to(openingVeil, { opacity: 0, duration: 0.7, ease: 'power2.inOut' });
      } else {
        smoothScrollTo('#amplop-digital', -24);
      }
    });
  }

  document.querySelectorAll('[data-scroll-to]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const target = link.getAttribute('data-scroll-to');
      if (target) {
        event.preventDefault();
        smoothScrollTo(target, -24);
      }
    });
  });

  /* --------------------------------------------------------------------------
     7. Interactive Digital Envelope (#amplop-digital)
     -------------------------------------------------------------------------- */
  const envelopeCard = document.getElementById('envelopeCard');
  const openEnvelopeBtn = document.getElementById('openEnvelopeBtn');
  const envelopeLetterPreview = document.getElementById('envelopeLetterPreview');
  const waxSealHint = document.getElementById('waxSealHint');

  const setEnvelopeState = (open) => {
    if (!envelopeCard || !openEnvelopeBtn || !envelopeLetterPreview) return;
    envelopeCard.setAttribute('data-open', String(open));
    openEnvelopeBtn.setAttribute('aria-expanded', String(open));
    envelopeLetterPreview.setAttribute('aria-hidden', String(!open));
    if (waxSealHint) {
      waxSealHint.textContent = open ? 'Tutup Amplop' : 'Buka Amplop';
    }
    if (hasGSAP && window.ScrollTrigger) {
      window.setTimeout(() => window.ScrollTrigger.refresh(), 650);
    }
  };

  if (openEnvelopeBtn && envelopeCard) {
    openEnvelopeBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      const isOpen = envelopeCard.getAttribute('data-open') === 'true';
      setEnvelopeState(!isOpen);
    });

    envelopeCard.addEventListener('click', (event) => {
      if (event.target.closest('a, button')) return;
      const isOpen = envelopeCard.getAttribute('data-open') === 'true';
      if (!isOpen) {
        const rect = envelopeCard.getBoundingClientRect();
        spawnSparkles(rect.left + rect.width / 2, rect.top + rect.height / 2);
        setEnvelopeState(true);
      }
    });
  }

  /* --------------------------------------------------------------------------
     8. Interactive Reflection Timeline
     -------------------------------------------------------------------------- */
  const timelineItems = Array.from(document.querySelectorAll('.timeline-item'));
  timelineItems.forEach((item) => {
    const btn = item.querySelector('.timeline-node');
    if (!btn) return;

    btn.addEventListener('click', () => {
      const alreadyActive = item.classList.contains('is-active');
      timelineItems.forEach((other) => {
        const otherBtn = other.querySelector('.timeline-node');
        other.classList.remove('is-active');
        if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
      });

      const nextActive = !alreadyActive;
      item.classList.toggle('is-active', nextActive);
      btn.setAttribute('aria-expanded', String(nextActive));

      if (hasGSAP && window.ScrollTrigger) {
        window.setTimeout(() => window.ScrollTrigger.refresh(), 420);
      }
    });
  });

  /* --------------------------------------------------------------------------
     9. Interactive Secret Message & Surprise Button
     -------------------------------------------------------------------------- */
  const secretToggleBtn = document.getElementById('secretToggleBtn');
  const secretCloseBtn = document.getElementById('secretCloseBtn');
  const secretPanel = document.getElementById('secretRevealPanel');

  const setSecretState = (open) => {
    if (!secretToggleBtn || !secretPanel) return;

    secretToggleBtn.setAttribute('aria-expanded', String(open));
    secretPanel.setAttribute('aria-hidden', String(!open));
    secretPanel.classList.toggle('is-open', open);
    document.body.classList.toggle('is-secret-active', open);

    if (hasGSAP && window.ScrollTrigger) {
      window.setTimeout(() => window.ScrollTrigger.refresh(), 450);
    }
  };

  if (secretToggleBtn && secretPanel) {
    secretToggleBtn.addEventListener('click', () => {
      const isOpen = secretToggleBtn.getAttribute('aria-expanded') === 'true';
      setSecretState(!isOpen);
    });
  }

  if (secretCloseBtn) {
    secretCloseBtn.addEventListener('click', () => {
      setSecretState(false);
      if (secretToggleBtn) secretToggleBtn.focus({ preventScroll: true });
    });
  }

  const surpriseBtn = document.getElementById('surpriseBtn');
  const surpriseBox = document.getElementById('surpriseBox');
  const surpriseMessage = document.getElementById('surpriseMessage');
  const surpriseDots = Array.from(document.querySelectorAll('#surpriseDots .s-dot'));
  const SURPRISE_NOTES = [
    'Kamu selalu pantas didengarkan dengan sabar, dijaga perasaannya, dan dicintai tanpa rasa cemas.',
    'Aku tidak akan lari saat keadaan sulit—aku mau belajar berdiri lebih tenang di sisimu.',
    'Terima kasih sudah hadir dan mengajarkanku arti menghargai hati seseorang dengan lebih dewasa.',
  ];
  let surpriseIdx = -1;

  if (surpriseBtn && surpriseBox && surpriseMessage) {
    surpriseBtn.addEventListener('click', () => {
      surpriseIdx = (surpriseIdx + 1) % SURPRISE_NOTES.length;
      surpriseMessage.textContent = SURPRISE_NOTES[surpriseIdx];
      surpriseBox.classList.add('is-open');
      surpriseBox.setAttribute('aria-hidden', 'false');

      surpriseDots.forEach((dot, idx) => {
        dot.classList.toggle('is-active', idx === surpriseIdx);
      });

      if (hasGSAP && window.ScrollTrigger) {
        window.setTimeout(() => window.ScrollTrigger.refresh(), 450);
      }
    });
  }

  /* --------------------------------------------------------------------------
     10. Preserved "Aku masih butuh waktu dulu" & Final Climax Actions
     -------------------------------------------------------------------------- */
  const needTimeBtn = document.getElementById('needTimeBtn');
  const needTimeNote = document.getElementById('needTimeNote');

  if (needTimeBtn && needTimeNote) {
    needTimeBtn.addEventListener('click', () => {
      const isExpanded = needTimeBtn.getAttribute('aria-expanded') === 'true';
      const nextState = !isExpanded;

      needTimeBtn.setAttribute('aria-expanded', String(nextState));
      needTimeNote.setAttribute('aria-hidden', String(!nextState));
      needTimeNote.classList.toggle('is-open', nextState);

      if (hasGSAP && window.ScrollTrigger) {
        window.setTimeout(() => window.ScrollTrigger.refresh(), 450);
      }
    });
  }

  const lastMessageBtn = document.getElementById('lastMessageBtn');
  const lastMessagePanel = document.getElementById('lastMessagePanel');
  const acknowledgeBtn = document.getElementById('acknowledgeBtn');

  if (lastMessageBtn && lastMessagePanel) {
    lastMessageBtn.addEventListener('click', () => {
      const isExpanded = lastMessageBtn.getAttribute('aria-expanded') === 'true';
      const nextState = !isExpanded;

      lastMessageBtn.setAttribute('aria-expanded', String(nextState));
      lastMessagePanel.setAttribute('aria-hidden', String(!nextState));
      lastMessagePanel.classList.toggle('is-open', nextState);
    });
  }

  if (acknowledgeBtn) {
    acknowledgeBtn.addEventListener('click', () => {
      const confirmed = acknowledgeBtn.classList.toggle('is-confirmed');
      acknowledgeBtn.textContent = confirmed
        ? 'Terima kasih sudah membaca dengan tenang ♡'
        : 'Tandai sudah dibaca dengan tenang ♡';
      if (confirmed) {
        showToast('Terima kasih sudah meluangkan waktu untuk membaca semuanya.');
      }
    });
  }

  /* --------------------------------------------------------------------------
     11. Ambient Song Toggle & First-Touch/Scroll Autoplay
     -------------------------------------------------------------------------- */
  const audioToggle = document.getElementById('audioToggle');
  const audioLabel = document.getElementById('audioLabel');
  const AUDIO_SOURCES = [
    'assets/hannah-montana.mp3',
    'assets/hannah-montana.m4a',
    'assets/ambient.mp3',
  ];
  const TARGET_VOLUME = 0.25;
  const CLIP_MAX_DURATION = 45;

  let ambientAudio = null;
  let loadedSrc = '';
  let sourceIndex = 0;
  let audioUnavailable = false;
  let isPlaying = false;
  let fadeInterval = null;
  let userManuallyPaused = false;
  let autoPlayInFlight = false;
  let autoPlayArmed = false;

  const setAudioUI = (playing, customText = null) => {
    isPlaying = playing;
    if (!audioToggle || !audioLabel) return;

    audioToggle.classList.toggle('is-playing', playing);
    audioToggle.setAttribute('aria-pressed', String(playing));
    audioLabel.textContent = customText || (playing ? 'Hannah Montana · On' : 'Hannah Montana · Off');
  };

  const fadeToVolume = (audio, target) => {
    if (fadeInterval) window.clearInterval(fadeInterval);
    audio.volume = 0;
    let current = 0;
    fadeInterval = window.setInterval(() => {
      current = Math.min(current + 0.025, target);
      audio.volume = current;
      if (current >= target) {
        window.clearInterval(fadeInterval);
        fadeInterval = null;
      }
    }, 60);
  };

  const ensureAudioElement = () => {
    if (ambientAudio) return ambientAudio;
    ambientAudio = new Audio();
    ambientAudio.loop = true;
    ambientAudio.preload = 'metadata';
    ambientAudio.playsInline = true;
    ambientAudio.setAttribute('playsinline', '');
    ambientAudio.addEventListener('timeupdate', () => {
      if (
        ambientAudio &&
        Number.isFinite(ambientAudio.duration) &&
        ambientAudio.duration > CLIP_MAX_DURATION &&
        ambientAudio.currentTime >= CLIP_MAX_DURATION
      ) {
        ambientAudio.currentTime = 0;
      }
    });
    return ambientAudio;
  };

  const prepareAmbientAudio = () => {
    if (audioUnavailable || sourceIndex >= AUDIO_SOURCES.length) return;
    const audio = ensureAudioElement();
    if (!loadedSrc) {
      loadedSrc = AUDIO_SOURCES[sourceIndex];
      audio.preload = 'auto';
      audio.src = loadedSrc;
    }
  };

  const AUTOPLAY_EVENTS = ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown', 'wheel', 'scroll'];

  const disarmAutoPlay = () => {
    if (!autoPlayArmed) return;
    autoPlayArmed = false;
    AUTOPLAY_EVENTS.forEach((evtName) => {
      window.removeEventListener(evtName, handleFirstInteraction, true);
    });
  };

  const tryPlayAudio = async (showMissingFeedback = false) => {
    if (audioUnavailable) {
      if (showMissingFeedback) {
        setAudioUI(false, 'Belum ada file audio');
        window.setTimeout(() => {
          if (!isPlaying) setAudioUI(false);
        }, 2800);
      }
      return false;
    }

    while (sourceIndex < AUDIO_SOURCES.length) {
      const candidateSrc = AUDIO_SOURCES[sourceIndex];
      try {
        const audio = ensureAudioElement();
        if (loadedSrc !== candidateSrc) {
          loadedSrc = candidateSrc;
          audio.src = candidateSrc;
        }

        await audio.play();
        fadeToVolume(audio, TARGET_VOLUME);
        setAudioUI(true);
        disarmAutoPlay();
        return true;
      } catch (err) {
        if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
          return false;
        }
        sourceIndex += 1;
        loadedSrc = '';
      }
    }

    audioUnavailable = true;
    disarmAutoPlay();
    setAudioUI(false, showMissingFeedback ? 'Belum ada file audio' : null);
    if (showMissingFeedback) {
      window.setTimeout(() => {
        if (!isPlaying) setAudioUI(false);
      }, 2800);
    }
    return false;
  };

  async function handleFirstInteraction(event) {
    if (!isRevealed || isPlaying || userManuallyPaused || audioUnavailable || autoPlayInFlight) {
      return;
    }
    if (
      event &&
      event.target &&
      typeof event.target.closest === 'function' &&
      event.target.closest('#audioToggle')
    ) {
      return;
    }

    autoPlayInFlight = true;
    try {
      await tryPlayAudio(false);
    } finally {
      autoPlayInFlight = false;
    }
  }

  const armAutoPlayOnInteraction = () => {
    if (autoPlayArmed || isPlaying || userManuallyPaused || audioUnavailable) return;
    autoPlayArmed = true;
    AUTOPLAY_EVENTS.forEach((evtName) => {
      const options = evtName === 'click' || evtName === 'keydown' ? true : { capture: true, passive: true };
      window.addEventListener(evtName, handleFirstInteraction, options);
    });
  };

  window.__tryStartLetterAudio = () => {
    if (!isPlaying && !audioUnavailable) {
      userManuallyPaused = false;
      tryPlayAudio(false);
    }
  };

  if (audioToggle) {
    audioToggle.addEventListener('click', async () => {
      if (isPlaying && ambientAudio) {
        if (fadeInterval) {
          window.clearInterval(fadeInterval);
          fadeInterval = null;
        }
        userManuallyPaused = true;
        disarmAutoPlay();
        ambientAudio.pause();
        setAudioUI(false);
        return;
      }

      userManuallyPaused = false;
      await tryPlayAudio(true);
    });
  }

  armAutoPlayOnInteraction();

  /* --------------------------------------------------------------------------
     12. Subtle Floating Particles Canvas (Mobile Optimized)
     -------------------------------------------------------------------------- */
  const particleCanvas = document.getElementById('ambientParticles');
  if (particleCanvas && !prefersReducedMotion) {
    const ctx = particleCanvas.getContext('2d');
    if (ctx) {
      let width = 0;
      let height = 0;
      let particles = [];
      let particleRafId = null;
      let lastFrameTime = 0;
      const minFrameDelta = isCompactViewport ? 32 : 0;

      const createParticles = () => {
        const count = isCompactViewport ? 10 : window.innerWidth < 1024 ? 18 : 30;
        particles = Array.from({ length: count }, () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 1 + Math.random() * 2.2,
          vx: (Math.random() - 0.5) * 0.18,
          vy: -0.12 - Math.random() * 0.25,
          alpha: 0.16 + Math.random() * 0.36,
          roseGold: Math.random() > 0.45,
        }));
      };

      const resizeCanvas = () => {
        const dpr = isCompactViewport ? 1 : Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        particleCanvas.width = width * dpr;
        particleCanvas.height = height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        createParticles();
      };

      const drawParticles = (now = 0) => {
        if (minFrameDelta && now - lastFrameTime < minFrameDelta) {
          particleRafId = window.requestAnimationFrame(drawParticles);
          return;
        }
        lastFrameTime = now;

        ctx.clearRect(0, 0, width, height);

        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;

          if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = p.roseGold
            ? `rgba(217, 160, 142, ${p.alpha + 0.08})`
            : `rgba(196, 125, 142, ${p.alpha})`;
          ctx.fill();
        }

        particleRafId = window.requestAnimationFrame(drawParticles);
      };

      resizeCanvas();
      startAmbientParticles = () => {
        if (!particleRafId && !document.hidden) {
          lastFrameTime = 0;
          drawParticles(0);
        }
      };

      if (!isPreloaderActive) {
        startAmbientParticles();
      }

      window.addEventListener(
        'resize',
        () => {
          if (isCompactViewport && window.innerWidth === width) return;
          resizeCanvas();
        },
        { passive: true }
      );
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && particleRafId) {
          window.cancelAnimationFrame(particleRafId);
          particleRafId = null;
        } else if (!document.hidden && !particleRafId && isRevealed) {
          startAmbientParticles();
        }
      });
    }
  }

  /* --------------------------------------------------------------------------
     13. Custom Editorial Cursor (Desktop Fine Pointer)
     -------------------------------------------------------------------------- */
  const customCursor = document.getElementById('customCursor');
  if (customCursor && hasFinePointer && !prefersReducedMotion) {
    const ring = customCursor.querySelector('.cursor-ring');
    const dot = customCursor.querySelector('.cursor-dot');

    let mouseX = -100;
    let mouseY = -100;
    let ringX = -100;
    let ringY = -100;

    document.addEventListener('mousemove', (event) => {
      mouseX = event.clientX;
      mouseY = event.clientY;
      customCursor.classList.add('is-visible');
      if (dot) {
        dot.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      }
    });

    document.addEventListener('mouseleave', () => {
      customCursor.classList.remove('is-visible');
    });

    const interactiveSelector = 'a, button, [role="button"]';
    document.addEventListener('mouseover', (event) => {
      if (event.target.closest(interactiveSelector)) {
        customCursor.classList.add('is-hovering');
      }
    });
    document.addEventListener('mouseout', (event) => {
      if (event.target.closest(interactiveSelector)) {
        customCursor.classList.remove('is-hovering');
      }
    });

    const animateRing = () => {
      ringX += (mouseX - ringX) * 0.16;
      ringY += (mouseY - ringY) * 0.16;
      if (ring) {
        ring.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
      }
      window.requestAnimationFrame(animateRing);
    };
    animateRing();
  }

  /* --------------------------------------------------------------------------
     14. Initial Luxury Preloader Controller
     -------------------------------------------------------------------------- */
  const initPreloader = () => {
    const inlineState = window.__preloaderState;
    if (inlineState) {
      inlineState.controlled = true;
    }

    if (!isPreloaderActive || !pagePreloader) {
      document.body.classList.remove('is-loading');
      isRevealed = true;
      prepareAmbientAudio();
      if (lenis) lenis.start();
      if (typeof startAmbientParticles === 'function') startAmbientParticles();
      if (heroTl && heroTl.paused()) heroTl.play();
      return;
    }

    const bar = document.getElementById('preloaderBar');
    const percentEl = document.getElementById('preloaderPercent');
    const statusEl = document.getElementById('preloaderStatus');

    let currentPercent =
      inlineState && Number.isFinite(inlineState.percent)
        ? Math.max(0, Math.min(85, inlineState.percent))
        : 0;
    let isFinishing = false;
    let progressRafId = null;

    const getStatusLabel = (pct) => {
      if (pct >= 100) return 'Siap dibaca';
      if (pct >= 76) return 'Sedikit lagi siap';
      if (pct >= 38) return 'Menyiapkan suasana';
      return 'Merapikan setiap kata';
    };

    const renderProgress = (value) => {
      const clamped = Math.max(0, Math.min(100, value));
      const rounded = Math.round(clamped);
      if (bar) {
        bar.style.transform = `scaleX(${(clamped / 100).toFixed(4)})`;
      }
      if (percentEl) {
        percentEl.textContent = `${rounded}%`;
      }
      if (statusEl) {
        const nextLabel = getStatusLabel(rounded);
        if (statusEl.textContent !== nextLabel) {
          statusEl.textContent = nextLabel;
        }
      }
    };

    renderProgress(currentPercent);

    const tickLoadingProgress = () => {
      if (isFinishing) return;
      const target = 88;
      currentPercent += (target - currentPercent) * 0.055 + 0.18;
      if (currentPercent > target) currentPercent = target;
      renderProgress(currentPercent);
      progressRafId = window.requestAnimationFrame(tickLoadingProgress);
    };

    if (!prefersReducedMotion) {
      progressRafId = window.requestAnimationFrame(tickLoadingProgress);
    }

    const windowLoadedPromise =
      document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise((resolve) => {
            window.addEventListener('load', resolve, { once: true });
          });

    const fontsReadyPromise =
      document.fonts && document.fonts.ready
        ? document.fonts.ready.catch(() => {})
        : Promise.resolve();

    const minDisplayPromise = new Promise((resolve) => {
      window.setTimeout(resolve, prefersReducedMotion ? 120 : 1300);
    });

    const safetyTimeoutPromise = new Promise((resolve) => {
      window.setTimeout(resolve, prefersReducedMotion ? 450 : 4500);
    });

    const revealExperience = () => {
      if (isRevealed) return;
      isRevealed = true;

      document.body.classList.remove('is-loading');
      prepareAmbientAudio();

      if (lenis) {
        lenis.start();
      }

      if (typeof startAmbientParticles === 'function') {
        startAmbientParticles();
      }

      if (hasGSAP && window.ScrollTrigger) {
        window.ScrollTrigger.refresh();
      }

      pagePreloader.classList.add('is-leaving');

      window.setTimeout(
        () => {
          if (heroTl) {
            heroTl.play();
          }
        },
        prefersReducedMotion ? 0 : 180
      );

      let hiddenDone = false;
      const finalizeHide = () => {
        if (hiddenDone) return;
        hiddenDone = true;
        pagePreloader.hidden = true;
        pagePreloader.setAttribute('aria-hidden', 'true');
      };

      pagePreloader.addEventListener(
        'transitionend',
        (event) => {
          if (event.target === pagePreloader && event.propertyName === 'opacity') {
            finalizeHide();
          }
        },
        { once: true }
      );

      window.setTimeout(finalizeHide, prefersReducedMotion ? 60 : 950);
    };

    const completeAndReveal = () => {
      if (isFinishing) return;
      isFinishing = true;
      if (progressRafId) {
        window.cancelAnimationFrame(progressRafId);
        progressRafId = null;
      }

      if (prefersReducedMotion) {
        renderProgress(100);
        revealExperience();
        return;
      }

      const startValue = currentPercent;
      const duration = 260;
      const startTime = performance.now();

      const animateToHundred = (now) => {
        const elapsed = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - elapsed, 3);
        const value = startValue + (100 - startValue) * eased;
        renderProgress(value);

        if (elapsed < 1) {
          window.requestAnimationFrame(animateToHundred);
        } else {
          renderProgress(100);
          window.setTimeout(revealExperience, 160);
        }
      };

      window.requestAnimationFrame(animateToHundred);
    };

    Promise.race([
      Promise.all([windowLoadedPromise, fontsReadyPromise, minDisplayPromise]),
      safetyTimeoutPromise,
    ]).then(completeAndReveal);
  };

  initPreloader();
})();
