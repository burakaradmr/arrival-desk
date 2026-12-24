// Introduction page. It is not part of the app: it prepares one example
// transfer and links to the screens the clinic, patient and driver really use.
const tip = document.querySelector("#tip");
async function api(action, body) {
  const r = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, action }),
  });
  if (!r.ok) throw Error(r.status);
  return r.json();
}
async function current() {
  try {
    const kept = JSON.parse(sessionStorage.getItem("sunum"));
    // The example flights have just landed. Later their times look wrong.
    if (Date.now() - kept.created > 30 * 60000) return null;
    const state = await api("read", kept.item);
    return state.invites && { item: kept.item, invites: state.invites };
  } catch {
    return null;
  }
}
async function prepare() {
  let shown = await current();
  if (!shown) {
    const { items } = await api("dispatchDemo", {});
    // Still waiting for the clinic, so the visitor approves it.
    const item = items[2];
    const { invites } = await api("read", item);
    sessionStorage.setItem("transfers", JSON.stringify(items));
    sessionStorage.setItem(
      "sunum",
      JSON.stringify({ created: Date.now(), item }),
    );
    shown = { item, invites };
  }
  const { item, invites } = shown;
  for (const [role, key, lang] of [
    ["clinic", item.key, ""],
    ["passenger", invites.passenger, ".tr"],
    ["driver", invites.driver, ""],
  ])
    document.querySelector(`[data-role=${role}]`).href =
      `/#${item.id}.${key}.${role}${lang}`;
}
let working = false;
async function refresh() {
  if (working || document.hidden) return;
  working = true;
  try {
    await prepare();
  } catch {
    tip.textContent = "Ekranlar şu an açılamadı. Sayfayı birazdan yenileyin.";
  }
  working = false;
}
document.querySelector("#again").onclick = async (e) => {
  const button = e.currentTarget;
  button.disabled = true;
  sessionStorage.removeItem("sunum");
  await refresh();
  button.textContent = "Hazır, yeni karşılama onay bekliyor";
  setTimeout(() => {
    button.textContent = "Baştan başla";
    button.disabled = false;
  }, 2500);
};
document.addEventListener("visibilitychange", refresh);
refresh();
