"use strict";
const drawing = document.querySelector(".bento-demo");
if (drawing) {
  const stages = {
    capture: {
      headline:"One read-only checkpoint.",
      note:"Pin the API, database, and config together. The checkpoint holds 4 orders.",
      totals:["4 orders","Not created","Not created"],
      labels:["A · not started","B · not started"]
    },
    fork: {
      headline:"Two independent writable copies.",
      note:"Fork A and Fork B both start with the same 4 orders.",
      totals:["4 orders","4 orders","4 orders"],
      labels:["A · 4 orders","B · 4 orders"]
    },
    replay: {
      headline:"Fork A changed. Fork B didn’t.",
      note:"One sample order is written to A. B and the original checkpoint still have 4.",
      totals:["4 orders","5 orders · +1","4 orders"],
      labels:["A · 5 orders","B · 4 orders"]
    }
  };
  const buttons = [...drawing.querySelectorAll("button[data-stage]")];
  const render = stage => {
    const view = stages[stage];
    if (!view) return;
    drawing.dataset.stage = stage;
    drawing.querySelector(".live-drawing").dataset.stage = stage;
    buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.stage===stage)));
    drawing.querySelector("#drawing-outcome").textContent = view.headline;
    drawing.querySelector("#drawing-note").textContent = view.note;
    drawing.querySelectorAll("[data-preview-total]").forEach((el,i) => {el.textContent=view.totals[i];});
    drawing.querySelectorAll("[data-fork-total]").forEach((el,i) => {el.textContent=view.labels[i];});
  };
  buttons.forEach(button => button.addEventListener("click", () => render(button.dataset.stage)));
  render("capture");
}
