import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createScene } from './scene';

const SECTION_COUNT = 5;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('reduced-motion', reducedMotion);

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const sections = Array.from(document.querySelectorAll<HTMLElement>('.section'));
const marks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.timeline__marks a'));
const fill = document.getElementById('timeline-fill') as HTMLDivElement;

const scene = createScene({ canvas, reducedMotion });
if (!scene) {
  // WebGL unavailable: keep the layout, drop the canvas.
  canvas.remove();
}

/** Progress 0..1 across the whole page → active section + timeline fill. */
function paintTimeline(progress: number) {
  const shape = progress * (SECTION_COUNT - 1);
  const active = Math.min(SECTION_COUNT - 1, Math.round(shape));
  fill.style.width = `${(progress * 100).toFixed(2)}%`;
  marks.forEach((m, i) => {
    m.classList.toggle('is-active', i === active);
    m.classList.toggle('is-passed', i < active);
  });
}

function pageProgress(): number {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
}

if (reducedMotion) {
  /* ---------- static mode: no smooth scroll, no pinning, no scrub ---------- */
  document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-shown'));
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const idx = Number((e.target as HTMLElement).dataset.section ?? 0);
        scene?.setTarget(idx);
        paintTimeline(idx / (SECTION_COUNT - 1));
      }
    },
    { threshold: 0.5 },
  );
  sections.forEach((s) => io.observe(s));
  scene?.start();
  marks.forEach((m) => {
    m.addEventListener('click', (ev) => {
      ev.preventDefault();
      const id = m.getAttribute('href')!;
      document.querySelector(id)?.scrollIntoView({ behavior: 'auto' });
    });
  });
} else {
  /* ---------- motion mode ---------- */
  gsap.registerPlugin(ScrollTrigger);

  const lenis = new Lenis({
    duration: 1.15,
    smoothWheel: true,
    anchors: false,
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // Whole-page scrub drives the morph.
  ScrollTrigger.create({
    trigger: document.body,
    start: 'top top',
    end: 'bottom bottom',
    scrub: true,
    onUpdate: (self) => {
      scene?.setTarget(self.progress * (SECTION_COUNT - 1));
      paintTimeline(self.progress);
    },
  });

  // Per-section text reveal.
  sections.forEach((section) => {
    const items = section.querySelectorAll<HTMLElement>('.reveal');
    gsap.set(items, { opacity: 0, y: 28 });
    ScrollTrigger.create({
      trigger: section,
      start: 'top 62%',
      once: true,
      onEnter: () => {
        gsap.to(items, {
          opacity: 1,
          y: 0,
          duration: 1.1,
          ease: 'power3.out',
          stagger: 0.09,
          overwrite: true,
          onComplete: () => items.forEach((el) => el.classList.add('is-shown')),
        });
      },
    });
  });

  // Hero drifts up and fades as you leave it: a soft pin feel without locking scroll.
  const heroInner = sections[0].querySelector('.section__inner');
  if (heroInner) {
    gsap.to(heroInner, {
      y: -80,
      opacity: 0,
      ease: 'none',
      scrollTrigger: {
        trigger: sections[0],
        start: 'top top',
        end: 'bottom 35%',
        scrub: true,
      },
    });
  }

  // Timeline marks + wordmark scroll via Lenis.
  const scrollLinks = [...marks, document.querySelector<HTMLAnchorElement>('.wordmark')!];
  scrollLinks.forEach((a) => {
    a.addEventListener('click', (ev) => {
      const id = a.getAttribute('href');
      if (!id || !id.startsWith('#')) return;
      ev.preventDefault();
      lenis.scrollTo(id, { offset: 0, duration: 1.4 });
    });
  });

  scene?.start();
  paintTimeline(0);

  /* ---------- dev-only: ?scroll=0.5 jumps to a page fraction for screenshots ---------- */
  if (import.meta.env.DEV) {
    const param = new URLSearchParams(location.search).get('scroll');
    if (param !== null) {
      const frac = Math.min(1, Math.max(0, Number(param) || 0));
      const jump = () => {
        ScrollTrigger.refresh();
        const max = document.documentElement.scrollHeight - window.innerHeight;
        lenis.scrollTo(max * frac, { immediate: true, force: true });
        window.scrollTo(0, max * frac);
        ScrollTrigger.update();
        // reveal everything that is on screen and freeze the morph at the exact frame
        document.querySelectorAll<HTMLElement>('.reveal').forEach((el) => {
          gsap.set(el, { opacity: 1, y: 0 });
        });
        scene?.snapTo(frac * (SECTION_COUNT - 1));
        paintTimeline(frac);
      };
      if (document.fonts?.ready) document.fonts.ready.then(() => setTimeout(jump, 50));
      else setTimeout(jump, 300);
    }
  }
}

// Expose current progress for quick inspection in dev tools.
if (import.meta.env.DEV) {
  (window as unknown as { __srl: { progress: () => number } }).__srl = { progress: pageProgress };
}
