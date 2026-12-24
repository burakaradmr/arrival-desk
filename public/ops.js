const opsText = {
  pickupCode: [
    "Buluşma kodu",
    "Pickup code",
    "Abholcode",
    "Код встречи",
    "Upphämtningskod",
    "Hentekode",
    "Afhentningskode",
  ],
  shareCode: [
    "Plakayı kontrol et. Kodu yalnızca buluştuğunda şoföre göster.",
    "Check the plate. Show this code to your driver only when you meet.",
    "Prüfen Sie das Kennzeichen. Zeigen Sie den Code erst beim Treffen dem Fahrer.",
    "Проверьте номер машины. Покажите код водителю только при встрече.",
    "Kontrollera registreringsnumret. Visa koden för föraren först när ni möts.",
    "Sjekk registreringsnummeret. Vis koden til sjåføren først når dere møtes.",
    "Tjek nummerpladen. Vis først koden til chaufføren, når I mødes.",
  ],
  enterCode: [
    "Kodu gir",
    "Enter code",
    "Code eingeben",
    "Ввести код",
    "Ange kod",
    "Skriv inn kode",
    "Indtast kode",
  ],
  askCode: [
    "Yolcunun ekranındaki dört rakamı gir.",
    "Enter the four digits on the passenger’s screen.",
    "Geben Sie die vier Ziffern vom Bildschirm des Fahrgasts ein.",
    "Введите четыре цифры с экрана пассажира.",
    "Ange de fyra siffrorna på resenärens skärm.",
    "Skriv inn de fire sifrene på passasjerens skjerm.",
    "Indtast de fire cifre på passagerens skærm.",
  ],
  verifyCode: [
    "Buluşmayı doğrula",
    "Confirm pickup",
    "Abholung bestätigen",
    "Подтвердить встречу",
    "Bekräfta hämtning",
    "Bekreft henting",
    "Bekræft afhentning",
  ],
  codeMismatch: [
    "Kod eşleşmedi. Tekrar dene.",
    "Code did not match. Try again.",
    "Falscher Code. Erneut versuchen.",
    "Неверный код. Попробуйте ещё раз.",
    "Fel kod. Försök igen.",
    "Feil kode. Prøv igjen.",
    "Forkert kode. Prøv igen.",
  ],
  codeExpired: [
    "Yolcu ekranını yenileyip güncel kodu gir.",
    "Refresh the passenger page and enter the current code.",
    "Aktualisieren Sie die Fahrgastseite und geben Sie den aktuellen Code ein.",
    "Обновите страницу пассажира и введите текущий код.",
    "Uppdatera resenärens sida och ange aktuell kod.",
    "Oppdater passasjersiden og skriv inn den gjeldende koden.",
    "Opdater passagerens side, og indtast den aktuelle kode.",
  ],
  codeLimit: [
    "Çok fazla deneme. Bir dakika sonra tekrar dene.",
    "Too many attempts. Try again in a minute.",
    "Zu viele Versuche. Bitte eine Minute warten.",
    "Слишком много попыток. Повторите через минуту.",
    "För många försök. Vänta en minut.",
    "For mange forsøk. Vent ett minutt.",
    "For mange forsøg. Vent et minut.",
  ],
  verified: [
    "Buluşma doğrulandı",
    "Pickup confirmed",
    "Abholung bestätigt",
    "Встреча подтверждена",
    "Hämtning bekräftad",
    "Henting bekreftet",
    "Afhentning bekræftet",
  ],
  cancelCode: [
    "Vazgeç",
    "Cancel",
    "Abbrechen",
    "Отмена",
    "Avbryt",
    "Avbryt",
    "Annuller",
  ],
  declineRide: [
    "Görevi reddet",
    "Decline pickup",
    "Auftrag ablehnen",
    "Отклонить заказ",
    "Avböj körning",
    "Avslå turen",
    "Afvis turen",
  ],
  declineConfirm: [
    "Görevi reddedersen klinik bilgilendirilecek ve bu bağlantı kapanacak. Devam edilsin mi?",
    "Decline this pickup? The clinic will be notified and this link will close.",
    "Auftrag ablehnen? Die Klinik wird informiert und dieser Link wird deaktiviert.",
    "Отклонить заказ? Клиника получит уведомление, а ссылка станет недействительной.",
    "Avböja körningen? Kliniken meddelas och länken stängs.",
    "Avslå turen? Klinikken får beskjed og lenken stenges.",
    "Afvis turen? Klinikken får besked, og linket lukkes.",
  ],
  declined: [
    "Görev reddedildi",
    "Pickup declined",
    "Auftrag abgelehnt",
    "Заказ отклонён",
    "Körning avböjd",
    "Turen er avslått",
    "Turen er afvist",
  ],
  unassigned: [
    "Klinik yeni şoför ayarlıyor",
    "The clinic is arranging another driver",
    "Die Klinik organisiert einen neuen Fahrer",
    "Клиника ищет другого водителя",
    "Kliniken ordnar en ny förare",
    "Klinikken ordner en ny sjåfør",
    "Klinikken finder en ny chauffør",
  ],
  changedDriver: [
    "Şoför değişti. Binmeden önce plakayı kontrol et.",
    "Your driver has changed. Check the plate before boarding.",
    "Fahrerwechsel. Prüfen Sie vor dem Einsteigen das Kennzeichen.",
    "Водитель изменился. Перед посадкой проверьте номер машины.",
    "Ny förare. Kontrollera registreringsnumret innan du kliver in.",
    "Ny sjåfør. Sjekk registreringsnummeret før du setter deg inn.",
    "Ny chauffør. Tjek nummerpladen, før du stiger ind.",
  ],
  acceptRide: [
    "Görevi kabul et",
    "Accept pickup",
    "Auftrag annehmen",
    "Принять заказ",
    "Acceptera körning",
    "Godta turen",
    "Acceptér turen",
  ],
  accepted: [
    "Kabul etti",
    "Accepted",
    "Angenommen",
    "Принято",
    "Accepterad",
    "Godtatt",
    "Accepteret",
  ],
  slide: [
    "Sağa kaydır",
    "Slide right",
    "Nach rechts ziehen",
    "Сдвиньте вправо",
    "Dra åt höger",
    "Sveip til høyre",
    "Stryg til højre",
  ],
  waitEstimate: [
    "Tahmini bekleme",
    "Estimated wait",
    "Wartezeit",
    "Ожидание",
    "Väntetid",
    "Ventetid",
    "Ventetid",
  ],
  hold: ["Bekle", "Wait", "Warten", "Подождите", "Vänta", "Vent", "Vent"],
  prepare: [
    "Hazırlan",
    "Get ready",
    "Bereitmachen",
    "Приготовьтесь",
    "Gör dig redo",
    "Gjør deg klar",
    "Gør dig klar",
  ],
  go: [
    "Hareket zamanı",
    "Time to leave",
    "Jetzt losfahren",
    "Пора выезжать",
    "Dags att åka",
    "Tid for avreise",
    "Tid til afgang",
  ],
  verify: [
    "Süreyi teyit et",
    "Check remaining time",
    "Zeit überprüfen",
    "Уточните время",
    "Kontrollera tiden",
    "Sjekk tiden",
    "Tjek tiden",
  ],
  reported: [
    "Bildirilen süre",
    "Reported time",
    "Gemeldete Zeit",
    "Указанное время",
    "Angiven tid",
    "Oppgitt tid",
    "Oplyst tid",
  ],
  forecast: [
    "Tahmini buluşma",
    "Estimated pickup",
    "Geplante Abholung",
    "Примерное время встречи",
    "Beräknad hämtning",
    "Anslått henting",
    "Forventet afhentning",
  ],
  pointETA: [
    "Noktaya kaç dakika kaldı?",
    "Minutes until you reach pickup?",
    "Minuten bis zum Treffpunkt?",
    "Сколько минут до встречи?",
    "Minuter till mötesplatsen?",
    "Minutter til møtestedet?",
    "Minutter til mødestedet?",
  ],
  driveETA: [
    "Araç yol süresi (dk)",
    "Drive time (min)",
    "Fahrzeit (Min.)",
    "Время в пути (мин)",
    "Körtid (min)",
    "Kjøretid (min)",
    "Køretid (min)",
  ],
  auto: ["Otomatik", "Auto", "Auto", "Авто", "Auto", "Auto", "Auto"],
  minute: ["dk", "min", "Min.", "мин", "min", "min", "min"],
  due: [
    "Varış tahmini",
    "Expected arrival",
    "Ankunft",
    "Прибытие",
    "Ankomst",
    "Ankomst",
    "Ankomst",
  ],

  near: [
    "GPS yakın",
    "GPS nearby",
    "GPS nah",
    "GPS рядом",
    "GPS nära",
    "GPS nær",
    "GPS nær",
  ],
  expected: [
    "Bekleniyor",
    "Expected",
    "Erwartet",
    "Ожидается",
    "Väntas",
    "Forventet",
    "Forventet",
  ],
  landed: [
    "İndim",
    "Landed",
    "Gelandet",
    "Приземлились",
    "Landat",
    "Landet",
    "Landet",
  ],
  passport: [
    "Pasaport kontrolünde",
    "Passport control",
    "Passkontrolle",
    "Паспортный контроль",
    "Passkontroll",
    "Passkontroll",
    "Paskontrol",
  ],
  luggage: [
    "Bagaj bekliyor",
    "Baggage claim",
    "Gepäckausgabe",
    "Получение багажа",
    "Bagageutlämning",
    "Bagasjeutlevering",
    "Bagageudlevering",
  ],
  exit: [
    "Çıkışa yürüyor",
    "Walking to exit",
    "Auf dem Weg zum Ausgang",
    "Иду к выходу",
    "Går mot utgången",
    "Går til utgangen",
    "Går mod udgangen",
  ],
  arrived: [
    "Noktada",
    "At pickup",
    "Am Treffpunkt",
    "На месте",
    "Framme",
    "Fremme",
    "Fremme",
  ],
  assigned: [
    "Atandı",
    "Assigned",
    "Zugewiesen",
    "Назначен",
    "Tilldelad",
    "Tildelt",
    "Tildelt",
  ],
  driving: [
    "Yolda",
    "On the way",
    "Unterwegs",
    "В пути",
    "På väg",
    "På vei",
    "På vej",
  ],
  met: [
    "Buluşuldu",
    "Met passenger",
    "Fahrgast abgeholt",
    "Встретились",
    "Mött resenären",
    "Møtt passasjeren",
    "Mødt passageren",
  ],
  complete: [
    "Transferi tamamla",
    "Complete ride",
    "Fahrt beenden",
    "Завершить поездку",
    "Avsluta resan",
    "Avslutt turen",
    "Afslut turen",
  ],
  next: ["İlerle", "Next", "Weiter", "Далее", "Nästa", "Neste", "Næste"],
  back: ["Geri", "Back", "Zurück", "Назад", "Tillbaka", "Tilbake", "Tilbage"],
  pickup: [
    "Karşılama",
    "Pickup",
    "Abholung",
    "Встреча",
    "Hämtning",
    "Henting",
    "Afhentning",
  ],
  depart: [
    "Önerilen hareket",
    "Suggested departure",
    "Empfohlene Abfahrt",
    "Рекомендуемый выезд",
    "Föreslagen avresa",
    "Foreslått avreise",
    "Anbefalet afgang",
  ],
  belt: ["Bant", "Belt", "Band", "Лента", "Band", "Bånd", "Bånd"],
  warning: [
    "Planı klinikle teyit et",
    "Confirm with the clinic",
    "Mit Klinik klären",
    "Уточните у клиники",
    "Kontakta kliniken",
    "Kontakt klinikken",
    "Kontakt klinikken",
  ],
  flight: ["Uçuş", "Flight", "Flug", "Рейс", "Flyg", "Fly", "Fly"],
  route: [
    "Haritada aç",
    "Open map",
    "Karte öffnen",
    "Открыть карту",
    "Öppna karta",
    "Åpne kart",
    "Åbn kort",
  ],
  stage: [
    "Durum bildir",
    "Update status",
    "Status melden",
    "Указать этап",
    "Ange status",
    "Oppdater status",
    "Opdater status",
  ],
  waiting: [
    "Bilgi bekleniyor",
    "Awaiting update",
    "Noch keine Meldung",
    "Нет данных",
    "Väntar",
    "Venter",
    "Afventer",
  ],
  collected: [
    "Bagajımı aldım",
    "Bags collected",
    "Gepäck abgeholt",
    "Багаж получен",
    "Bagage hämtat",
    "Bagasje hentet",
    "Bagage hentet",
  ],
  onbelt: [
    "Bagajlar bantta",
    "Baggage on belt",
    "Gepäck auf dem Band",
    "Багаж на ленте",
    "Bagage på bandet",
    "Bagasje på båndet",
    "Bagage på båndet",
  ],
  lastbag: [
    "Son bagaj",
    "Last bag",
    "Letztes Gepäckstück",
    "Последний багаж",
    "Sista väskan",
    "Siste bagasje",
    "Sidste taske",
  ],
  touched: [
    "Uçak indi",
    "Landed",
    "Gelandet",
    "Самолёт приземлился",
    "Landat",
    "Landet",
    "Landet",
  ],
  confirm: [
    "Konumlar silinsin ve transfer kapansın mı?",
    "End ride and delete locations?",
    "Fahrt beenden und Standorte löschen?",
    "Завершить и удалить геоданные?",
    "Avsluta och radera platser?",
    "Avslutt og slett posisjoner?",
    "Afslut og slet positioner?",
  ],
};
const steps = {
  passenger: [
    "waiting",
    "landed",
    "passport",
    "luggage",
    "collected",
    "exit",
    "arrived",
  ],
  driver: ["assigned", "driving", "arrived", "met", "complete"],
};
const word = (k) =>
  opsText[k][["tr", "en", "de", "ru", "sv", "no", "da"].indexOf(language)];
const clock = (time) =>
  new Date(time).toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  });
const day = (time) =>
  new Date(time).toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Europe/Istanbul",
  });
const stamp = (time) => day(time) + " · " + clock(time);
function flightPanel(info, role) {
  const { flight: f, plan } = info;
  if (!f) return "";
  return (
    '<div class="ticket"><div><b>' +
    esc(f.number) +
    " · " +
    esc(f.city) +
    "</b><span>" +
    esc(f.terminal) +
    " / AYT</span></div><div>" +
    word("flight") +
    " · " +
    day(f.eta) +
    " <span>" +
    (f.eta !== f.scheduled ? "<s>" + clock(f.scheduled) + "</s> " : "") +
    clock(f.eta) +
    " TRT</span></div>" +
    "<div>" +
    (info.stale
      ? ""
      : esc(
          {
            "Baggage On Belt": word("onbelt"),
            "Last Bag": word("lastbag"),
            Landed: word("touched"),
            Expected: word("expected"),
          }[f.status] || f.status,
        )) +
    "<b>" +
    (!info.stale && f.belt ? word("belt") + " " + esc(f.belt) : "") +
    "</b></div>" +
    (!plan ? "<strong>⚠ " + word("warning") + "</strong>" : "") +
    (info.demo
      ? "<small>Demo</small>"
      : '<a target="_blank" rel="noreferrer" href="https://www.antalya-airport.aero/passengers-visitors/flight-info/international-arrivals">AYT ↗ · ' +
        clock(info.checked) +
        " TRT</a>") +
    "</div>"
  );
}
function progress(role, me) {
  if (role === "driver") return driverProgress(me);
  const list = steps[role],
    n = me.stage;
  return (
    '<div class="progress"><div class="eyebrow">' +
    word("stage") +
    " · " +
    n +
    "/" +
    (list.length - 1) +
    '</div><div class="segments">' +
    list
      .slice(1)
      .map((_, i) => '<i class="' + (i < n ? "filled" : "") + '"></i>')
      .join("") +
    '</div><div class="row">' +
    (n ? btn("back", word("back"), "minus") : "") +
    (n < list.length - 1
      ? btn("advance", word(list[n + 1]), "arrow-right", "move")
      : "") +
    "</div></div>"
  );
}
function clinicForm() {
  return `<div class="chapter">${icon("plane-landing")}Uçuş ve buluşma</div>
 <div class="row route"><label>Gelen uçuş<select name="flight"><option value="">Uçuş seç (isteğe bağlı)</option></select></label>
 <label>Terminal<select name="terminal"><option>T2</option><option>T1</option></select></label></div>
 <div id="estimate"></div>
 <button type="button" class="selected" data-act="focus">${icon("map-pin")}<span id="selected">T2 · Haritadan nokta seç</span>${icon("locate-fixed")}</button>
 <details class="config"><summary>${icon("clock")}Süreler <span id="summary">30 / 10 / 4 dk</span></summary>
 <div class="row" id="timing"><label>İniş payı (dk)<input type="number" min="0" max="180" required name="buffer" value="30"></label><label>Araç (dk)<input type="number" min="1" max="180" required name="travel" value="10"></label><label>Yaya (dk)<input type="number" min="1" max="45" required name="walk" value="4"></label></div></details>`;
}
let flights = [];
async function populateFlights() {
  const select = $("[name=flight]");
  try {
    const b = await api("flights");
    if (!select.isConnected) return;
    flights = b.rows;
    for (const f of flights)
      select.add(
        new Option(
          f.number + " · " + clock(f.eta) + " · " + f.city + " · " + day(f.eta),
          f.id,
        ),
      );
    if (!flights.length) throw Error();
  } catch {
    select.options[0].text = "Pano çevrimdışı";
  }
}
function estimate() {
  $("#summary").textContent =
    ["buffer", "travel", "walk"]
      .map((k) => $("[name=" + k + "]").value || "–")
      .join(" / ") + " dk";
  const f = flights.find((x) => x.id === $("[name=flight]").value);

  $("#estimate").textContent = !f
    ? ""
    : /cancel|divert/i.test(f.status)
      ? "Uçuş iptal edildi veya yönlendirildi."
      : f.terminal !== terminal
        ? "Terminal değişti. Uçuşu teyit et."
        : f.city +
          " · Karşılama " +
          stamp(f.eta + 60000 * Number($("[name=buffer]").value)) +
          " · " +
          f.status;
}
function saved() {
  try {
    return JSON.parse(sessionStorage.getItem("transfers") || "[]");
  } catch {
    return [];
  }
}
function remember(id, key) {
  try {
    sessionStorage.setItem(
      "transfers",
      JSON.stringify(
        [{ id, key }, ...saved().filter((x) => x.id !== id)].slice(0, 24),
      ),
    );
  } catch {}
}
function displayBoard(el, items, { rows, checked }) {
  $("#demoBoard").hidden = rows.length > 0;
  if (!rows.length) {
    el.replaceChildren();
    return;
  }
  if (!el.querySelector(".dispatchList")) {
    el.innerHTML = `<div class="boardHead"><h2>Transfer takibi</h2><small></small></div>
 <div class="boardTabs"><button type="button" aria-pressed="true">Tümü</button><button type="button" aria-pressed="false">Öncelikli</button><button type="button" aria-pressed="false">Onay</button></div>
 <div class="dispatchList"></div>`;
  }
  const tabs = [...el.querySelectorAll("button")],
    list = el.querySelector(".dispatchList");
  el.querySelector("small").textContent = "Son kontrol " + clock(checked);
  const groups = [
    rows,
    rows.filter((r) => r.priority <= 1),
    rows.filter((r) => r.pending),
  ];
  function show(index) {
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", i === index));
    if (list.dataset.index !== String(index)) list.scrollTop = 0;
    const focused = document.activeElement?.dataset.transfer;
    const html =
      groups[index]
        .map((r) => {
          const item = currentDesk
            ? { id: r.id, key: "desk" }
            : items.find((i) => i.id === r.id);
          const url =
            "#" +
            encodeURIComponent(item.id) +
            "." +
            encodeURIComponent(item.key) +
            ".clinic";
          const stage =
            r.verifiedAt != null
              ? r.label
              : r.pending
                ? "Onay bekliyor"
                : "Yolcu · " +
                  word(steps.passenger[r.passengerStage]) +
                  "<br>Şoför · " +
                  (r.driverDeclined
                    ? "Reddetti"
                    : word(
                        !r.driverStage && r.driverAccepted
                          ? "accepted"
                          : steps.driver[r.driverStage],
                      ));
          const slot = r.verifiedAt ?? r.pickup ?? r.passengerETA;
          const slotLabel =
            r.verifiedAt != null
              ? "Teyit"
              : r.driverDeclined
                ? "Yolcu"
                : "Buluşma";
          return `<a href="${url}" data-transfer="${esc(r.id)}" class="dispatchRow priority${r.priority}">
 <span class="slot">${slot ? "<small>" + slotLabel + "</small>" + clock(slot) : "—"}<small>${slot ? day(slot) : "Saat yok"}</small></span>
 <span><b>${esc(r.flight || "Transfer")} · ${esc(r.terminal)}</b>${r.externalId ? "<small>CRM · " + esc(r.externalId) + "</small>" : ""}${r.driverDeclined ? "" : "<small>" + esc(r.driver) + " · " + esc(r.plate) + "</small>"}${stage === r.label ? "" : "<small>" + stage + "</small>"}</span>
 <span class="actionLabel"><b>${esc(r.label)}</b>${r.detail ? "<small>" + esc(r.detail) + "</small>" : ""}</span>${icon("arrow-right")}</a>`;
        })
        .join("") || "<p>Bu grupta transfer yok.</p>";
    if (list.dataset.index !== String(index) || list.lastMarkup !== html) {
      list.innerHTML = html;
      list.lastMarkup = html;
      list.dataset.index = index;
      if (focused)
        [...list.querySelectorAll("a")]
          .find((a) => a.dataset.transfer === focused)
          ?.focus({ preventScroll: true });
    }
  }
  tabs.forEach((tab, i) => {
    tab.textContent =
      ["Tümü", "Öncelikli", "Onay"][i] + " · " + groups[i].length;
    tab.onclick = () => show(i);
  });
  show(Number(list.dataset.index || 0));
}
let boardRequest = 0;
// Set by the shared demo link. Opens the examples once access is known.
let autoDemo = false;
// Three views of one example transfer, for someone seeing the product first.
async function startTour(item) {
  const { invites } = await api("read", item);
  sessionStorage.setItem("tour", JSON.stringify({ ...item, invites }));
  tourView();
}
function tourView() {
  let tour;
  try {
    tour = JSON.parse(sessionStorage.getItem("tour"));
  } catch {}
  const box = $("#tour");
  if (!box || !tour || !saved().some((i) => i.id === tour.id)) return;
  const card = (role, key, image, title, text) =>
    `<a href="/#${esc([tour.id, key, role].join("."))}${role === "clinic" ? "" : '.tr" target="_blank" rel="noreferrer'}">${icon(image)}<span><b>${title}</b><small>${text}</small></span>${icon("arrow-right")}</a>`;
  box.innerHTML = `<div class="tour"><div class="eyebrow">Tanıtım sayfası</div>
    <h1>Bu bir demodur</h1>
    <p>Üç rolü deneyebilmeniz için hazırlandı. Gerçek kullanımda bu bölüm yoktur, herkes yalnız kendi ekranını görür. Hasta ve şoför ekranları yeni sekmede açılır.</p>
    <div class="tourCards">
    ${card("clinic", tour.key, "users", "Klinik sekreteri", "Uçuşu, aracı ve bekleme süresini izler")}
    ${card("passenger", tour.invites.passenger, "person-standing", "Hasta", "İndiğini, bagajını aldığını bildirir")}
    ${card("driver", tour.invites.driver, "car-front", "Şoför", "Kaydırarak görevi kabul eder, yola çıkar")}
    </div><small>Demodaki kişiler, uçuşlar ve konumlar kurgusaldır.</small></div>`;
}
async function refreshBoard(force = false) {
  const el = $("#board");
  if (!el || (!force && el.dataset.loading)) return;
  const seq = ++boardRequest;
  const items = saved();
  el.dataset.loading = "true";
  try {
    const result = await api("dispatch", { items });
    if (el.isConnected && seq === boardRequest) {
      guest = !!result.guest;
      if (access !== "granted") {
        access = "granted";
        currentDesk = result.desk;
        deskProfile(result.desk);
        map.setView(pin, 17, { animate: false });
        render();
        if (autoDemo && !result.rows.length) $("#demoBoard").click();
        autoDemo = false;
        return;
      }
      deskProfile(result.desk);
      displayBoard(el, items, result);
      if (
        !currentDesk &&
        items.length &&
        !result.rows.length &&
        JSON.stringify(saved()) === JSON.stringify(items)
      )
        sessionStorage.removeItem("transfers");
    }
  } catch (e) {
    if (e.status === 401 && el.isConnected && seq === boardRequest) {
      const expired = access === "granted" && !busy;
      access = "login";
      deskProfile(null);
      if (dialog.open) dialog.close();
      render();
      notice.textContent = expired
        ? "Oturum sona erdi. Devam etmek için yeniden giriş yap."
        : "";
      return;
    }
    if (el.isConnected && seq === boardRequest)
      el.innerHTML =
        '<p role="status">Takip paneli güncellenemedi. Yeniden bağlanılıyor…</p>';
  } finally {
    if (seq === boardRequest) delete el.dataset.loading;
  }
}
function timingCard(info, role, people) {
  const p = info.plan;
  if (!p || (p.action === "unassigned" && role === "clinic")) return "";
  const traveler = role === "passenger",
    a = people?.[role];
  const row = (name, value) =>
    "<div><span>" + name + "</span><b>" + value + "</b></div>";
  let html = '<article class="dispatch ' + p.action + '" aria-live="polite">';
  if (people && !traveler)
    html +=
      "<h2>" +
      word(p.action) +
      (p.left > 0 ? " · " + p.left + " " + word("minute") : "") +
      "</h2>";
  if (p.action === "verify" && traveler)
    html += "<h2>" + word("verify") + "</h2>";
  if (p.pickup != null && p.action !== "met")
    html += row(word("forecast"), stamp(p.pickup));
  if (p.waitingRole)
    html +=
      '<div class="waitEstimate"><span>' +
      roleName(p.waitingRole) +
      " · " +
      word("waitEstimate") +
      "</span><b>≈ " +
      p.wait +
      " " +
      word("minute") +
      "</b></div>";
  if (!traveler && p.depart != null && p.action !== "go")
    html += row(word("depart"), clock(p.depart));
  if (!traveler && p.action !== "met") {
    if (!people?.driver.arrived && (role === "clinic" || a?.stage))
      html += row(word("driveETA"), p.drive);
    if (p.passengerETA != null)
      html += row(
        roleName("passenger") +
          " · " +
          (p.source === "reported"
            ? word("reported")
            : p.source === "flight"
              ? word("flight")
              : word(steps.passenger[people?.passenger.stage || 0])),
        clock(p.passengerETA),
      );
    if (p.driverETA != null)
      html += row(
        roleName("driver") +
          " · " +
          word(people?.driver.arrived ? "arrived" : "due"),
        clock(p.driverETA),
      );
    if (role === "clinic" && p.shift)
      html += row(
        "Uçuş planına göre yolcu",
        (p.shift > 0 ? "+" : "") + p.shift + " dk",
      );
  }
  if (traveler && p.action !== "met" && p.driverETA != null)
    html += row(
      roleName("driver") +
        " · " +
        word(people?.driver.arrived ? "arrived" : "due"),
      clock(p.driverETA),
    );
  if (people && a) html += progress(role, a);
  if (a && !a.arrived && p.action !== "met") {
    html +=
      "<fieldset><legend>" +
      (role === "driver" && !a.stage
        ? word("driveETA") + " · " + p.drive
        : word("pointETA")) +
      "</legend>";
    for (const n of [3, 5, 10, 15, 20, 30])
      html +=
        '<button data-act="eta-' +
        n +
        '" aria-pressed="' +
        (a.minutes === n) +
        '">' +
        n +
        "</button>";
    html += "</fieldset>";
    if (a.minutes != null)
      html +=
        "<div><small>" +
        word("reported") +
        " · " +
        clock(a.reported) +
        " + " +
        a.minutes +
        " " +
        word("minute") +
        '</small><button data-act="eta-auto">' +
        word("auto") +
        "</button></div>";
  }
  return html + "</article>";
}
