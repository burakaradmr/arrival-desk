export const airportURL =
  "https://www.antalya-airport.aero/passengers-visitors/flight-info/international-arrivals";
export function parseBoard(html) {
  const rows = [];
  for (const [, row] of html.matchAll(
    /<tr class="status_[^"]*">([\s\S]*?)<\/tr>/g,
  )) {
    const get = (k) =>
      row
        .match(
          new RegExp(
            '<td class="' + k + '(?: withbg)?">\\s*<span>([^<]*)</span>',
          ),
        )?.[1]
        .trim() || "";
    const number = get("flightnum")
      .replace(/\/\w+ /, " ")
      .replaceAll(" ", "");
    const [dd, mm, yyyy] = get("date").split(".");
    const date = [yyyy, mm, dd].join("-");
    const scheduled = Date.parse(
      date + "T" + get("time scheduled") + ":00+03:00",
    );
    const terminal = get("terminal");
    if (
      !Number.isFinite(scheduled) ||
      !number ||
      !["T1", "T2"].includes(terminal)
    )
      continue;
    let eta = Date.parse(date + "T" + get("time estimated") + ":00+03:00");
    if (!Number.isFinite(eta)) eta = scheduled;
    if (Math.abs(eta - scheduled) > 43200000)
      eta -= Math.sign(eta - scheduled) * 86400000;
    rows.push({
      id: number + "-" + scheduled,
      number,
      scheduled,
      eta,
      terminal,
      city: get("from").replaceAll("&amp;", "&"),
      belt: get("belt"),
      status: get("status"),
    });
  }
  return rows;
}
async function loadBoard() {
  const r = await fetch(airportURL, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw Error("status " + r.status);
  const rows = parseBoard(await r.text());
  if (!rows.length) throw Error("empty");
  return rows;
}
// The airport site resets a connection now and then. Try twice, then keep the
// last reading for ten minutes, because an empty board looks like every tracked
// flight disappeared. checked is null only when there is nothing recent.
export function createBoard(load = loadBoard, now = Date.now) {
  let current,
    last = null,
    until = 0;
  return () => {
    if (now() >= until) {
      until = now() + 120000;
      current = load()
        .catch(() => load())
        .then(
          (rows) => (last = { rows, checked: now() }),
          () => {
            until = now() + 15000;
            return last && now() - last.checked < 600000
              ? last
              : { rows: [], checked: null };
          },
        );
    }
    return current;
  };
}
export const board = createBoard();
export function schedule(flight, buffer, travel) {
  if (!flight || /cancel|divert/i.test(flight.status)) return null;
  const pickup = flight.eta + buffer * 60000;
  return { pickup, depart: pickup - travel * 60000 };
}
