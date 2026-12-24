const $ = (s) => document.querySelector(s),
  panel = $("#panel"),
  notice = $("#notice");
const start = { lat: 36.90021, lng: 30.80166 };
const terminals = { T2: start, T1: { lat: 36.91581, lng: 30.80368 } };
let terminal = "T2";
const selector = $("#lang");
for (const [code, name] of Object.entries(languages))
  selector.add(new Option(name, code));

let pin = start,
  session,
  state,
  language,
  watch = null,
  fix,
  poll,
  generation = 0,
  previous = "",
  markers = [],
  focused = false,
  sequence = Promise.resolve();
const t = (tr, en) => translate(language, tr, en);
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const icon = (n) =>
  '<i aria-hidden="true" class="ico" style="--src:url(/' + n + '.svg)"></i>';
const btn = (id, label, i, cls = "") =>
  '<button type="' +
  (id === "create" ? "submit" : "button") +
  '" class="' +
  cls +
  '" data-act="' +
  id +
  '">' +
  icon(i) +
  label +
  "</button>";
const roleName = (r) =>
  r === "passenger"
    ? t("Yolcu", "Passenger")
    : r === "driver"
      ? t("Şoför", "Driver")
      : t("Klinik", "Clinic");
const map = L.map("map", {
  zoomControl: false,
  attributionControl: false,
  minZoom: 10,
  maxZoom: 20,
  maxBounds: [
    [36.62, 30.35],
    [37.27, 30.97],
  ],
  preferCanvas: true,
}).setView(start, 17);
L.control.zoom({ position: "topright" }).addTo(map);
L.control
  .attribution({ prefix: false })
  .addAttribution(
    '<a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap · ODbL</a>',
  )
  .addTo(map);
new ResizeObserver(() => map.invalidateSize()).observe($("#map"));
function marker(p, html, anchor = [0, 0]) {
  return L.marker(p, {
    interactive: false,
    keyboard: false,
    icon: L.divIcon({
      className: "custom",
      html,
      iconSize: [0, 0],
      iconAnchor: anchor,
    }),
  }).addTo(map);
}
// Leaflet redraws every road on each zoom step, so side streets are fetched and
// shown only when the map is close enough to need them.
async function city() {
  const data = await (await fetch("/antalya.json")).json();
  L.polygon(data.sea, {
    interactive: false,
    stroke: false,
    fillColor: "#d5e4ec",
    fillOpacity: 1,
  }).addTo(map);
  const line = (points, color) =>
    L.polyline(points, { interactive: false, color, lineCap: "round" });
  const levels = [
    { points: data.road, from: 11, width: 0.55 },
    { points: data.main, from: 10, width: 1 },
  ].map((l) => ({
    ...l,
    lines: [line(l.points, "#cfd3d7"), line(l.points, "#ffffff")],
  }));
  let minor;
  function update() {
    const z = map.getZoom();
    if (z >= 14 && !minor) {
      minor = { points: [], from: 14, width: 0.35, lines: [] };
      fetch("/antalya-minor.json")
        .then((r) => r.json())
        .then((points) => {
          minor.lines = [line(points, "#d9dcdf"), line(points, "#ffffff")];
          levels.unshift(minor);
          update();
        })
        .catch(() => (minor = null));
    }
    for (const { from, width, lines } of levels)
      lines.forEach((l, i) => {
        if (z < from) return l.remove();
        const w = Math.max(1.4, 2 ** ((z - 12) / 2) * 2.4 * width);
        l.setStyle({ weight: i ? w : w + 1.6 });
        if (!map.hasLayer(l)) l.addTo(map).bringToBack();
      });
    // Casings below, wide roads above narrow ones, everything above the sea.
    for (const { lines } of [...levels].reverse())
      lines[1]?._map && lines[1].bringToBack();
    for (const { lines } of [...levels].reverse())
      lines[0]?._map && lines[0].bringToBack();
    sea.bringToBack();
    $("#map").dataset.scale = z < 15 ? "city" : "airport";
  }
  const sea = Object.values(map._layers).find(
    (l) => l.options?.fillColor === "#d5e4ec",
  );
  map.on("zoomend", update);
  update();
  for (const [lat, lng, label] of [
    [36.8855, 30.7055, "Kaleiçi"],
    [36.857, 30.771, "Lara"],
    [36.876, 30.637, "Konyaaltı"],
    [36.93, 30.7, "Kepez"],
    [36.952, 30.845, "Aksu"],
    [36.862, 30.9, "Kundu"],
  ])
    marker([lat, lng], '<b class="district">' + label + "</b>").setZIndexOffset(
      -9000,
    );
}
async function airport() {
  const data = await (await fetch("/airport.json")).json();
  for (const [k, c] of Object.entries({
    grass: "#e5e9e6",
    tarmac: "#e9eaec",
    parking: "#e7e7e7",
    building: "#d9dadd",
    terminal: "#c9ccd0",
  }))
    for (const points of data[k] || [])
      L.polygon(points, {
        interactive: false,
        color: k === "terminal" ? "#bec3c6" : c,
        weight: 1,
        fillOpacity: 1,
      }).addTo(map);
  function roads() {
    const z = map.getZoom(),
      scale = Math.pow(2, z - 17);
    for (const [line, width] of layers)
      line.setStyle({ weight: Math.max(1, width * scale) });
  }
  const layers = [];
  for (const [kind, color, width] of [
    ["main", "#d5d7da", 10],
    ["road", "#d5d7da", 6],
    ["main", "#ffffff", 8],
    ["road", "#ffffff", 4],
    ["rail", "#b8b9bc", 2],
    ["path", "#afb2b4", 2.4],
  ]) {
    if (data[kind])
      layers.push([
        L.polyline(data[kind], {
          interactive: false,
          color,
          dashArray: kind === "rail" ? "5 5" : null,
        }).addTo(map),
        width,
      ]);
  }
  map.on("zoomend", roads);
  roads();
  for (const [lat, lng, label] of [
    [36.9151, 30.8021, "T1"],
    [36.8989, 30.8011, "T2"],
    [36.9116, 30.8017, "D"],
    [36.915, 30.8055, "P"],
  ])
    marker([lat, lng], '<b class="place">' + label + "</b>");
}
Promise.allSettled([city()])
  .then(airport)
  .catch(
    () => (notice.textContent = t("Harita yüklenemedi", "Map unavailable")),
  );
// The car glides between two reports, like a live location in a chat.
let wholeTrip = false;
let car = null,
  carFrame = 0,
  way = null,
  following = true;
function placeCar(p, html) {
  if (!p) {
    cancelAnimationFrame(carFrame);
    car?.remove();
    car = null;
    return;
  }
  if (!car) {
    car = marker(p, html);
    car.html = html;
    return;
  }
  if (car.html !== html) {
    car.setIcon(
      L.divIcon({
        className: "custom",
        html,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      }),
    );
    car.html = html;
  }
  const from = car.getLatLng(),
    to = L.latLng(p),
    began = performance.now();
  if (from.equals(to)) return;
  cancelAnimationFrame(carFrame);
  if (
    document.hidden ||
    from.distanceTo(to) > 3000 ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return car.setLatLng(to);
  const step = (now) => {
    const f = Math.min(1, (now - began) / 2200);
    car?.setLatLng([
      from.lat + (to.lat - from.lat) * f,
      from.lng + (to.lng - from.lng) * f,
    ]);
    if (f < 1) carFrame = requestAnimationFrame(step);
  };
  carFrame = requestAnimationFrame(step);
}
const kilometers = (m) =>
  m < 950
    ? Math.max(10, Math.round(m / 10) * 10) + " m"
    : (m / 1000).toLocaleString(language, { maximumFractionDigits: 1 }) + " km";
const roadText = (road) =>
  Math.max(1, Math.ceil(road.seconds / 60)) +
  " " +
  word("minute") +
  " · " +
  kilometers(road.meters);
// Any touch on the map means the reader wants to look around on their own.
$("#map").addEventListener("pointerdown", () => {
  following = false;
  $("#follow").hidden = !document.body.dataset.map;
});
$("#follow").onclick = () => {
  following = true;
  focused = 1;
  draw();
};
function draw() {
  markers.forEach((m) => m.remove());
  markers = [];
  const active = state?.status === "active";
  $("#terminal").textContent = session
    ? state?.info?.terminal || ""
    : access === "granted"
      ? terminal
      : "";
  const f = state?.info?.flight;
  const target = state
    ? f &&
      (f.terminal !== state.info.terminal || /cancel|divert/i.test(f.status))
      ? null
      : state.info?.pin
    : !session && access === "granted" && pin;
  way?.remove();
  way = null;
  if (!target) {
    placeCar(null);
    $("#follow").hidden = true;
    $("#hint").textContent = "";
    $("#hint").dataset.html = "";
    document.body.dataset.map = "";
    return;
  }
  const road =
    active && state.people.driver.stage < 2 && state.people.driver.pos
      ? state.people.driver.road
      : null;
  if (state?.path && !(state.role === "passenger" && !wholeTrip))
    way = L.polyline(state.path, {
      interactive: false,
      color: "#1165bd",
      weight: 5,
      opacity: 0.85,
      lineJoin: "round",
    }).addTo(map);
  let carHtml = null;
  markers.push(marker(target, '<div class="pin">' + icon("flag") + "</div>"));
  if (state && !focused) {
    map.setView(target, 17, { animate: false });
    focused = 1;
  }
  const bounds = [target];
  for (const [role, a] of Object.entries(state?.people || {})) {
    if (!a.pos) continue;
    const p = a.pos;
    const airside =
      p.lat > 36.891 && p.lat < 36.922 && p.lng > 30.79 && p.lng < 30.819;
    if (!airside && role !== "driver") continue;
    if (!L.latLngBounds(map.options.maxBounds).contains(p)) continue;
    bounds.push(p);
    const other = state.people.passenger.pos;
    const overlap = role === "driver" && other && map.distance(p, other) < 10;
    const html =
      '<div class="dot ' +
      role +
      (overlap ? " offset" : "") +
      (state.people.driver.pos &&
      other &&
      state.people.driver.pos.lat < other.lat
        ? " reverse"
        : "") +
      '">' +
      icon(role === "driver" ? "car-front" : "person-standing") +
      "<b>" +
      roleName(role) +
      "</b></div>";
    if (role === "driver") carHtml = html;
    else markers.push(marker(p, html));
  }
  // The passenger only walks the last metres. Start there and keep the driver's
  // trip one tap away.
  const passenger = state?.role === "passenger" && active;
  const nearby = passenger && !wholeTrip;
  const walker = passenger && state.people.passenger;
  const steps =
    walker?.pos && !walker.arrived && bounds.includes(walker.pos)
      ? map.distance(walker.pos, target) * 1.25
      : 0;
  if (steps > 25)
    markers.push(
      L.polyline([walker.pos, target], {
        interactive: false,
        color: "#1165bd",
        weight: 4,
        dashArray: "1 9",
        lineCap: "round",
      }).addTo(map),
    );
  const mode = !road && !nearby ? "" : nearby ? "walk" : "trip";
  if (mode !== document.body.dataset.map) {
    document.body.dataset.map = mode;
    if (Number(focused) > 1 || mode) focused = 1;
  }
  placeCar(carHtml && state.people.driver.pos, carHtml);
  $("#follow").hidden = following || !(road || nearby);
  $("#follow").innerHTML = icon("locate-fixed");
  $("#follow").setAttribute("aria-label", t("Haritayı ortala", "Center map"));
  if (mode) {
    const close = state.people.driver.pos;
    const box = L.latLngBounds(
      nearby
        ? [
            target,
            ...(steps ? [walker.pos] : []),
            ...(close && map.distance(close, target) < 700 ? [close] : []),
          ]
        : [...bounds, ...(state.path ?? [])],
    );
    const limit = nearby ? 18 : 16;
    map.invalidateSize({ pan: false });
    // Zoom in as the car or the passenger comes closer.
    const best = Math.min(
      limit,
      map.getBoundsZoom(box, false, L.point(110, nearby ? 242 : 190)),
    );
    if (
      following &&
      (Number(focused) < 2 ||
        best > map.getZoom() ||
        !map.getBounds().pad(-0.05).contains(box))
    ) {
      map.fitBounds(box, {
        paddingTopLeft: [46, 82],
        paddingBottomRight: [64, nearby ? 160 : 108],
        maxZoom: limit,
        animate: Number(focused) >= 2,
      });
      focused = Math.max(2, bounds.length);
    }
  } else if (active && bounds.length > 1 && bounds.length > Number(focused)) {
    map.fitBounds(bounds, {
      paddingTopLeft: [72, 80],
      paddingBottomRight: [72, 113],
      maxZoom: 18,
      animate: false,
    });
    focused = bounds.length;
  }
  const stale =
    road && Date.now() - road.time > 25000 && !state.info.demo
      ? t(" · eski", " · stale")
      : "";
  const rows = [];
  if (nearby && steps > 25)
    rows.push(
      `<span>${icon("flag")}<strong>${t("Yürüyerek", "On foot")} ${Math.ceil(steps / 75)} ${word("minute")} · ${kilometers(steps)}</strong></span>`,
    );
  if (road)
    rows.push(
      passenger
        ? `<button type="button" id="trip">${icon(nearby ? "car-front" : "flag")}<strong>${nearby ? roleName("driver") + " " + roadText(road) + stale : t("Buluşma noktası", "Meeting point")}</strong>${icon("arrow-right")}</button>`
        : `<span>${icon("car-front")}<strong>${roadText(road)}</strong>${stale}</span>`,
    );
  if (!rows.length && !(active && bounds.length > 1))
    rows.push(
      icon("flag") +
        (state
          ? t("Buluşma noktası", "Meeting point")
          : t(
              "Noktayı seçmek için haritaya dokun",
              "Tap the map to set the meeting point",
            )),
    );
  const hint = rows.join("");
  if ($("#hint").dataset.html !== hint) {
    $("#hint").dataset.html = hint;
    $("#hint").innerHTML = hint;
  }
}
$("#hint").onclick = (e) => {
  if (!e.target.closest("#trip")) return;
  wholeTrip = !wholeTrip;
  following = true;
  draw();
};
map.on("click", (e) => {
  if (session || access !== "granted") return;
  if (
    e.latlng.lat < 36.891 ||
    e.latlng.lat > 36.922 ||
    e.latlng.lng < 30.79 ||
    e.latlng.lng > 30.819
  )
    return;
  if (e.latlng.lat < 36.907 !== (terminal === "T2")) {
    notice.textContent =
      "Nokta seçili terminal bölgesinin dışında. Terminali kontrol et.";
    return;
  }
  notice.textContent = "";
  pin = e.latlng;
  $("#selected").textContent =
    terminal + " · " + pin.lat.toFixed(5) + ", " + pin.lng.toFixed(5);
  $(".selected").classList.add("ready");
  notice.textContent = "";
  draw();
});
function link(r) {
  return (
    location.origin +
    location.pathname +
    "#" +
    session.id +
    "." +
    state.invites[r] +
    "." +
    r
  );
}
function heading(top, title, body) {
  return (
    '<div class="eyebrow">' +
    top +
    "</div><h1>" +
    title +
    "</h1><p>" +
    body +
    "</p>"
  );
}
const fleet = new Map([
  ["van", "VIP Van"],
  ["sedan", "First Class"],
  ["suv", "Business SUV"],
]);
function fleetOptions() {
  return (
    '<fieldset class="fleet" aria-label="Araç sınıfı">' +
    Array.from(
      fleet,
      ([key, title]) =>
        `<label class="choice"><input type="radio" name="vehicleClass" value="${key}" ${key === "van" ? "checked" : ""}>
<span class="photo ${key}"></span><span class="caption">${title}${icon("check")}</span></label>`,
    ).join("") +
    "</fieldset>"
  );
}
const assignment = $("#assignmentDialog");
function openAssignment() {
  const { info, driverRevision, status, people } = state;
  const accepted = people?.driver.acceptedAt != null;
  const title = people?.driver.declined ? "Yeni şoför ata" : "Şoförü değiştir";
  assignment.innerHTML = `<form autocomplete="off">
    <div class="deskHeading"><div class="eyebrow">${esc(info.flight?.number || "Transfer")} · ${esc(info.terminal)}</div><button type="button" aria-label="Kapat">${icon("x")}</button></div>
    <h2 id="assignmentTitle">${title}</h2>
    <p>${accepted ? "Mevcut şoför görevi kabul etti. Değişikliği kendisine bildir. " : ""}${info.driver ? esc(info.driver) + " için eski davet kapanır. " : ""}Yolcu aynı bağlantıyı kullanır. Yeni daveti şoföre ilet.</p>
    <div class="row"><label>Şoför<input name="driver" required maxlength="40" placeholder="Adı"></label><label>Plaka<input name="plate" required maxlength="15" placeholder="07 ABC 123"></label></div>
    <div class="row"><label>Araç sınıfı<select name="vehicleClass">${Array.from(fleet, ([key, title]) => `<option value="${key}" ${key === info.vehicleClass ? "selected" : ""}>${title}</option>`).join("")}</select></label><label>Araç modeli<input name="vehicle" maxlength="40" placeholder="Model"></label></div>
    <div class="row"><label>WhatsApp<input type="tel" name="phone" placeholder="+90 …" maxlength="24" pattern="[+]?[0-9 ]{8,20}"></label><label>Yol süresi (dk)<input type="number" name="travel" required min="1" max="180" value="${info.travel}"></label></div>
    <small>WhatsApp isteğe bağlı. Ülke koduyla yaz. Yolcu bu numarayı görür.</small>
    <div role="alert"></div>
    <button class="primary" type="submit">Şoförü ata ${icon("arrow-right")}</button>
    </form>`;
  const form = assignment.querySelector("form");
  form.querySelector("[type=button]").onclick = () => assignment.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    const error = form.querySelector("[role=alert]");
    if (!fields.driver.trim() || !fields.plate.trim()) {
      error.textContent = "Şoför adı ve plaka gerekli.";
      return;
    }
    const submit = form.querySelector("[type=submit]");
    if (submit.disabled) return;
    submit.disabled = true;
    error.textContent = "";
    await update("reassign", {
      ...fields,
      travel: Number(fields.travel),
      revision: driverRevision,
      status,
    });
    submit.disabled = false;
  };
  assignment.showModal();
}
assignment.onclose = () => assignment.replaceChildren();
const codeDialog = $("#codeDialog");
function openCodeDialog(revision) {
  if (codeDialog.open) return;
  codeDialog.dataset.revision = String(revision);
  codeDialog.innerHTML = `<form autocomplete="off">
    <div class="deskHeading"><div class="eyebrow">${esc(state.info.plate)}</div><button type="button" aria-label="${word("cancelCode")}">${icon("x")}</button></div>
    <h2 id="codeTitle">${word("pickupCode")}</h2>
    <label>${word("askCode")}<input name="pickupCode" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off" autofocus aria-describedby="codeError"></label>
    <div role="alert" id="codeError"></div>
    <button class="primary" type="submit">${word("verifyCode")}${icon("check")}</button>
  </form>`;
  const form = codeDialog.querySelector("form");
  form.querySelector("[type=button]").onclick = () => codeDialog.close();
  // Chromium can suppress the synthetic click immediately after the slide.
  // Handle a stationary touch once, leaving keyboard and mouse submission native.
  const submit = form.querySelector("[type=submit]");
  let tap;
  submit.ontouchstart = (e) => {
    tap = e.touches.length === 1 ? e.touches[0] : null;
  };
  submit.ontouchcancel = () => {
    tap = null;
  };
  submit.addEventListener(
    "touchend",
    (e) => {
      const start = tap,
        end = e.changedTouches[0];
      tap = null;
      if (
        !start ||
        !e.cancelable ||
        e.touches.length ||
        start.identifier !== end.identifier ||
        Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) >
          8 ||
        !submit.contains(document.elementFromPoint(end.clientX, end.clientY))
      )
        return;
      e.preventDefault();
      if (!submit.disabled) form.requestSubmit(submit);
    },
    { passive: false },
  );
  // A mismatch describes the previous digits. Expiry and lockout still apply.
  form.elements.pickupCode.oninput = () => {
    const error = $("#codeError");
    if (error.textContent === word("codeMismatch")) error.textContent = "";
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    $("#codeError").textContent = "";
    await update("step", {
      stage: 3,
      revision,
      pickupCode: form.elements.pickupCode.value,
    });
    submit.disabled = false;
  };
  codeDialog.showModal();
}
codeDialog.onclose = () => codeDialog.replaceChildren();
installSwipe(panel);
function pickupSummary(info, people) {
  const events = [
    ["Şoför kabul etti", people.driver.acceptedAt],
    ["Şoför noktaya vardı", people.driver.arrivalTime],
    ["Yolcu varış bildirdi", people.passenger.arrivalTime],
  ]
    .filter(([, time]) => time != null)
    .sort((a, b) => a[1] - b[1]);
  return `<div class="dispatch pickupSummary"><h2>${esc(info.flight?.number || "AYT")} · ${esc(info.terminal)}</h2>
    ${events.map(([title, time]) => `<div><span>${title}</span><b>${stamp(time)}</b></div>`).join("")}
    <div class="verifiedTime"><span>Buluşma kodu onaylandı</span><b>${stamp(people.driver.verifiedAt)}</b></div></div>`;
}
function vehicleCard(info) {
  return (
    '<div class="vehicle"><span class="photo ' +
    (fleet.has(info.vehicleClass) ? info.vehicleClass : "van") +
    '"></span><strong><small>' +
    (fleet.get(info.vehicleClass) || "VIP Van") +
    "</small>" +
    esc(info.driver) +
    (info.vehicle ? " · " + esc(info.vehicle) : "") +
    "</strong><b>" +
    esc(info.plate) +
    "</b></div>"
  );
}
// Whether this browser may plan transfers. Null until the server has answered.
// Invited passengers and drivers never need it.
let access = null,
  guest = false;
function render() {
  finishSwipe();
  document.documentElement.lang = language;
  $("#role").textContent = roleName(state?.role);
  $("#role").hidden = !session;
  deskButton.hidden = !!session || access !== "granted";
  document.body.dataset.view = !session
    ? access === "granted"
      ? "plan"
      : "login"
    : state?.role || "loading";
  selector.hidden = !session || !state || state.role === "clinic";
  selector.value = language;
  selector.setAttribute("aria-label", t("Dil", "Language"));
  draw();
  if (!session && access === "login") return loginView();
  if (!session && !access) {
    panel.innerHTML = '<div class="activity"><div id="board"></div></div>';
    refreshBoard();
    return;
  }
  if (!session) {
    panel.innerHTML =
      '<form><div class="options"><div id="board"></div>' +
      '<div class="topline"><div><div class="eyebrow">Dış hatlar · Gelen yolcu</div><h1>Karşılama planla</h1></div>' +
      '<div class="demoLinks"><button type="button" class="try" data-act="dispatch-demo" id="demoBoard" hidden>Takip demosu</button>' +
      btn("demo", "T2 demosu", "plane-landing", "try") +
      "</div></div>" +
      fleetOptions() +
      '<div class="chapter">' +
      icon("car-front") +
      "Araç ve şoför</div>" +
      '<div class="row"><label>Şoför<input required name="driver" placeholder="Adı" maxlength="40"></label><label>Plaka<input required name="plate" placeholder="07 ABC 123" maxlength="15"></label></div>' +
      '<div class="row"><label>Araç modeli<input name="vehicle" placeholder="Model" maxlength="40"></label><label>Şoför WhatsApp<input name="phone" type="tel" placeholder="+90 …" pattern="[+]?[0-9 ]{8,20}" title="Ülke koduyla gir. Yolcuya gösterilir."></label></div>' +
      '<label>Yolcuya not <small>Yolcunun dilinde yaz</small><textarea name="note" maxlength="160" placeholder="Çıkış kapısı veya buluşmayı kolaylaştıracak bir tarif"></textarea></label>' +
      '</div><div class="summaryCard">' +
      clinicForm() +
      btn("create", "Davetleri hazırla", "arrow-right", "primary") +
      "<footer>Örnek işaret resmî VIP durağı değildir. Terminali ve bekleme alanını teyit et.</footer></div></form>";
    populateFlights();
    refreshBoard();
    return;
  }
  if (!state) return;
  const { role, status, info, people } = state,
    clinic = role === "clinic";
  if (status === "declined") {
    panel.innerHTML =
      '<div class="activity">' +
      heading(
        "Arrival Desk",
        word("declined"),
        t("Konum paylaşımı sona erdi.", "Location sharing has ended."),
      ) +
      "</div>";
    return;
  }
  if (status === "done") {
    panel.innerHTML =
      '<div class="activity">' +
      heading(
        "Arrival Desk",
        t("Transfer kapandı", "Transfer closed"),
        t("Konum paylaşımı sona erdi.", "Location sharing has ended."),
      ) +
      (clinic ? '<a href="/">Yeni transfer</a>' : "") +
      "</div>";
    return;
  }
  if (!info) {
    panel.innerHTML =
      '<div class="activity">' +
      heading(
        "AYT  /  " + roleName(role),
        t("Klinik onayı bekleniyor", "Waiting for clinic approval"),
        t(
          "Bu ekran kendiliğinden güncellenecek. Henüz konum paylaşmıyorsun.",
          "This page will update automatically. Your location is not being shared.",
        ),
      ) +
      "</div>";
    return;
  }
  const confirmed = people?.driver.verifiedAt;
  if (confirmed != null) {
    panel.innerHTML = `<div class="activity">
      ${clinic ? '<a class="home" href="#">← Transferler</a>' : ""}
      <div class="verifiedTime">${icon("check")}${stamp(confirmed)} TRT</div>
      <h1>${word("verified")}</h1>
      <p>${t("Konum paylaşımı sona erdi.", "Location sharing has ended.")}</p>
      ${clinic && state.externalId ? '<p class="crmRef">CRM · ' + esc(state.externalId) + "</p>" : ""}
      ${clinic ? pickupSummary(info, people) : ""}
      ${role === "driver" ? '<div class="dispatch">' + driverProgress(people.driver) + "</div>" : ""}
      ${clinic ? btn("finish", "Transferi bitir", "x", "end") : ""}
      </div><div class="trip">${vehicleCard(info)}</div>`;
    return;
  }
  const conflict =
    info.flight &&
    (info.flight.terminal !== info.terminal ||
      /cancel|divert/i.test(info.flight.status));
  const instruction = conflict
    ? word("warning")
    : esc(info.terminal) +
      " · " +
      t("Dış hatlar gelen yolcu", "International arrivals") +
      "<br>" +
      (role === "driver"
        ? t(
            "Haritada işaretli noktada yolcuyu bekle.",
            "Wait for the passenger at the marked point.",
          )
        : t(
            "Gümrükten sonra haritadaki bayrağın olduğu noktaya git ve orada bekle.",
            "After customs, go to the flag on the map and wait there.",
          )) +
      (info.note ? "<br><bdi>" + esc(info.note) + "</bdi>" : "");
  const pending = status === "pending",
    me = people?.[role];
  let html = heading(
    (info.demo ? "Demo · " : "") +
      (pending ? "Onay bekliyor" : t("Karşılama açık", "Pickup active")) +
      (clinic ? "" : " · " + roleName(role)),
    pending
      ? "Karşılamayı onayla"
      : clinic
        ? "Karşılama takibi"
        : me.arrived
          ? t("Noktaya vardın", "You’ve arrived")
          : t("Buluşma noktan", "Your pickup point"),
    pending
      ? "Aracı ve uçuşu kontrol et. Onaylayınca yolcu ve şoförün ekranı açılır, konumlar görünür."
      : instruction,
  );
  if (clinic && pending && !conflict)
    html += btn("approve", "Onayla", "check", "primary");
  if (clinic && state.externalId)
    html += '<p class="crmRef">CRM · ' + esc(state.externalId) + "</p>";
  if (clinic) html = '<a class="home" href="#">← Transferler</a>' + html;
  const unassigned = people?.driver.declined;
  if (unassigned) {
    html +=
      '<div class="assignmentStatus" role="status">' +
      icon("users") +
      "<strong>" +
      (clinic
        ? "Şoför görevi reddetti" +
          (info.plan?.passengerETA
            ? "<small>" +
              (people.passenger.arrived
                ? "Yolcu geldi"
                : "Tahmini yolcu varışı") +
              " · " +
              stamp(info.plan.passengerETA) +
              "</small>"
            : "")
        : word("unassigned")) +
      "</strong></div>";
    if (clinic)
      html += btn("reassign", "Yeni şoför ata", "arrow-right", "primary");
  } else if (role === "passenger" && info.reassigned) {
    html +=
      '<div class="assignmentStatus" role="status">' +
      icon("car-front") +
      "<strong>" +
      word("changedDriver") +
      "</strong></div>";
  }
  if (state.pickupCode)
    html += `<div class="pickupCard">
    <div class="eyebrow">${icon("lock")}${word("pickupCode")}</div>
    <output aria-label="${word("pickupCode")}">${state.pickupCode}</output>
    <div class="codeVehicle">${icon("car-front")}<strong>${esc(info.plate)}</strong></div>
    <p>${word("shareCode")}</p></div>`;
  html += timingCard(info, role, people);
  if (people && !clinic && !conflict && !info.plan) html += progress(role, me);
  if (clinic) html += flightPanel(info, role);
  if (!unassigned) html += vehicleCard(info);
  if (pending) html += "<p>" + instruction + "</p>";
  if (info.demo)
    html +=
      '<p class="demo">' +
      t(
        "Örnek konumlar · GPS kullanılmıyor.",
        "Simulated locations · GPS is off.",
      ) +
      "</p>";
  if (!pending) {
    if (!clinic) html += flightPanel(info, role);
    for (const r of ["passenger", "driver"]) {
      if (r === "driver" && unassigned) continue;
      const a = people[r],
        p = a.pos;
      let sub = t("Konum bekleniyor", "Waiting for location");
      if (p) {
        const d = Math.round(map.distance(info.pin, p));
        sub =
          (a.road && a.stage < 2
            ? roadText(a.road)
            : (d < 1000 ? d + " m" : (d / 1000).toFixed(1) + " km") +
              t(" · kuş uçuşu", " · straight line")) +
          (p.demo ? "" : " · ±" + p.accuracy + " m");
        if (!p.demo && Date.now() - p.time > 25000)
          sub += t(" · eski", " · stale");
        if (!L.latLngBounds(map.options.maxBounds).contains(p))
          sub += t(" · harita dışında", " · off map");
      }
      html +=
        '<div class="person ' +
        r +
        '">' +
        icon(r === "driver" ? "car-front" : "person-standing") +
        "<div><strong>" +
        roleName(r) +
        (role === r ? t(" (sen)", " (you)") : "") +
        "</strong><div class=phase>" +
        (!a.stage && a.minutes && r === "passenger"
          ? word("reported")
          : word(
              r === "driver" && !a.stage && a.acceptedAt != null
                ? "accepted"
                : steps[r][a.stage],
            )) +
        (a.changed ? " · " + clock(a.changed) : "") +
        "</div><small>" +
        sub +
        "</small></div>" +
        (a.arrived
          ? "<em>" + (a.near ? word("near") : t("Geldi", "Arrived")) + "</em>"
          : "") +
        "</div>";
    }
    if (conflict && watch !== null)
      html += btn("gps", t("Paylaşımı durdur", "Stop sharing"), "x", "primary");
    if (!clinic && !conflict) {
      if (!info.demo)
        html +=
          '<p class="privacy">' +
          t(
            "Konumun klinik ve diğer kişiyle paylaşılır. Sayfayı açık tut.",
            "Your location is shared with the clinic and the other traveller. Keep this page open.",
          ) +
          "</p>" +
          btn(
            "gps",
            watch === null
              ? t("Konumumu paylaş", "Share my location")
              : t("Paylaşımı durdur", "Stop sharing"),
            watch === null ? "locate-fixed" : "x",
            "primary",
          );
      html +=
        '<div class="actions"><a target="_blank" rel="noreferrer" href="https://www.google.com/maps/search/?api=1&query=' +
        info.pin.lat +
        "%2C" +
        info.pin.lng +
        '">' +
        icon("navigation") +
        word("route") +
        "</a>" +
        (role === "passenger" && info.phone
          ? '<a rel="noreferrer" target="_blank" href="https://wa.me/' +
            info.phone +
            '">WhatsApp ↗</a>'
          : "") +
        "</div>";
      if (role !== "driver")
        html += btn(
          "arrive",
          me.arrived
            ? t("Geldim bilgisini geri al", "Undo arrival")
            : t("Buluşma noktasındayım", "I’m at the pickup point"),
          "check",
          info.demo ? "primary" : "secondary",
        );
    }
  }
  if (clinic && people) {
    const times = Object.values(people).map((p) => p.arrivalTime);
    if (times.every(Boolean)) {
      const delta = times[0] - times[1];
      html +=
        '<p class="demo">Varış bildirim farkı · ' +
        (delta < 0 ? "Yolcu" : "Şoför") +
        " " +
        Math.round(Math.abs(delta) / 1000) +
        " sn önce bildirdi.</p>";
    }
  }
  if (clinic) {
    let invites = "";
    for (const r of ["passenger", "driver"]) {
      if (!state.invites[r]) continue;
      invites +=
        '<div class="invite"><a rel="noreferrer" target="_blank" href="' +
        link(r) +
        '">' +
        roleName(r) +
        " ↗</a>" +
        btn(r, "Kopyala", "copy") +
        btn("wa-" + r, "WhatsApp", "send", "share") +
        "</div>";
    }
    // A replacement driver has a new link that still has to be sent.
    const resend =
      info.reassigned &&
      !people?.driver.stage &&
      people?.driver.acceptedAt == null;
    // A connected CRM delivers the links itself. Otherwise this is the only way
    // to reach the passenger and the driver.
    if (invites && !info.linked && !sessionStorage.getItem("sunum"))
      html += `<details class="invites" ${invitesOpen || resend ? "open" : ""}><summary>${icon("send")}Bağlantıları elle gönder</summary>${invites}<footer>Bağlantılar kişiye özel. Yalnız ilgili kişiyle paylaş.</footer></details>`;
    if (
      info.reassigned &&
      !unassigned &&
      !people?.driver.stage &&
      people?.driver.acceptedAt == null
    )
      html +=
        '<div class="assignmentStatus" role="status">' +
        icon("send") +
        "<strong>Yeni daveti " +
        esc(info.driver) +
        " ile paylaş.</strong></div>";
    if (!unassigned && !people?.driver.stage)
      html += btn("reassign", "Şoförü değiştir", "users", "secondary");
    html += btn("finish", pending ? "İptal et" : "Transferi bitir", "x", "end");
  }
  panel.innerHTML =
    '<div class="activity">' + html + '</div><div class="trip"></div>';
  const trip = $(".trip");
  if (!unassigned) trip.append($(".vehicle"));
  const details = document.createElement("div");
  details.className = "details";
  details.append(...panel.querySelectorAll(".ticket,.person"));
  trip.append(details);
}
let invitesOpen = false;
panel.addEventListener(
  "toggle",
  (e) => {
    if (e.target.matches?.(".invites") && e.target.isConnected)
      invitesOpen = e.target.open;
  },
  true,
);
async function api(action, body = {}) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...session, ...body, action }),
    signal: AbortSignal.timeout(9500),
  });
  if (!res.ok) {
    const err = Error(
      res.status === 404
        ? t("Bağlantı geçersiz veya süresi doldu.", "Invalid or expired link.")
        : t("İşlem yapılamadı. Tekrar dene.", "Please try again."),
    );
    err.status = res.status;
    if (action.startsWith("crm"))
      err.details = await res.json().catch(() => ({}));
    throw err;
  }
  return res.json();
}
function update(action = "read", body = {}) {
  const current = generation;
  sequence = sequence
    .then(async () => {
      if (current !== generation || state?.status === "declined") return;
      if (
        state?.people?.driver.verifiedAt != null &&
        ["locate", "stop"].includes(action)
      )
        return;
      const s = await api(action, body);
      if (current !== generation) return;
      if (s.people?.driver.verifiedAt != null) stop();
      if (
        codeDialog.open &&
        (s.people?.driver.stage !== 2 ||
          String(s.people.driver.revision ?? 0) !==
            codeDialog.dataset.revision ||
          (s.info.flight &&
            (s.info.flight.terminal !== s.info.terminal ||
              /cancel|divert/i.test(s.info.flight.status))))
      )
        codeDialog.close();
      const hash =
        JSON.stringify(s) +
        Object.values(s.people || {}).map(
          (a) => a.pos && Date.now() - a.pos.time > 25000,
        );
      // Preserve pointer capture during ordinary GPS/clock refreshes. A changed
      // driver revision or invalid flight cancels the gesture immediately.
      if (
        drag &&
        s.status === "active" &&
        s.people.driver.revision === state.people.driver.revision &&
        s.people.driver.stage === state.people.driver.stage &&
        !s.info.stale &&
        (!s.info.flight ||
          (s.info.flight.terminal === s.info.terminal &&
            !/cancel|divert/i.test(s.info.flight.status)))
      )
        return;
      if (hash !== previous) {
        previous = hash;
        state = s;
        render();
      }
      if (action === "reassign") {
        assignment.close();
        panel.querySelector("[data-act=driver]")?.focus();
      }
      if (s.status === "done" || s.status === "declined") {
        assignment.close();
        clearInterval(poll);
        stop();
      }
      if (notice.dataset.network) {
        notice.textContent = "";
        delete notice.dataset.network;
      }
    })
    .catch((e) => {
      if (current !== generation) return;
      finishSwipe();
      if (action === "reassign" && assignment.open && e.status !== 404) {
        assignment.querySelector("[role=alert]").textContent =
          e.status === 409
            ? "Görev değişti. Pencereyi kapatıp güncel durumu kontrol et."
            : e.status === 400
              ? "Plaka, süre ve telefon bilgilerini kontrol et."
              : "İşlem doğrulanamadı. Transferi kontrol et.";
        return;
      }
      if (body.pickupCode && codeDialog.open && e.status !== 404) {
        const error = {
          410: "codeExpired",
          422: "codeMismatch",
          429: "codeLimit",
        }[e.status];
        $("#codeError").textContent = error ? word(error) : e.message;
        const input = codeDialog.querySelector("input");
        input.value = "";
        input.focus();
        return;
      }
      if (e.status === 404) {
        codeDialog.close();
        assignment.close();
        clearInterval(poll);
        stop();
        state = null;
        previous = "";
        markers.forEach((m) => m.remove());
        $("#hint").textContent = "";
        selector.hidden = true;
        if (session?.key === "desk") {
          location.replace("#");
        } else {
          notice.textContent = "";
          panel.innerHTML =
            '<div class="activity">' +
            heading(
              "Arrival Desk",
              e.message,
              t("Konum paylaşımı sona erdi.", "Location sharing has ended."),
            ) +
            (language === "tr" ? '<a href="/">Ana sayfa</a>' : "") +
            "</div>";
        }
        return;
      }
      notice.dataset.network = "1";
      notice.textContent = e.message;
      markers.forEach((m) => m.remove());
      previous = "";
      if (state?.people)
        panel.textContent = t("Bağlantı kontrol ediliyor…", "Reconnecting…");
    });
  return sequence;
}
let gpsToken = 0;
// Keep the screen on while sharing. A locked phone stops reporting.
let awake = null;
async function keepAwake() {
  try {
    if (watch !== null && !document.hidden)
      awake = await navigator.wakeLock.request("screen");
  } catch {}
}
document.addEventListener("visibilitychange", keepAwake);
function stop() {
  awake?.release().catch(() => {});
  awake = null;
  gpsToken++;
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
  clearInterval(fix);
}
function gps() {
  if (watch !== null) {
    stop();
    render();
    return update("stop");
  }
  if (!navigator.geolocation || !isSecureContext) {
    notice.textContent = t("GPS için HTTPS gerekiyor.", "GPS requires HTTPS.");
    return;
  }
  notice.textContent = t("Konum aranıyor…", "Finding your location…");
  let latest,
    sent = 0;
  const token = ++gpsToken;
  function send() {
    if (latest && Date.now() - latest.timestamp < 20000) {
      const c = latest.coords;
      update("locate", {
        lat: c.latitude,
        lng: c.longitude,
        accuracy: c.accuracy,
      });
    }
  }
  const accept = (p) => {
    if (token !== gpsToken) return;
    latest = p;
    notice.textContent = "";
    // Phones report every second while driving.
    if (Date.now() - sent < 2500) return;
    sent = Date.now();
    send();
  };
  const error = (e) => {
    if (token !== gpsToken) return;
    // Phones lose GPS inside a terminal. Keep watching unless access is denied.
    // The server hides a position that has not been refreshed for a minute.
    if (e.code !== e.PERMISSION_DENIED) {
      notice.textContent = t("Konum aranıyor…", "Finding your location…");
      return;
    }
    stop();
    update("stop");
    render();
    notice.textContent = t(
      "Konum alınamadı. İzni kontrol et veya varışını elle bildir.",
      "Location unavailable. Check permissions or confirm arrival manually.",
    );
  };
  const opts = { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 };
  watch = navigator.geolocation.watchPosition(accept, error, opts);
  keepAwake();
  fix = setInterval(() => {
    if (!latest || Date.now() - latest.timestamp > 10000)
      navigator.geolocation.getCurrentPosition(accept, error, opts);
  }, 16000);
  render();
}
async function create(demo) {
  if (!demo && pin === terminals[terminal]) {
    notice.textContent = "Önce haritada gerçek buluşma noktasını seç.";
    return;
  }
  if (!demo) {
    const f = flights.find((x) => x.id === $("[name=flight]").value);
    if (f && (f.terminal !== terminal || /cancel|divert/i.test(f.status))) {
      notice.textContent = "Uçuş durumunu ve terminali kontrol et.";
      return;
    }
  }
  const payload = demo
    ? {
        demo: true,
        pin: start,
        driver: "Deniz",
        vehicle: "V-Class",
        plate: "07 DEMO",
        terminal: "T2",
        note: "",
      }
    : { ...Object.fromEntries(new FormData($("form"))), pin };
  const { id, key } = await api("create", {
    ...payload,
    deskId: currentDesk?.id,
  });
  if (key !== "desk") remember(id, key);
  location.hash = id + "." + key + ".clinic";
}
panel.onsubmit = (e) => {
  e.preventDefault();
  create(false).catch((e) => (notice.textContent = e.message));
};
panel.onclick = async (e) => {
  const act = e.target.closest("button")?.dataset.act;
  if (!act || act === "create") return;
  notice.textContent = "";
  if (act === "focus") {
    map.setView(pin, 17, { animate: false });
    $("#map").scrollIntoView({ block: "center" });
    $("#map").focus({ preventScroll: true });
    return;
  }
  if (act.startsWith("wa-")) {
    window.open(
      "https://wa.me/?text=" + encodeURIComponent(link(act.slice(3))),
      "_blank",
      "noopener,noreferrer",
    );
    return;
  }
  if (act === "dispatch-demo") {
    const button = $("#demoBoard"),
      el = $("#board");
    button.disabled = true;
    try {
      const { items } = await api("dispatchDemo", { deskId: currentDesk?.id });
      if (!el.isConnected) return;
      if (items[0].key !== "desk")
        sessionStorage.setItem(
          "transfers",
          JSON.stringify([...items, ...saved()].slice(0, 24)),
        );
      await refreshBoard(true);
      if (el.isConnected) el.scrollIntoView({ block: "nearest" });
    } catch {
      if (el.isConnected)
        notice.textContent =
          "Demo açılamadı. Bağlantıyı ve sekme depolama iznini kontrol et.";
    } finally {
      button.disabled = false;
    }
    return;
  }
  if (act === "demo")
    return create(true).catch((e) => (notice.textContent = e.message));
  if (act.startsWith("eta-")) {
    const me = state.people[state.role];
    return update("estimate", {
      minutes: act === "eta-auto" ? null : Number(act.slice(4)),
      revision: me.revision ?? 0,
      stage: me.stage,
    });
  }
  if (act === "advance" || act === "back") {
    const stage = state.people[state.role].stage + (act === "advance" ? 1 : -1);
    if (
      state.role === "driver" &&
      (act !== "back" || !confirm(word("back") + "?"))
    )
      return;
    return update("step", {
      stage,
      revision: state.people[state.role].revision ?? 0,
    });
  }
  if (act === "reassign") return openAssignment();
  if (act === "decline") {
    if (confirm(word("declineConfirm")))
      return update("decline", { revision: state.people.driver.revision ?? 0 });
    return;
  }
  if (act === "approve") return update(act, { revision: state.driverRevision });
  if (
    act === "finish" &&
    confirm("Transferi kapatıp konumları silmek istiyor musun?")
  )
    return update(act);
  if (act === "arrive")
    return update(act, { value: !state.people[state.role].arrived });
  if (act === "gps") return gps();
  if (["passenger", "driver"].includes(act)) {
    try {
      await navigator.clipboard.writeText(link(act));
      notice.textContent = roleName(act) + " bağlantısı kopyalandı.";
    } catch {
      prompt("Bağlantıyı kopyala", link(act));
    }
  }
};
panel.oninput = (e) => {
  if (["travel", "buffer", "walk"].includes(e.target.name)) estimate();
};
panel.onchange = (e) => {
  if (e.target.name === "flight") {
    const f = flights.find((x) => x.id === e.target.value);
    if (f && f.terminal !== terminal) {
      const sel = $("[name=terminal]");
      sel.value = f.terminal;
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    estimate();
    return;
  }
  if (e.target.name !== "terminal") return;
  terminal = e.target.value;
  estimate();
  pin = terminals[terminal];
  map.setView(pin, 17, { animate: false });
  $(".selected").classList.remove("ready");
  $("#selected").textContent = terminal + " · Haritadan nokta seç";
  notice.textContent = "";
  draw();
};
selector.onchange = () => {
  language = selector.value;
  try {
    sessionStorage.setItem("lang:" + session.id, language);
  } catch {}
  notice.textContent = "";
  render();
};
function boot() {
  codeDialog.close();
  assignment.close();
  if (dialog.open) dialog.close();
  clearInterval(poll);
  stop();
  generation++;
  state = null;
  previous = "";
  focused = false;
  following = true;
  wholeTrip = false;
  placeCar(null);
  panel.innerHTML = "";
  notice.textContent = "";
  const [id, key, r, preferred] = location.hash.slice(1).split(".");
  session = key ? { id, key } : null;
  language = Object.hasOwn(languages, preferred)
    ? preferred
    : r === "passenger"
      ? "en"
      : "tr";
  if (!session) {
    terminal = "T2";
    pin = start;
    map.setView(pin, 17, { animate: false });
  }
  if (session && r !== "clinic")
    try {
      const saved = sessionStorage.getItem("lang:" + id);
      if (Object.hasOwn(languages, saved)) language = saved;
    } catch {}
  document.querySelector("aside").scrollTop = 0;
  window.scrollTo(0, 0);
  render();
  if (location.hash === "#demo") return location.replace("/sunum");
  if (!session)
    poll = setInterval(() => {
      if (!document.hidden) refreshBoard();
    }, 6000);
  if (session) {
    update();
    poll = setInterval(() => {
      if (!document.hidden) update();
    }, 2200);
  }
}
function leave() {
  if (watch !== null) {
    stop();
    navigator.sendBeacon(
      "/api",
      new Blob([JSON.stringify({ ...session, action: "stop" })], {
        type: "application/json",
      }),
    );
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (!session) refreshBoard();
  else if (state && state.status !== "done") update();
});
window.onpagehide = leave;
window.onhashchange = () => {
  leave();
  boot();
};
window.onpageshow = (e) => {
  if (e.persisted) boot();
};
boot();

function localClock() {
  $("#localTime").textContent = clock(Date.now());
}
localClock();
setInterval(localClock, 10000);
