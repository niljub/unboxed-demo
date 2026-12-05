"use strict";
const drawing = document.querySelector(".bento-demo");
if (drawing) {
  const stages = {
    capture: {
      headline:"One read-only checkpoint.",
      note:"Pin the API, database, and config together. The checkpoint holds 4 orders.",
      totals:["4 orders","Not created","Not created"],
      status:["NOT CREATED","NOT CREATED"], states:["pending","pending"]
    },
    fork: {
      headline:"Two independent writable copies.",
      note:"Fork A and Fork B both start with the same 4 orders.",
      totals:["4 orders","4 orders","4 orders"],
      status:["WRITABLE","WRITABLE"], states:["ready","ready"]
    },
    replay: {
      headline:"Fork A changed. Fork B didn’t.",
      note:"One sample order is written to A. B and the original checkpoint still have 4.",
      totals:["4 orders","5 orders · +1","4 orders"],
      status:["CHANGED","UNCHANGED"], states:["changed","ready"]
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
    drawing.querySelectorAll("[data-fork-status]").forEach((el,i) => {el.textContent=view.status[i];});
    drawing.querySelectorAll(".map-fork").forEach((el,i) => {el.dataset.state=view.states[i];});
  };
  buttons.forEach(button => button.addEventListener("click", () => render(button.dataset.stage)));
  render("capture");
}
