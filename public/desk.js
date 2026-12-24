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
  deskButton.querySelector("span").textContent =
    next?.name || (guest ? "Klinik girişi" : "Klinik masası");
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
function loginView() {
  panel.innerHTML = `<form id="loginForm">
    <div class="eyebrow">Antalya Havalimanı · AYT</div>
    <h1>Klinik girişi</h1>
    <p>Gelen yolcuyu, şoförü ve uçuşu tek ekrandan takip etmek için kliniğinin hesabıyla giriş yap.</p>
    <label>Kullanıcı adı<input name="login" required maxlength="40" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
    <label>Şifre<input name="password" type="password" required maxlength="200" autocomplete="current-password"></label>
    <div id="loginError" role="alert"></div>
    <button class="primary" type="submit">Giriş yap ${icon("arrow-right")}</button>
    <button class="secondary" type="button">${guest ? "Demoya dön" : "Eşleştirme koduyla bağlan"}</button>
    <footer>Yolcu ve şoförler giriş yapmaz. Klinikten gelen bağlantıyı açmaları yeterlidir.</footer>
  </form>`;
  // Both terminals. On a wide screen the form covers the left of the map.
  map.setView([36.9065, innerWidth > 850 ? 30.789 : 30.802], 15, {
    animate: false,
  });
  const form = $("#loginForm"),
    error = $("#loginError"),
    submit = form.querySelector("[type=submit]");
  form.querySelector("[type=button]").onclick = () => {
    if (guest) {
      access = null;
      return render();
    }
    deskView("join");
    dialog.showModal();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (submit.disabled) return;
    submit.disabled = true;
    error.textContent = "";
    notice.textContent = "";
    try {
      await api("login", Object.fromEntries(new FormData(form)));
      access = null;
      render();
      // A browser that drops the cookie comes straight back to this page.
      setTimeout(() => {
        if (access === "login" && !notice.textContent)
          notice.textContent =
            "Oturum açılamadı. Tarayıcıda çerezlere izin verip yeniden dene.";
      }, 1500);
    } catch (e) {
      error.textContent =
        e.status === 403
          ? "Kullanıcı adı veya şifre hatalı."
          : e.status === 429
            ? "Çok fazla deneme yapıldı. 15 dakika sonra tekrar dene."
            : "Bağlantı kurulamadı. Tekrar dene.";
      submit.disabled = false;
      form.elements.password.select();
    }
  };
}
function passwordView() {
  dialog.innerHTML = `<form id="deskForm"><div class="deskHeading"><button type="button" data-mode="home">${icon("arrow-right")} Masaya dön</button><button type="button" data-mode="close" aria-label="Kapat">${icon("x")}</button></div>
    <h2 id="deskTitle">Şifre değiştir</h2>
    <input name="username" autocomplete="username" value="${esc(currentDesk.name)}" hidden>
    <label>Mevcut şifre<input name="password" type="password" required maxlength="200" autocomplete="current-password"></label>
    <label>Yeni şifre <small>En az 10 karakter</small><input name="next" type="password" required minlength="10" maxlength="200" autocomplete="new-password"></label>
    <p>Bu tarayıcı açık kalır. Diğer cihazlar yeni şifreyle tekrar giriş yapar.</p>
    <button class="primary" data-desk="password">Şifreyi değiştir</button>
    <div id="deskError" role="alert"></div></form>`;
}
function deskView(mode) {
  clearTimeout(codeTimer);
  const d = currentDesk;
  let content;
  if (d) {
    content = `<div class="deviceInfo">${icon("users")}<div><b id="deviceCount">${d.count} cihaz</b><small>${d.account && d.owner ? "Klinik hesabı" : d.owner ? "Ana cihaz" : "Bağlı cihaz"} · Bu tarayıcı</small></div></div>
   <p>Bu masadaki açık transferleri tüm bağlı cihazlar görebilir ve yönetebilir. Oturum haftada en az bir kez açıldıkça uzar.</p>
   ${
     d.owner
       ? `<button type="button" class="primary" data-desk="deskPair">Cihaz bağla ${icon("plus")}</button>
   <div id="pairing" aria-live="polite"></div>
   <button type="button" class="secondary" data-desk="deskRevoke">Diğer cihazların erişimini kaldır</button>`
       : ""
   }
   <button type="button" class="secondary" data-mode="crm">CRM bağlantısı ${icon("arrow-right")}</button>
   ${d.account && d.owner ? '<button type="button" class="secondary" data-mode="password">Şifre değiştir</button>' : ""}
   <button type="button" class="end" data-desk="deskLeave">${d.account && d.owner ? "Çıkış yap" : "Bu cihazdan çık"}</button>`;
  } else {
    const joining = mode === "join";
    content = `<div class="deskModes" ${access === "login" ? "hidden" : ""}><button type="button" data-mode="create" aria-pressed="${!joining}">Yeni masa</button><button type="button" data-mode="join" aria-pressed="${joining}">Kodla katıl</button></div>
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
     <footer>Yalnızca güvendiğin cihazları kullan.</footer>`;
  }
  dialog.innerHTML = `<form id="deskForm"><div class="deskHeading"><div class="eyebrow">Arrival Desk</div><button type="button" data-mode="close" aria-label="Kapat">${icon("x")}</button></div>
 <h2 id="deskTitle">${d ? esc(d.name) : "Klinik masası"}</h2>${content}<div id="deskError" role="alert"></div></form>`;
}
deskButton.onclick = () => {
  if (guest && !currentDesk) {
    access = "login";
    notice.textContent = "";
    return render();
  }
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
  if (button.dataset.mode === "password") return passwordView();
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
      currentDesk.account && currentDesk.owner
        ? "Bu tarayıcıdan çıkış yapılsın mı? Açık transferler korunur."
        : currentDesk.owner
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
    delete data.username;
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
    if (action === "password") {
      notice.textContent = "Şifre değiştirildi.";
      return;
    }
    if (access === "login") {
      access = null;
      return render();
    }
    await refreshBoard(true);
    if (["deskCreate", "deskJoin"].includes(action) && !currentDesk)
      notice.textContent =
        "Masa doğrulanamadı. Tarayıcı çerezlerini ve bağlantıyı kontrol et.";
  } catch (e) {
    error.textContent =
      e.status === 412
        ? "Çerezlere izin verip yeniden dene. Transferler ve kod korunuyor."
        : e.status === 429
          ? action === "password"
            ? "Çok fazla deneme yapıldı. 15 dakika sonra tekrar dene."
            : "Çok fazla deneme. Bir dakika sonra tekrar dene."
          : action === "password" && [403, 422].includes(e.status)
            ? e.status === 403
              ? "Mevcut şifre hatalı."
              : "Yeni şifre en az 10 karakter olmalı."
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
