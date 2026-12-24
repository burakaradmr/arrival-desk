import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

// Average km/h in the city by road class, junctions included. These are
// assumptions without live traffic. Links are slower than their road.
const speeds = [80, 58, 46, 38, 32, 28, 22, 12];
const metersPerDegree = 111195;
const shrink = Math.cos((36.9 * Math.PI) / 180);
const cell = 0.005;

let network;
function load() {
  const raw = gunzipSync(
    readFileSync(new URL("data/roads.bin.gz", import.meta.url)),
  );
  const buffer = raw.buffer.slice(
    raw.byteOffset,
    raw.byteOffset + raw.byteLength,
  );
  const [n, m] = new Uint32Array(buffer, 0, 2);
  let at = 8;
  const nodes = new Int32Array(buffer, at, n * 2);
  at += n * 8;
  const from = new Uint32Array(buffer, at, m);
  at += m * 4;
  const to = new Uint32Array(buffer, at, m);
  at += m * 4;
  const kind = new Uint8Array(buffer, at, m);
  // Incoming edges by node, because we search backwards from the destination.
  const start = new Uint32Array(n + 1);
  const twoWay = (e) => !(kind[e] & 16);
  for (let e = 0; e < m; e++) {
    start[to[e] + 1]++;
    if (twoWay(e)) start[from[e] + 1]++;
  }
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const fill = start.slice(),
    source = new Uint32Array(start[n]),
    seconds = new Float32Array(start[n]),
    meters = new Float32Array(start[n]);
  for (let e = 0; e < m; e++) {
    const a = from[e],
      b = to[e];
    const d =
      (Math.hypot(
        nodes[a * 2] - nodes[b * 2],
        (nodes[a * 2 + 1] - nodes[b * 2 + 1]) * shrink,
      ) /
        1e6) *
      metersPerDegree;
    const speed = speeds[kind[e] & 7] * (kind[e] & 8 ? 0.7 : 1);
    const add = (u, v) => {
      const i = fill[v]++;
      source[i] = u;
      meters[i] = d;
      seconds[i] = (d / speed) * 3.6;
    };
    add(a, b);
    if (twoWay(e)) add(b, a);
  }
  const grid = new Map();
  for (let i = 0; i < n; i++) {
    const key =
      Math.floor(nodes[i * 2] / 1e6 / cell) * 100000 +
      Math.floor(nodes[i * 2 + 1] / 1e6 / cell);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  }
  return { n, nodes, start, source, seconds, meters, grid };
}
const position = (i) => ({
  lat: network.nodes[i * 2] / 1e6,
  lng: network.nodes[i * 2 + 1] / 1e6,
});
export const distance = (a, b) =>
  Math.hypot(a.lat - b.lat, (a.lng - b.lng) * shrink) * metersPerDegree;

// Shortest times from every road point to one meeting point.
function search(target) {
  network ??= load();
  const { n, start, source, seconds, meters } = network;
  const time = new Float64Array(n).fill(Infinity),
    length = new Float32Array(n),
    next = new Int32Array(n).fill(-1);
  const heapTime = [],
    heapNode = [];
  const push = (t, v) => {
    let i = heapTime.length;
    while (i) {
      const p = (i - 1) >> 1;
      if (heapTime[p] <= t) break;
      heapTime[i] = heapTime[p];
      heapNode[i] = heapNode[p];
      i = p;
    }
    heapTime[i] = t;
    heapNode[i] = v;
  };
  const pop = () => {
    const top = [heapTime[0], heapNode[0]];
    const t = heapTime.pop(),
      v = heapNode.pop(),
      size = heapTime.length;
    if (size) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= size) break;
        if (c + 1 < size && heapTime[c + 1] < heapTime[c]) c++;
        if (heapTime[c] >= t) break;
        heapTime[i] = heapTime[c];
        heapNode[i] = heapNode[c];
        i = c;
      }
      heapTime[i] = t;
      heapNode[i] = v;
    }
    return top;
  };
  // The last metres to the meeting point are off the network.
  const around = near(target, 900);
  const closest = around[0]?.[1] + 40;
  for (const [v, d] of around.filter(([, d]) => d <= closest)) {
    time[v] = d / 4;
    length[v] = d;
    push(time[v], v);
  }
  while (heapTime.length) {
    const [t, v] = pop();
    if (t > time[v]) continue;
    for (let i = start[v]; i < start[v + 1]; i++) {
      const u = source[i],
        candidate = t + seconds[i];
      if (candidate < time[u]) {
        time[u] = candidate;
        length[u] = length[v] + meters[i];
        next[u] = v;
        push(candidate, u);
      }
    }
  }
  return { target, time, length, next };
}
function near(p, radius) {
  const found = [],
    y = Math.floor(p.lat / cell),
    x = Math.floor(p.lng / cell),
    reach = Math.ceil(radius / metersPerDegree / shrink / cell);
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++)
      for (const i of network.grid.get((y + dy) * 100000 + x + dx) ?? []) {
        const d = distance(p, position(i));
        if (d <= radius) found.push([i, d]);
      }
  return found.sort((a, b) => a[1] - b[1]);
}
const searches = new Map();
function searchFor(target) {
  const key = target.lat.toFixed(4) + "," + target.lng.toFixed(4);
  let found = searches.get(key);
  if (found) searches.delete(key);
  else found = search(target);
  searches.set(key, found);
  if (searches.size > 20) searches.delete(searches.keys().next().value);
  return found;
}
// Null when the car is further than 600 m from a known road.
export function route(from, target) {
  const direct = distance(from, target);
  if (direct < 350)
    return {
      seconds: Math.round(direct / 4),
      meters: Math.round(direct),
      path: [from, target].map((p) => [p.lat, p.lng]),
    };
  const s = searchFor(target);
  let best = null;
  for (const [i, d] of near(from, 600).slice(0, 12)) {
    const total = s.time[i] + d / 5;
    if (total < (best?.total ?? Infinity)) best = { i, d, total };
  }
  if (!best) return null;
  const path = [[from.lat, from.lng]];
  for (let i = best.i; i >= 0; i = s.next[i]) {
    const p = position(i);
    path.push([p.lat, p.lng]);
  }
  path.push([target.lat, target.lng]);
  return {
    seconds: Math.round(best.total),
    meters: Math.round(best.d + s.length[best.i]),
    path,
  };
}
