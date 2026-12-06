(() => {
  "use strict";
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const preview = document.querySelector(".checkpoint-preview");
  const play = document.querySelector("#diagram-play");
  const stages = [...(preview?.querySelectorAll(".drawing-controls button[data-stage]") ?? [])];
  let timer = 0;
  let playing = false;
  let automatic = false;
  const setPlaying = value => {
    window.clearTimeout(timer);
    playing = value;
    if (play) play.textContent = value ? "Stop walkthrough" : "Play walkthrough";
  };
  const animateStage = stage => {
    if (!preview || motion.matches) return;
    preview.removeAttribute("data-motion");
    void preview.offsetWidth;
    preview.dataset.motion = stage;
  };
  if (preview && play && stages.length) {
    // drawing.js still owns semantic state; animation never delays keyboard, text or ARIA.
    stages.forEach(button => button.addEventListener("click", () => {
      if (!automatic) setPlaying(false);
      animateStage(button.dataset.stage);
    }));
    play.addEventListener("click", () => {
      if (playing) {
        setPlaying(false);
        preview.removeAttribute("data-motion");
        return;
      }
      if (motion.matches) return;
      setPlaying(true);
      const step = index => {
        if (!playing) return;
        automatic = true;
        stages[index].click();
        automatic = false;
        timer = window.setTimeout(
          () => index + 1 < stages.length ? step(index + 1) : setPlaying(false),
          [1750, 2100, 1900][index] ?? 1800);
      };
      step(0);
    });
    const respectMotion = () => {
      play.hidden = motion.matches;
      if (motion.matches) {
        setPlaying(false);
        preview.removeAttribute("data-motion");
      }
    };
    respectMotion();
    motion.addEventListener?.("change", respectMotion);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && playing) {
        setPlaying(false);
        preview.removeAttribute("data-motion");
      }
    });
  }
  if (!("IntersectionObserver" in window) || motion.matches) return;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      if (!motion.matches) {
        if (entry.target === preview && !preview.hasAttribute("data-motion")) {
          animateStage(preview.dataset.stage);
        } else if (entry.target !== preview) {
          entry.target.setAttribute("data-entered", "");
        }
      }
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.18 });
  document.querySelectorAll("[data-enter],.checkpoint-preview").forEach(node => observer.observe(node));
})();
