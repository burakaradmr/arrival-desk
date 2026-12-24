// Access to a clinic desk is checked by the server's device cookie.
let currentDesk = null;
const deskButton = document.querySelector("#deskButton"),
  dialog = document.querySelector("#deskDialog");
let busy = false,
  codeTimer;
function deskProfile(next) {
  const prior = currentDesk;
  currentDesk = next;
  if (prior?.id !== next?.id) {
    if (dialog.open && !busy) dialog.close();
    if (prior && !busy)
      notice.textContent =
        "Klinik masası oturumu değişti. Devam etmeden önce masayı kontrol et.";
  }
  deskButton.querySelector("span").textContent = next?.name || "Klinik masası";
  deskButton.classList.toggle("connected", !!next);
  if (
    dialog.open &&
    next?.count > prior?.count &&
    $("#pairing")?.querySelector("b")
  ) {
    clearTimeout(codeTimer);
    $("#pairing").textContent = "Cihaz bağlandı.";
  }
  if (dialog.open && next && $("#deviceCount"))
    $("#deviceCount").textContent = next.count + " cihaz";
}
function deskView(mode) {
  clearTimeout(codeTimer);
  const d = currentDesk;
  let content;
  if (d) {
    content = `<div class="deviceInfo">${icon("users")}<div><b id="deviceCount">${d.count} cihaz</b><small>${d.owner ? "Ana cihaz" : "Bağlı cihaz"} · Bu tarayıcı</small></div></div>
   <p>Bu masadaki açık transferleri tüm bağlı cihazlar görebilir ve yönetebilir. Bu cihazın oturumu 7 gün geçerlidir.</p>
   ${
     d.owner
       ? `<button type="button" class="primary" data-desk="deskPair">Cihaz bağla ${icon("plus")}</button>
   <div id="pairing" aria-live="polite"></div>
   <button type="button" class="secondary" data-desk="deskRevoke">Diğer cihazların erişimini kaldır</button>`
       : ""
   }
   <button type="button" class="secondary" data-mode="crm">CRM bağlantısı ${icon("arrow-right")}</button>
   <button type="button" class="end" data-desk="deskLeave">Bu cihazdan çık</button>`;
  } else {
    const joining = mode === "join";
    content = `<div class="deskModes"><button type="button" data-mode="create" aria-pressed="${!joining}">Yeni masa</button><button type="button" data-mode="join" aria-pressed="${joining}">Kodla katıl</button></div>
   ${
     joining
       ? `<p>Ana cihazda klinik masasını açıp <b>Cihaz bağla</b> düğmesine bas. Oluşan 12 karakterli kodu aşağıya gir.</p>
     <label>Eşleştirme kodu<input name="code" placeholder="AB12 CD34 EF56" autocomplete="one-time-code" maxlength="24" required></label>
     <button class="primary" data-desk="deskJoin">Masaya katıl</button>`
       : `<p>Açık transferler sunucuda saklanır. Bu tarayıcıdan ve bağladığın cihazlardan takibe devam edebilirsin.</p>
     <label>Masa adı<input name="name" placeholder="Örn. Antalya Klinik" maxlength="40" autocomplete="off" required></label>
     ${saved().length ? `<p class="carry">Bu sekmedeki açık transferler masaya taşınacak. Eski klinik bağlantıları kapanacak. Şoför ve yolcu davetleri geçerli kalacak.</p>` : ""}
     <button class="primary" data-desk="deskCreate">${saved().length ? "Masayı oluştur ve taşı" : "Masa oluştur"}</button>`
   }
     <footer>Oturum 7 gün açık kalır. Yalnızca güvendiğin cihazları kullan.</footer>`;
  }
  dialog.innerHTML = `<form id="deskForm"><div class="deskHeading"><div class="eyebrow">Arrival Desk</div><button type="button" data-mode="close" aria-label="Kapat">${icon("x")}</button></div>
 <h2 id="deskTitle">${d ? esc(d.name) : "Klinik masası"}</h2>${content}<div id="deskError" role="alert"></div></form>`;
}
deskButton.onclick = () => {
  deskView();
  dialog.showModal();
};
dialog.onclose = () => {
  clearTimeout(codeTimer);
  dialog.replaceChildren();
};
dialog.onclick = (event) => {
  const button = event.target.closest("button");
  if (!button || busy) return;
  if (button.dataset.mode === "close") return dialog.close();
  if (button.dataset.mode === "crm") return crmView();
  if (button.dataset.mode) return deskView(button.dataset.mode);
  if (button.type === "button") deskAction(button.dataset.desk);
};
dialog.onsubmit = (event) => {
  event.preventDefault();
  if (!busy)
    deskAction(
      event.submitter?.dataset.desk ||
        ($("#deskForm [name=code]") ? "deskJoin" : "deskCreate"),
    );
};
async function deskAction(action) {
  const form = $("#deskForm");
  if (
    action === "deskLeave" &&
    !confirm(
      currentDesk.owner
        ? "Bu cihazdan çıkarsan ana cihaz yetkisini geri alamazsın. Diğer cihazlar oturumları bitene kadar bağlı kalır. Çıkılsın mı?"
        : "Bu cihazdan çıkılsın mı? Tekrar bağlanmak için yeni kod gerekir.",
    )
  )
    return;
  if (
    action === "deskRevoke" &&
    !confirm(
      "Diğer tüm cihazların masa erişimi ve bekleyen kod iptal edilsin mi?",
    )
  )
    return;
  const data = Object.fromEntries(new FormData(form));
  if (action === "deskCreate") data.items = saved();
  if (currentDesk) data.deskId = currentDesk.id;
  const error = $("#deskError");
  error.textContent = "";
  busy = true;
  for (const button of dialog.querySelectorAll("button"))
    button.disabled = true;
  try {
    if (["deskCreate", "deskJoin"].includes(action)) await api("deskPrepare");
    const result = await api(action, data);
    if (action === "deskCreate")
      try {
        sessionStorage.removeItem("transfers");
      } catch {}
    if (action === "deskPair") {
      if (!form.isConnected) return;
      const box = $("#pairing");
      box.innerHTML = `<b>${result.code.match(/.{4}/g).join(" ")}</b><small>5 dakika geçerli · Tek kullanım</small><p>Diğer cihazda Klinik masası → Kodla katıl yolunu izle. Kodu sadece klinik ekibinle paylaş.</p>`;
      clearTimeout(codeTimer);
      codeTimer = setTimeout(() => {
        box.textContent = "Kodun süresi doldu. Yeni kod oluşturabilirsin.";
      }, 300000);
      return;
    }
    if (!form.isConnected) return;
    dialog.close();
    await refreshBoard(true);
    if (["deskCreate", "deskJoin"].includes(action) && !currentDesk)
      notice.textContent =
        "Masa doğrulanamadı. Tarayıcı çerezlerini ve bağlantıyı kontrol et.";
  } catch (e) {
    error.textContent =
      e.status === 412
        ? "Çerezlere izin verip yeniden dene. Transferler ve kod korunuyor."
        : e.status === 429
          ? "Çok fazla deneme. Bir dakika sonra tekrar dene."
          : action === "deskJoin" && e.status === 403
            ? "Kod geçersiz, kullanılmış veya süresi dolmuş."
            : action === "deskPair" && e.status === 409
              ? "Altı cihaz bağlı. Yeni cihaz için önce bağlantıları kaldır."
              : e.message;
  } finally {
    busy = false;
    for (const button of dialog.querySelectorAll("button"))
      button.disabled = false;
  }
}
