const crmFields = [
  [
    "externalId",
    "Transfer kodu",
    [
      "id",
      "bookingid",
      "transferid",
      "referans",
      "rezervasyonno",
      "transferkodu",
    ],
  ],
  ["driver", "Şoför", ["şoför", "sürücü", "drivername", "şoföradı"]],
  ["plate", "Plaka", ["plaka", "licenseplate", "araçplakası"]],
  ["terminal", "Terminal", []],
  ["lat", "Enlem", ["latitude", "enlem"]],
  ["lng", "Boylam", ["longitude", "lon", "boylam"]],
  ["flight", "Uçuş", ["uçuş", "uçuşno", "flightnumber"]],
  ["vehicleClass", "Sınıf", ["sınıf", "araçsınıfı"]],
  ["vehicle", "Araç", ["model", "araç"]],
  ["travel", "Araç (dk)", []],
  ["walk", "Yaya (dk)", []],
  ["buffer", "İniş payı (dk)", []],
];
const crmErrors = {
  fields: "Alanları kontrol et.",
  externalId:
    "Transfer kodu harf veya rakamla başlamalı. İngilizce harf, rakam, nokta, alt çizgi ve tire kullan.",
  driver: "Şoför adını kontrol et.",
  plate: "Plakayı kontrol et.",
  pin: "T1 veya T2 ile buluşma koordinatlarını kontrol et.",
  terminal: "Terminal T1 veya T2 olmalı.",
  flight: "Uçuş panosunda tek bir uygun kayıt bulunamadı.",
  conflict: "Bu kod daha önce farklı bilgilerle kullanıldı.",
  duplicate: "Dosyada aynı transfer kodu iki kez var.",
  vehicleClass: "Araç sınıfı van, sedan veya suv olmalı.",
  capacity: "Transfer sınırına ulaşıldı.",
};
function downloadCsv(filename, rows) {
  const text = rows
    .map((row) =>
      row
        .map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"')
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function crmView() {
  const deskId = currentDesk.id;
  const owner = currentDesk.owner;
  dialog.innerHTML = `<div id="crmView"><div class="deskHeading"><button type="button" data-mode="home">${icon("arrow-right")} Masaya dön</button><button type="button" data-mode="close" aria-label="Kapat">${icon("x")}</button></div>
 <h2 id="deskTitle">CRM bağlantısı</h2>
 ${owner ? '<div class="deskModes"><button type="button" data-crm="csv" aria-pressed="true">CSV aktarımı</button><button type="button" data-crm="api" aria-pressed="false">API bağlantısı</button></div>' : ""}
 <div id="crmCsv">
 <p>En fazla 50 transfer içeren UTF-8 CSV dosyanı seç. Yalnızca eşleştirdiğin sütunlar gönderilir.</p>
 <button type="button" class="template" data-crm="sample">Örnek CSV indir ↓</button>
 <label class="upload">Transfer dosyası<input type="file" id="crmFile" accept=".csv,text/csv"></label>
 <div id="mapping"></div>
 <button type="button" class="secondary" data-crm="export">CRM durumlarını indir</button>
 </div>
 <div id="crmApi" hidden><p>CRM sunucundan transfer oluştur ve durumunu sorgula. Anahtarı yalnızca güvendiğin sunucuda sakla.</p>
 <a href="/openapi.json" download="arrival-desk.json">OpenAPI dosyasını indir ↓</a>
 <label>API adresi<input readonly value="${esc(location.origin)}/api/v1/transfers"></label>
 <div id="keyState"></div><div id="keyOnce"></div>
 <label class="batchPin"><input type="checkbox" id="crmApprove"><span>CRM'de onaylanan transferler doğrudan başlasın<small>Kapalıysa her transfer önce bu masada onay bekler. Değişiklik yeni anahtarla geçerli olur.</small></span></label>
 <button type="button" class="primary" data-crm="issue">Anahtar oluştur</button>
 <button type="button" class="end" data-crm="revoke" hidden>Anahtarı iptal et</button>
 </div><div id="deskError" role="alert"></div></div>`;
  const root = $("#crmView"),
    mapping = $("#mapping"),
    error = $("#deskError");
  let table, preview;
  const fixedPin =
    pin !== terminals[terminal]
      ? { terminal, lat: pin.lat, lng: pin.lng }
      : null;
  const send = (action, data = {}) => api(action, { ...data, deskId });
  const button = (action) => root.querySelector('[data-crm="' + action + '"]');
  const reset = () => {
    preview = null;
    if (mapping.firstChild) {
      mapping.querySelector(".preview").textContent = "";
      button("import").hidden = true;
      button("preview").hidden = false;
    }
  };
  const fieldKey = (v) =>
    v
      .trim()
      .toLowerCase()
      .replace(/[\s_\-.\u0307]/g, "");
  $("#crmFile").onchange = async (e) => {
    error.textContent = "";
    mapping.replaceChildren();
    preview = null;
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 512000) {
      error.textContent = "Dosya 500 KB sınırını aşıyor.";
      return;
    }
    try {
      const text = await file.text();
      if (file !== e.target.files[0] || !root.isConnected) return;
      const delimiter = text.split(/[\r\n]/, 1)[0].includes(";") ? ";" : ",";
      const [header, ...lines] = csv_parse_sync.parse(text, {
        delimiter,
        bom: true,
        trim: true,
        skip_empty_lines: true,
      });
      if (
        !lines.length ||
        lines.length > 50 ||
        header.length > 80 ||
        text.includes("\ufffd")
      )
        throw Error();
      table = lines;
      mapping.innerHTML = `<p><b>${lines.length} transfer</b> · Sütunları eşleştir</p>
    ${fixedPin ? `<label class="batchPin"><input type="checkbox" id="usePin"><span>Hepsi için haritadaki ${esc(fixedPin.terminal)} noktasını kullan<small>${fixedPin.lat.toFixed(5)}, ${fixedPin.lng.toFixed(5)}</small></span></label>` : "<small>Koordinatlar yoksa önce haritadan buluşma noktasını seçip dosyayı tekrar aç.</small>"}
    <div class="fields">${crmFields
      .map(([key, label, aliases], i) => {
        const idx = header.findIndex((h) =>
          [fieldKey(key), ...aliases].includes(fieldKey(h)),
        );
        return `<label>${label}${i < 6 ? " *" : ""}<select data-field="${key}" ${i < 6 ? "required" : ""}><option value="">Seçilmedi</option>${header.map((h, n) => '<option value="' + n + '" ' + (n === idx ? "selected" : "") + ">" + esc(h) + "</option>").join("")}</select></label>`;
      })
      .join(
        "",
      )}</div><small>* Zorunlu. Hasta ve tedavi bilgilerini eşleştirme.</small>
    <div class="preview" role="status"></div><button type="button" class="primary" data-crm="preview">Aktarımı kontrol et</button>
    <button type="button" class="primary" data-crm="import" hidden>Onaya gönder</button>`;
    } catch {
      error.textContent =
        "Dosya okunamadı. Başlıklı, virgül veya noktalı virgülle ayrılmış 1–50 satırlık CSV kullan.";
    }
  };
  mapping.onchange = () => {
    const fixed = !!$("#usePin")?.checked;
    for (const input of mapping.querySelectorAll(
      "[data-field=lat],[data-field=lng]",
    ))
      input.disabled = fixed;
    const terminalField = mapping.querySelector("[data-field=terminal]");
    terminalField.required = !fixed;
    reset();
    error.textContent = "";
  };
  function keyState(data) {
    $("#keyState").textContent = data.expires
      ? "Geçerlilik sonu · " +
        stamp(data.expires) +
        " TRT." +
        (currentDesk.account ? "" : " Bu cihazda masa açıldıkça uzar.")
      : "Aktif anahtar yok.";
    $("#crmApprove").checked = !!data.approve;
    button("revoke").hidden = !data.expires;
    button("issue").textContent = data.expires
      ? "Anahtarı yenile"
      : "Anahtar oluştur";
  }
  root.onclick = async (event) => {
    const action = event.target.closest("[data-crm]")?.dataset.crm;
    if (!action || busy) return;
    event.stopPropagation();
    error.textContent = "";
    busy = true;
    const locked = [
      ...root.querySelectorAll(
        "input:not(:disabled), select:not(:disabled),button:not(:disabled)",
      ),
    ];
    function lock() {
      for (const control of locked) control.disabled = true;
    }
    try {
      if (action === "api" || action === "csv") {
        $("#crmApi").hidden = action !== "api";
        $("#crmCsv").hidden = action === "api";
        button("api").setAttribute("aria-pressed", action === "api");
        button("csv").setAttribute("aria-pressed", action === "csv");
        if (action === "api") {
          const result = await send("crmStatus");
          if (root.isConnected) keyState(result);
        }
      } else if (action === "issue" || action === "revoke") {
        if (
          !button("revoke").hidden &&
          !confirm("Mevcut API anahtarı geçersiz olacak. Devam edilsin mi?")
        )
          return;
        const result = await send(
          action === "issue" ? "crmIssue" : "crmRevoke",
          { approve: $("#crmApprove").checked },
        );
        if (!root.isConnected) return;
        keyState(result);
        $("#keyOnce").innerHTML = result.key
          ? '<label>Tek sefer gösterilir<input readonly aria-label="API anahtarı"></label>'
          : "";
        if (result.key) {
          const input = $("#keyOnce input");
          input.value = result.key;
          input.onclick = () => input.select();
          input.select();
        }
      } else if (action === "sample") {
        downloadCsv("arrival-desk-ornek.csv", [
          crmFields.map((f) => f[0]),
          [
            "TEST-001",
            "Deniz",
            "07 DEMO",
            "T2",
            "36.90021",
            "30.80166",
            "",
            "van",
            "V-Class",
            10,
            4,
            30,
          ],
        ]);
      } else if (action === "export") {
        const { rows } = await send("crmExport");
        if (!rows.length) {
          error.textContent = "Henüz CRM transferi yok.";
          return;
        }
        const columns = [
          "externalId",
          "transferId",
          "status",
          "driver",
          "passenger",
          "acceptedAt",
          "verifiedAt",
        ];
        downloadCsv("arrival-desk-durum.csv", [
          columns,
          ...rows.map((r) => columns.map((c) => r[c])),
        ]);
      } else if (action === "preview") {
        const fixed = !!$("#usePin")?.checked;
        const controls = [...mapping.querySelectorAll("select:not(:disabled)")];
        if (controls.some((c) => !c.reportValidity())) return;
        const chosen = controls.filter((c) => c.value !== "");
        if (new Set(chosen.map((c) => c.value)).size !== chosen.length) {
          error.textContent = "Her sütunu yalnızca bir kez eşleştir.";
          return;
        }
        const rows = table.map((line) => {
          const row = Object.fromEntries(
            chosen.map((c) => [c.dataset.field, line[c.value]]),
          );
          if (fixed) {
            row.terminal ||= fixedPin.terminal;
            row.lat = fixedPin.lat;
            row.lng = fixedPin.lng;
          } else {
            for (const k of ["lat", "lng"]) row[k] = row[k].replace(",", ".");
          }
          return row;
        });
        lock();
        const result = await send("crmPreview", { rows });
        if (!root.isConnected) return;
        preview = rows;
        mapping.querySelector(".preview").textContent =
          result.created +
          " yeni transfer · " +
          result.skipped +
          " mevcut kayıt atlanacak. Klinik onayı verilene kadar konumlar gizli.";
        button("preview").hidden = result.created > 0;
        button("import").hidden = !result.created;
      } else if (action === "import" && preview) {
        lock();
        const result = await send("crmImport", { rows: preview });
        if (!root.isConnected) return;
        dialog.close();
        await refreshBoard(true);
        notice.textContent =
          result.created +
          " transfer aktarıldı. " +
          result.skipped +
          " mevcut kayıt atlandı.";
      }
    } catch (e) {
      const { row, error: reason } = e.details || {};
      error.textContent =
        (row ? "Kayıt " + row + " · " : "") +
        (crmErrors[reason] ||
          (reason ? "Alanı kontrol et · " + reason : e.message));
    } finally {
      for (const control of locked) control.disabled = false;
      busy = false;
    }
  };
}
