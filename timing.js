import { schedule } from "./flights.js";
const minute = 60000;
// Pilot assumptions, not measured airport statistics. The last two stages
// use the clinic's walking estimate instead of scaling a baggage delay.
export function remaining(stage, buffer, walk) {
  switch (stage) {
    case 1:
      return Math.max(walk + 2, buffer);
    case 2:
      return Math.max(walk + 2, Math.round(buffer * 0.7));
    case 3:
      return Math.max(walk + 2, Math.round(buffer * 0.4));
    case 4:
      return walk + 2;
    case 5:
      return walk;
    case 6:
      return 0;
    default:
      return null;
  }
}
export function timing(info, people, now) {
  const { flight, terminal, buffer, travel, walk, stale } = info;
  const baseline = schedule(flight, buffer, travel);
  if (flight && (stale || flight.terminal !== terminal || !baseline))
    return null;
  const { passenger: p, driver: d } = people;
  // A shared position gives the time by road. What the driver has just typed in
  // wins for five minutes, because only the driver sees the traffic.
  const typed = d.minutes != null && now - d.reported < 5 * minute;
  const road =
    !typed && !d.arrived && d.road && now - d.road.time < 5 * minute
      ? d.road
      : null;
  const drive = road
    ? Math.max(1, Math.ceil(road.seconds / 60))
    : (d.minutes ?? travel);
  const passengerETA = p.arrived
    ? p.arrivalTime
    : p.minutes != null
      ? p.reported + p.minutes * minute
      : p.stage
        ? p.changed + remaining(p.stage, buffer, walk) * minute
        : baseline?.pickup;
  if (d.declined)
    return {
      action: "unassigned",
      passengerETA: passengerETA ?? null,
      pickup: null,
      driverETA: null,
      depart: null,
    };
  const driverETA = d.arrived
    ? d.arrivalTime
    : d.stage === 1
      ? (road?.time ?? d.reported ?? d.changed) + drive * minute
      : null;
  const due = passengerETA == null ? null : passengerETA - drive * minute;
  const left = due == null ? null : Math.ceil((due - now) / minute);
  const overdue =
    (!p.arrived && passengerETA != null && now > passengerETA + 2 * minute) ||
    (!d.arrived && driverETA != null && now > driverETA + 2 * minute);
  const action =
    d.stage === 3
      ? "met"
      : overdue
        ? "verify"
        : d.arrived
          ? "arrived"
          : d.stage === 1
            ? "driving"
            : due == null
              ? "waiting"
              : left <= 0
                ? "go"
                : left <= 3
                  ? "prepare"
                  : "hold";
  const depart = ["hold", "prepare", "go"].includes(action) ? due : null;
  // Earliest feasible pickup if the driver follows the recommendation.
  // Keep the response stable between minute changes during polling.
  const projectedDriver =
    driverETA ?? (due == null ? null : Math.max(due, now) + drive * minute);
  const pickup =
    overdue || passengerETA == null
      ? null
      : Math.max(passengerETA, projectedDriver);
  const gap =
    pickup == null || d.stage === 3 || (p.arrived && d.arrived)
      ? 0
      : Math.round((projectedDriver - passengerETA) / minute);
  return {
    passengerETA: passengerETA ?? null,
    driverETA,
    drive,
    action,
    depart,
    pickup: pickup === null ? null : Math.floor(pickup / minute) * minute,
    wait: Math.abs(gap),
    waitingRole: gap > 0 ? "passenger" : gap < 0 ? "driver" : null,
    left: depart == null ? null : Math.max(0, left),
    source: p.arrived
      ? "arrived"
      : p.minutes != null
        ? "reported"
        : p.stage
          ? "stage"
          : "flight",
    shift:
      baseline && passengerETA != null
        ? Math.round((passengerETA - baseline.pickup) / minute)
        : null,
  };
}

// Clinic-only summary. Keep positions, contact details and invitation keys out.
export function dispatchRow(id, room, now) {
  const { info, people, status } = room;
  const { passenger, driver } = people;
  const plan = timing(info, people, now);
  const waiting =
    passenger.arrived !== true && driver.arrived
      ? driver
      : driver.arrived !== true && passenger.arrived
        ? passenger
        : null;
  let priority = 3,
    label,
    detail = "";
  if (driver.declined) {
    priority = 0;
    label = "Yeni şoför ata";
    detail = "";
  } else if (driver.stage === 3) {
    priority = 4;
    label = driver.verifiedAt != null ? "Buluşma doğrulandı" : "Buluştular";
  } else if (!plan) {
    priority = 0;
    label = info.stale
      ? "Uçuşu teyit et"
      : info.flight?.terminal !== info.terminal
        ? "Terminal değişti"
        : "Uçuşu kontrol et";
  } else if (status === "pending") {
    priority = 2;
    label = "Onay bekliyor";
  } else if (passenger.arrived && driver.arrived) {
    priority = 1;
    label = "İkisi de noktada";
  } else if (plan.action === "verify") {
    priority = 0;
    label = "Süreyi teyit et";
  } else if (plan.action === "go") {
    priority = 0;
    label = "Şoför şimdi çıkmalı";
  } else if (plan.action === "prepare") {
    priority = 1;
    label = "Çıkışa " + plan.left + " dk";
  } else if (plan.action === "hold") {
    label = "Çıkışa " + plan.left + " dk";
  } else if (plan.action === "driving") {
    label = "Şoför yolda";
  } else if (driver.arrived) {
    label = "Şoför noktada";
  } else label = "Yolcu bilgisi bekleniyor";
  if (driver.stage !== 3 && waiting) {
    priority = Math.min(priority, 1);
    const mins = Math.max(0, Math.floor((now - waiting.arrivalTime) / 60000));
    detail =
      (waiting === passenger ? "Yolcu" : "Şoför") +
      (mins ? " " + mins + " dk bekledi" : " noktada");
    if (label === detail) detail = "";
    else if (label === "Şoför noktada" && mins) {
      label = "Yolcu bekleniyor";
    }
  } else if (status === "active" && plan?.waitingRole) {
    detail =
      (plan.waitingRole === "passenger" ? "Yolcu" : "Şoför") +
      " ≈ " +
      plan.wait +
      " dk bekleyebilir";
    if (plan.wait >= 5) priority = Math.min(priority, 1);
  }
  return {
    id,
    priority,
    pending: status === "pending",
    passengerStage: passenger.stage,
    driverStage: driver.stage,
    verifiedAt: driver.verifiedAt,
    driverDeclined: !!driver.declined,
    passengerETA: driver.declined ? plan?.passengerETA : undefined,
    driverAccepted: driver.acceptedAt != null || driver.stage > 0,
    label,
    detail,
    driver: info.driver,
    plate: info.plate,
    terminal: info.terminal,
    flight: info.flight?.number,
    pickup: driver.stage === 3 ? null : (plan?.pickup ?? null),
    demo: info.demo,
  };
}
