let drag = null;
function driverProgress(me) {
  const accepted = me.acceptedAt != null || me.stage > 0;
  const label = word(
    me.stage === 2
      ? "enterCode"
      : accepted
        ? steps.driver[me.stage + 1]
        : "acceptRide",
  );
  const count = accepted ? me.stage + 1 : 0;
  return `<div class="progress driverProgress">
    <div class="eyebrow">${word("stage")} · ${count}/5</div>
    <div class="segments">${Array.from({ length: 5 }, (_, i) => '<i class="' + (i < count ? "filled" : "") + '"></i>').join("")}</div>
    <button type="button" class="swipe" data-stage="${me.stage}" data-revision="${me.revision ?? 0}" data-action="${accepted ? "step" : "accept"}" aria-label="${label} · ${word("slide")}">
      <span class="grip">${icon("arrow-right")}</span>
      <span class="swipeText">${label}<small>${word("slide")}</small></span>
    </button>
    ${!accepted ? btn("decline", word("declineRide"), "x", "decline") : ""}
    ${me.stage && me.verifiedAt == null ? btn("back", word("back"), "minus", "undoStep") : ""}
    </div>`;
}
function sendSwipe(button, keyboard = false) {
  if (!button.isConnected || button.disabled || state?.role !== "driver")
    return;
  const me = state.people?.driver,
    action = button.dataset.action;
  if (
    !me ||
    me.stage !== Number(button.dataset.stage) ||
    (me.revision ?? 0) !== Number(button.dataset.revision)
  )
    return;
  const stage = action === "accept" ? 0 : me.stage + 1;
  if (stage === 3) return openCodeDialog(me.revision ?? 0);
  if (
    (keyboard || stage === 4) &&
    !confirm(
      stage === 4
        ? word("confirm")
        : button.querySelector(".swipeText").firstChild.textContent + "?",
    )
  )
    return;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  update(action, { stage, revision: me.revision ?? 0 });
}
function finishSwipe(event, commit = false) {
  if (!drag || (event && event.pointerId !== drag.id)) return;
  const { button, id, start, width } = drag;
  drag = null;
  if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
  button.classList.remove("dragging");
  button.style.removeProperty("--offset");
  button.style.removeProperty("--fade");
  if (commit && event.clientX - start >= width * 0.86) sendSwipe(button);
}
function installSwipe(panel) {
  panel.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest(".grip");
    if (!grip || drag || !e.isPrimary || e.button !== 0) return;
    const button = grip.closest(".swipe");
    if (!button || button.disabled) return;
    const width = button.clientWidth - grip.offsetWidth - 12;
    if (width < 40) return;
    button.setPointerCapture(e.pointerId);
    drag = { button, width, id: e.pointerId, start: e.clientX };
    button.classList.add("dragging");
  });
  panel.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { button, start, width } = drag;
    const x = Math.min(width, Math.max(0, e.clientX - start));
    button.style.setProperty("--offset", x + "px");
    button.style.setProperty("--fade", Math.max(0, 1 - (2 * x) / width));
  });
  panel.addEventListener("pointerup", (e) => finishSwipe(e, true));
  for (const name of ["pointercancel", "lostpointercapture"])
    panel.addEventListener(name, (e) => finishSwipe(e));
  window.addEventListener("blur", () => finishSwipe());
  panel.addEventListener("click", (e) => {
    const button = e.target.closest(".swipe");
    if (button && e.detail === 0) sendSwipe(button, true);
  });
}
