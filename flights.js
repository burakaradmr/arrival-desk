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
let cached,
  until = 0;
export function board() {
  if (Date.now() >= until) {
    until = Date.now() + 120000;
    cached = fetch(airportURL, { signal: AbortSignal.timeout(7000) })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const rows = parseBoard(await r.text());
        if (!rows.length) throw Error();
        return { rows, checked: Date.now() };
      })
      .catch(() => ({ rows: [], checked: null }));
  }
  return cached;
}
export function schedule(flight, buffer, travel) {
  if (!flight || /cancel|divert/i.test(flight.status)) return null;
  const pickup = flight.eta + buffer * 60000;
  return { pickup, depart: pickup - travel * 60000 };
}
