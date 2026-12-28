// The Human Story map: a world map drawn on canvas that filters its layers by year and animates between stops.
//
// How it works:
// - One base projection (Equal Earth, fitted to the canvas). Every feature is projected once into a Path2D.
// - The view is a 2D transform {k, x, y} applied on top, so panning, zooming and animating never re-project.
// - A layer is a set of features plus a draw function. Features carry `from`/`to` (or `date`) years and a layer
//   draws only what exists at the current year. The year itself is animated, so things appear in sequence.
// - Terrain is a ready-made picture (relief.ts) laid over the land, under everything else. It arrives after the map.
// Adding a layer: add its id to LayerId, load it in `loadLayer`, and draw it in `draw` at the right depth.
import { geoArea, geoCentroid, geoEqualEarth, geoPath, interpolateZoom, select, zoom as d3zoom, zoomIdentity, type GeoPermissibleObjects, type GeoProjection, type ZoomBehavior } from 'd3';
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson';
import { feature } from 'topojson-client';
import { loadJson } from '../lib/content';
import type { LayerId, MapState, RegionId } from '../lib/types';
import { apart, around, at, beads, covers, hearts, inside, LabelSheet, near, slice, type Box, type Slices, type Spots, type Try } from './labels';
import { loadRelief, type Relief, type ReliefSize } from './relief';
import { PAD, type ReliefLevel } from './reliefMath';

type Props = Record<string, unknown> & { id?: string; name?: string; from?: number; to?: number; date?: number; kind?: string; label?: string };
type Feat = Feature<Geometry, Props>;
interface Drawn { f: Feat; path: Path2D | null; xy: [number, number] | null; pts?: [number, number][]; /** Rough width in degrees, for deciding which shapes earn a label. */ size?: number; /** Land, rivers and lakes: [x0, y0, x1, y1] in map units, so pieces off screen can be skipped. */ box?: [number, number, number, number]; antarctic?: boolean; /** States only, made when a name is first wanted. */ slices?: Slices }
interface View { k: number; x: number; y: number }

/** Region views as [west, south, east, north]. */
export const REGION_BOX: Record<Exclude<RegionId, 'global'>, [number, number, number, number]> = {
  africa: [-20, -36, 54, 38],
  'sw-asia': [24, 10, 66, 44],
  europe: [-12, 34, 46, 71],
  's-asia': [60, 4, 98, 38],
  'e-asia': [95, 18, 148, 54],
  'se-asia-pacific': [92, -46, 180, 24],
  'n-america': [-168, 12, -52, 74],
  'c-s-america': [-96, -56, -32, 24],
};

const COLORS = {
  water: '#0b1418', land: '#5a4a33', coast: '#8c7755', shelf: '#473c2b', ice: 'rgba(223,233,238,0.78)',
  accent: '#f0b35a', accent2: '#d9694a', text: '#f3ead9', said: '#d5c7ae', muted: '#b5a78f', halo: 'rgba(11,20,24,0.85)',
  farm: '#9cc46a', farmText: '#c8e3a2',
  river: '#6c9cb0', riverText: '#a9d0de', shallows: '#4d8797',
};
// Muted fills for states and empires; a polity's colour is picked from its name so it stays the same across slices.
const POLITY_COLORS = ['#c98f4a', '#b5654c', '#8f9a5b', '#6f93a0', '#a07fb0', '#c2a24a', '#7d8fc0', '#b0747f'];
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

/** A polities slice is only shown within this many years after its date, so a stale slice never stands in for a missing one. */
const POLITY_TOLERANCE = 600;
const DURATION = 750;
/** Where the name of a spread-out state belongs: the part around this point, as near to it as fits. */
const HOMES: Record<string, [number, number]> = { 'ottoman empire': [34, 39], 'kingdom of great britain': [-1.5, 52.8], 'united kingdom of great britain and ireland': [-1.5, 52.8] };
/** How many state names a map carries at once, beyond the ones a stop highlights. More than this reads as noise. */
const MAX_POLITY_LABELS = 7;
/** Rivers and lakes have today's courses, so they are left out before this year, when seas and rivers ran elsewhere. */
const RIVERS_FROM = -10000;
/** Latitudes the world view is fitted to. Antarctica, below ANTARCTIC, only appears once zoomed in. */
const NORTH = 84, SOUTH = -58, ANTARCTIC = -60;
/** 0 at `a`, 1 at `b`, a straight line between. */
const ramp = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)));
/** Soft light in the water along the coast: one picture for the world view and a finer one for close up, for each middle longitude. */
const shores = new Map<number, { far: HTMLCanvasElement; near: HTMLCanvasElement }>();
interface RiverName { id: string; label: string; names: string[]; at: [number, number][] }
const norm = (s: unknown) => String(s).trim().toLowerCase();

export class MapEngine {
  private ctx: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1;
  private projection: GeoProjection = geoEqualEarth();
  /** The globe's outline in map units, which is also where the terrain picture goes: [x, y, width, height]. */
  private globe: [number, number, number, number] = [0, 0, 1, 1];
  /** Map height of ANTARCTIC. */
  private southY = 0;
  private riverNames: RiverName[] = [];
  private relief = new Map<ReliefSize, Relief>();
  private reliefAsked = new Set<ReliefSize>();
  /** When the first terrain picture arrived, for fading it in. */
  private reliefT0 = 0;
  private layers = new Map<string, Drawn[]>();
  private raw = new Map<string, Feat[]>();
  private loading = new Set<string>();
  private view: View = { k: 1, x: 0, y: 0 };
  /** Longitude at the middle of the map. Changing it re-projects every layer, so it only happens between stops. */
  private lon0 = 0;
  private year = 0;
  private alpha = new Map<LayerId, number>();
  private state: MapState | null = null;
  private anim: { t0: number; from: View; to: View; y0: number; y1: number; a0: Map<LayerId, number> } | null = null;
  private raf = 0;
  private zoom: ZoomBehavior<HTMLCanvasElement, unknown>;
  private userMoved = false;
  private destroyed = false;
  private reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Parts of the map covered by panels, in its own pixels. Labels keep out of them. */
  private covered: Box[] = [];
  private widths = new Map<string, number>();
  /** Called after each draw with the screen position of the active place (or null), so the page can position a marker. */
  onDraw?: (place: [number, number] | null, userMoved: boolean) => void;
  place: { lat: number; lon: number; name: string } | null = null;

  private canvas: HTMLCanvasElement;
  private polityYears: number[];

  constructor(canvas: HTMLCanvasElement, polityYears: number[]) {
    this.canvas = canvas;
    this.polityYears = polityYears;
    this.ctx = canvas.getContext('2d')!;
    this.zoom = d3zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([1, 14])
      .on('zoom', (e) => {
        if (!e.sourceEvent) return; // programmatic syncs are ours
        this.anim = null;
        this.userMoved = true;
        this.view = { k: e.transform.k, x: e.transform.x, y: e.transform.y };
        this.requestDraw();
      });
    select(canvas).call(this.zoom).on('dblclick.zoom', null);
    // Widths measured before the font arrives belong to another font.
    document.fonts?.load('500 12px "Space Grotesk"').then(() => { this.widths.clear(); this.requestDraw(); }).catch(() => {});
  }

  destroy() { this.destroyed = true; cancelAnimationFrame(this.raf); select(this.canvas).on('.zoom', null); }

  setCovered(boxes: Box[]) { this.covered = boxes; this.aim(); this.requestDraw(); }

  /** Points the view again, when a panel changed size or the places just loaded. Leaves a map the reader has moved alone. */
  private aim() {
    if (!this.w || !this.state || this.userMoved) return;
    const to = this.viewFor(this.state), now = this.anim?.to ?? this.view;
    if (Math.abs(to.k - now.k) + Math.abs(to.x - now.x) + Math.abs(to.y - now.y) < 1) return;
    if (this.anim) this.anim.to = to;
    else if (this.reduceMotion) { this.view = to; this.syncZoom(); }
    else this.anim = { t0: performance.now(), from: { ...this.view }, to, y0: this.year, y1: this.state.year, a0: new Map(this.alpha) };
    this.requestDraw();
  }

  /** Call when the canvas's CSS size changes. */
  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    const first = this.w === 0;
    this.w = w; this.h = h;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.zoom.translateExtent([[0, 0], [w, h]]).extent([[0, 0], [w, h]]);
    this.reproject();
    if (this.state) { this.view = this.viewFor(this.state); this.userMoved = false; this.anim = null; this.syncZoom(); }
    if (first && this.state) this.setState(this.state, true);
    this.requestDraw();
  }

  private reproject() {
    const { w, h } = this;
    // Fit the full width of the globe, but only the height people live in.
    const p = geoEqualEarth().rotate([-this.lon0, 0]).fitWidth(w - 16, { type: 'Sphere' });
    const yOf = (lat: number) => p([this.lon0, lat])![1];
    const tall = (yOf(SOUTH) - yOf(NORTH)) / (h - 16);
    if (tall > 1) p.scale(p.scale() / tall);
    const mid = p([this.lon0, 0])!, t = p.translate();
    p.translate([t[0] + w / 2 - mid[0], t[1] + h / 2 - (yOf(NORTH) + yOf(SOUTH)) / 2]);
    this.projection = p;
    this.southY = yOf(ANTARCTIC);
    const [[x0, y0], [x1, y1]] = geoPath(this.projection).bounds({ type: 'Sphere' });
    this.globe = [x0, y0, x1 - x0, y1 - y0];
    for (const [key, feats] of this.raw) this.layers.set(key, this.project(feats, key));
  }

  /** Move to a stop's map state. */
  setState(state: MapState, instant = false) {
    this.state = state;
    this.userMoved = false;
    for (const id of state.layers) this.ensure(id, state.year);
    // A different middle longitude is a different map, so there is nothing to glide between: cut straight to it.
    const turned = (state.centerLon ?? 0) !== this.lon0;
    if (turned) { this.lon0 = state.centerLon ?? 0; this.relief.clear(); this.reliefAsked.clear(); if (this.w) this.reproject(); }
    if (!this.w) return;
    const to = this.viewFor(state);
    if (turned && !instant && !this.reduceMotion) {
      this.view = to; this.syncZoom();
      this.anim = { t0: performance.now(), from: to, to, y0: this.year || state.year, y1: state.year, a0: new Map(this.alpha) };
    } else if (instant || this.reduceMotion) {
      this.view = to; this.year = state.year; this.anim = null;
      this.alpha = new Map(state.layers.map((l) => [l, 1]));
      this.syncZoom();
    } else {
      this.anim = { t0: performance.now(), from: { ...this.view }, to, y0: this.year || state.year, y1: state.year, a0: new Map(this.alpha) };
    }
    this.requestDraw();
  }

  resetView() { if (this.state) this.setState(this.state); }

  // ── views ──────────────────────────────────────────────────────────────────────────────────────
  private viewFor(s: MapState): View { return this.uncover(this.plainView(s), s); }

  /**
   * Moves a view as little as it can so that no panel hides a place the stop points at. If moving isn't enough
   * it zooms out a step at a time, and if nothing works the view stays as it was written.
   */
  private uncover(v: View, s: MapState): View {
    const { w, h } = this, ids = new Set(s.highlight?.places ?? []);
    const pts = (s.layers.includes('cities') ? this.layers.get('cities') ?? [] : [])
      .filter((d) => ids.has(String(d.f.properties.id)) && d.xy && aliveAt(d.f.properties, s.year)).map((d) => d.xy!);
    const own = this.place && this.projection([this.place.lon, this.place.lat]);
    if (own) pts.push(own);
    if (!pts.length || !this.covered.length) return v;
    // Room for the ring, and above it for the name.
    const clear = (c: View) => pts.every(([px, py]) => {
      const x = px * c.k + c.x, y = py * c.k + c.y;
      return x > 14 && x < w - 14 && y > 14 && y < h - 14 && !this.covered.some((b) => x > b[0] - 14 && x < b[2] + 14 && y > b[1] - 14 && y < b[3] + 26);
    });
    // A short move first, at any of the zooms; a long one, which can push the subject to the edge, only after that.
    for (const far of [0.18, 0.5]) for (const f of [1, 0.9, 0.8, 0.7]) {
      const k = Math.max(1, v.k * f), base = { k, x: w / 2 - ((w / 2 - v.x) / v.k) * k, y: h / 2 - ((h / 2 - v.y) / v.k) * k };
      for (let r = 0; r <= Math.max(w, h) * far; r += 8) for (let n = 0; n < (r ? 16 : 1); n++) {
        const c = this.clamp({ k, x: base.x + Math.cos((n * Math.PI) / 8) * r, y: base.y + Math.sin((n * Math.PI) / 8) * r });
        if (clear(c)) return c;
      }
    }
    return v;
  }
  private plainView(s: MapState): View {
    const { w, h } = this;
    if (s.view === 'world' || s.view === 'global') return { k: 1, x: 0, y: 0 };
    if (typeof s.view === 'string') {
      const [west, south, east, north] = REGION_BOX[s.view];
      const pts: [number, number][] = [];
      for (let i = 0; i <= 8; i++) {
        const lon = west + ((east - west) * i) / 8, lat = south + ((north - south) * i) / 8;
        for (const p of [[lon, south], [lon, north], [west, lat], [east, lat]] as [number, number][]) { const q = this.projection(p); if (q) pts.push(q); }
      }
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const k = Math.max(1, Math.min(14, 0.92 * Math.min(w / (x1 - x0), h / (y1 - y0))));
      return this.clamp({ k, x: w / 2 - ((x0 + x1) / 2) * k, y: h / 2 - ((y0 + y1) / 2) * k });
    }
    const p = this.projection(s.view.center) ?? [w / 2, h / 2];
    // Zoom levels are authored for a wide map; a narrow (phone) map shows the same area by scaling with its shape.
    const k = Math.max(1, s.view.zoom * Math.min(1, (h / w) * 1.9));
    return this.clamp({ k, x: w / 2 - p[0] * k, y: h / 2 - p[1] * k });
  }
  private clamp(v: View): View {
    const { w, h } = this;
    return { k: v.k, x: Math.min(0, Math.max(w - w * v.k, v.x)), y: Math.min(0, Math.max(h - h * v.k, v.y)) };
  }
  private syncZoom() {
    select(this.canvas).call(this.zoom.transform, zoomIdentity.translate(this.view.x, this.view.y).scale(this.view.k));
  }

  // ── data ───────────────────────────────────────────────────────────────────────────────────────
  private polityKey(year: number): string | null {
    const y = [...this.polityYears].reverse().find((v) => v <= year);
    return y != null && year - y <= POLITY_TOLERANCE ? `polities-${y}` : null;
  }
  /** Rivers and lakes belong on this stop's map: it is recent enough and shows no ice-age coast. */
  private hasRivers() { return !!this.state && this.state.year >= RIVERS_FROM && !this.state.layers.includes('paleo'); }
  private ensure(id: LayerId | 'water', year: number) {
    if (id === 'water' && !this.riverNames.length) loadJson<RiverName[]>('map/river-names.json').then((r) => { this.riverNames = r; this.requestDraw(); }).catch(() => {});
    const keys = id === 'water' ? ['rivers', 'lakes'] : id === 'land' ? ['land-110m', 'land-50m'] : id === 'polities' ? [this.polityKey(year)].filter((k): k is string => !!k) : [id];
    for (const key of keys) {
      if (this.raw.has(key) || this.loading.has(key)) continue;
      this.loading.add(key);
      loadJson<unknown>(`map/${key}.json`).then((data) => {
        if (this.destroyed) return;
        const feats = (key.startsWith('land') ? toFeatures(data, key).flatMap(pieces) : toFeatures(data, key)).map(rewind);
        this.raw.set(key, feats);
        if (this.w) this.layers.set(key, this.project(feats, key));
        if (key === 'cities') this.aim();
        this.requestDraw();
      }).catch(() => { /* a missing layer just does not draw */ }).finally(() => this.loading.delete(key));
    }
  }
  /** Width in real pixels the whole globe would have at this zoom, which decides how fine the terrain must be. */
  private globePx() { return this.globe[2] * this.view.k * this.dpr; }
  /** Terrain comes last: only once there is a map to put it on. The large file is for big screens, once zoomed in. */
  private wantRelief() {
    if (this.anim) return;
    if (this.hasRivers()) this.ensure('water', this.year);
    this.drawShores();
    this.askRelief(2048);
    if (this.relief.has(2048) && this.w >= 600 && this.globePx() > 2600) this.askRelief(4096);
  }
  private askRelief(size: ReliefSize) {
    if (this.reliefAsked.has(size)) return;
    this.reliefAsked.add(size);
    const lon0 = this.lon0;
    loadRelief(size, lon0).then((r) => {
      if (this.destroyed || !r || lon0 !== this.lon0) return;
      if (!this.relief.size) this.reliefT0 = performance.now();
      this.relief.set(size, r);
      this.requestDraw();
    });
  }
  /** Makes the soft coast once, from the fine land shapes when they are in. */
  private drawShores() {
    const land = this.layers.get('land-50m');
    if (!land || shores.has(this.lon0)) return;
    const [gx, gy, gw, gh] = this.globe;
    const make = (width: number, reach: number[], shade: number, least: number) => {
      const c = document.createElement('canvas'), k = width / gw;
      c.width = width; c.height = Math.round(gh * k);
      const g = c.getContext('2d')!;
      g.setTransform(k, 0, 0, k, -gx * k, -gy * k);
      g.lineJoin = 'round'; g.strokeStyle = COLORS.shallows; g.globalAlpha = shade;
      // One path for all land, so neighbours don't pile up into bright patches; small islands would become glowing dots.
      const all = new Path2D();
      for (const d of land) if (d.path && !d.antarctic && d.box && Math.max(d.box[2] - d.box[0], d.box[3] - d.box[1]) > (least * gw) / 360) all.addPath(d.path);
      for (const px of reach) { g.lineWidth = (2 * px) / k; g.stroke(all); }
      return c;
    };
    shores.set(this.lon0, { far: make(1024, [9, 6.5, 4.5, 3, 1.5], 0.07, 3), near: make(2048, [7, 5.5, 4, 2.8, 1.8, 0.9], 0.065, 1.2) });
    this.requestDraw();
  }
  /**
   * Lays a picture of the whole globe over the map, between two map heights. Only the part on screen is drawn, so a
   * close-up costs no more than the world view. A picture in tiles is cut on whole screen pixels, so no seams show.
   */
  private blit(pic: HTMLCanvasElement | ReliefLevel, alpha: number, top = -Infinity, bottom = Infinity) {
    const { ctx, dpr, view: { k, x, y }, w, h, globe: [gx, gy, gw, gh] } = this;
    const x0 = Math.max(gx, -x / k), y0 = Math.max(gy, -y / k, top), x1 = Math.min(gx + gw, (w - x) / k), y1 = Math.min(gy + gh, (h - y) / k, bottom);
    if (x1 <= x0 || y1 <= y0 || alpha <= 0) return;
    const sx = pic.width / gw, sy = pic.height / gh;
    ctx.globalAlpha = alpha;
    if (pic instanceof HTMLCanvasElement) ctx.drawImage(pic, (x0 - gx) * sx, (y0 - gy) * sy, (x1 - x0) * sx, (y1 - y0) * sy, x0, y0, x1 - x0, y1 - y0);
    else for (const t of pic.tiles) {
      const cut = (v: number, shift: number) => (Math.round((v * k + shift) * dpr) / dpr - shift) / k;
      const a0 = Math.max(x0, cut(gx + t.x / sx, x)), b0 = Math.max(y0, cut(gy + t.y / sy, y));
      const a1 = Math.min(x1, cut(gx + (t.x + t.w) / sx, x)), b1 = Math.min(y1, cut(gy + (t.y + t.h) / sy, y));
      if (a1 > a0 && b1 > b0) ctx.drawImage(t.img, (a0 - gx) * sx - t.x + PAD, (b0 - gy) * sy - t.y + PAD, (a1 - a0) * sx, (b1 - b0) * sy, a0, b0, a1 - a0, b1 - b0);
    }
    ctx.globalAlpha = 1;
  }
  private drawRelief(antarctica: number) {
    const levels = [...(this.relief.get(4096)?.slice(0, 1) ?? []), ...(this.relief.get(2048) ?? [])];
    if (!levels.length) return;
    const need = this.globePx() * 0.8;
    const img = levels.findLast((l) => l.width >= need) ?? levels[0];
    const fade = this.reduceMotion ? 1 : Math.min(1, (performance.now() - this.reliefT0) / 500);
    if (fade < 1) this.requestDraw();
    this.blit(img, fade, -Infinity, this.southY);
    this.blit(img, fade * antarctica, this.southY);
  }
  /** Rivers and lakes, more of them the closer you look. Returns the rivers this stop names, so their labels can go on top. */
  private drawWater(named: Set<string>, seen: (d: Drawn) => boolean): RiverName[] {
    if (!this.hasRivers()) return [];
    const { ctx, view: { k }, globe } = this, px = 1 / k;
    const wide = globe[2] * k; // width of the whole globe on screen
    const shown = this.riverNames.filter((r) => named.has(r.id)), strong = new Set(shown.flatMap((r) => r.names));
    ctx.strokeStyle = COLORS.river;
    for (const d of this.layers.get('rivers') ?? []) {
      if (!d.path || !seen(d)) continue;
      const rank = Number(d.f.properties.scalerank), on = strong.has(String(d.f.properties.name));
      const o = on ? 1 : 0.75 * (rank <= 3 ? ramp(wide, 800, 1200) : rank <= 5 ? ramp(wide, 1500, 2100) : ramp(wide, 2600, 3600));
      if (o <= 0) continue;
      ctx.globalAlpha = o;
      ctx.lineWidth = (on ? 1.8 : rank <= 3 ? 1.1 : rank <= 5 ? 0.8 : 0.6) * px * (1 + 0.5 * ramp(wide, 1500, 6000));
      ctx.stroke(d.path);
    }
    ctx.fillStyle = COLORS.water; ctx.strokeStyle = COLORS.coast; ctx.lineWidth = 0.5 * px;
    for (const d of this.layers.get('lakes') ?? []) {
      if (!d.path || !seen(d)) continue;
      ctx.globalAlpha = ramp(((d.size ?? 0) * wide) / 360, 2, 4);
      if (ctx.globalAlpha > 0) { ctx.fill(d.path); ctx.stroke(d.path); }
    }
    ctx.globalAlpha = 1;
    return shown;
  }
  private project(feats: Feat[], key: string): Drawn[] {
    const path = geoPath(this.projection);
    if (key.startsWith('land') || key === 'rivers' || key === 'lakes') return feats.map((f) => {
      const d = path(f as GeoPermissibleObjects), [[x0, y0], [x1, y1]] = path.bounds(f as GeoPermissibleObjects);
      const size = key === 'lakes' ? Math.sqrt(geoArea(f as GeoPermissibleObjects)) * (180 / Math.PI) : undefined;
      return { f, path: d ? new Path2D(d) : null, xy: null, box: [x0, y0, x1, y1], size, antarctic: key.startsWith('land') && y0 > this.southY };
    });
    return feats.map((f) => {
      if (f.geometry.type === 'Point') return { f, path: null, xy: this.projection(f.geometry.coordinates as [number, number]) };
      const d = path(f as GeoPermissibleObjects);
      const c = f.geometry.type === 'LineString' ? null : this.projection(geoCentroid(f as GeoPermissibleObjects));
      const pts = f.geometry.type === 'LineString'
        ? (f.geometry.coordinates as Position[]).map((p) => this.projection(p as [number, number])).filter((p): p is [number, number] => !!p)
        : undefined;
      const size = f.geometry.type === 'LineString' ? undefined : Math.sqrt(geoArea(f as GeoPermissibleObjects)) * (180 / Math.PI);
      return { f, path: d ? new Path2D(d) : null, xy: c, pts, size };
    });
  }

  // ── drawing ────────────────────────────────────────────────────────────────────────────────────
  private requestDraw() {
    if (this.raf || this.destroyed) return;
    this.raf = requestAnimationFrame((now) => { this.raf = 0; this.frame(now); });
  }
  private frame(now: number) {
    const a = this.anim;
    if (a && this.state) {
      const t = Math.min(1, (now - a.t0) / DURATION);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      // interpolateZoom works on [centre x, centre y, visible width] and gives the smooth "zoom out, pan, zoom in" path.
      const { w, h } = this;
      const v0: [number, number, number] = [(w / 2 - a.from.x) / a.from.k, (h / 2 - a.from.y) / a.from.k, w / a.from.k];
      const v1: [number, number, number] = [(w / 2 - a.to.x) / a.to.k, (h / 2 - a.to.y) / a.to.k, w / a.to.k];
      const [cx, cy, vw] = interpolateZoom(v0, v1)(e);
      const k = w / vw;
      this.view = { k, x: w / 2 - cx * k, y: h / 2 - cy * k };
      this.year = a.y0 + (a.y1 - a.y0) * e;
      const want = new Set(this.state.layers);
      for (const id of new Set<LayerId>([...a.a0.keys(), ...want])) {
        const from = a.a0.get(id) ?? 0, to = want.has(id) ? 1 : 0;
        this.alpha.set(id, from + (to - from) * e);
      }
      if (t >= 1) {
        this.anim = null;
        this.view = a.to; this.year = a.y1;
        for (const [id, v] of this.alpha) if (v <= 0) this.alpha.delete(id);
        this.syncZoom();
      } else this.requestDraw();
    }
    this.draw();
  }

  private alive(p: Props): boolean { return aliveAt(p, this.year); }

  private draw() {
    const { ctx, dpr, view: { k, x, y }, w, h } = this;
    if (!w || !this.state) return;
    const s = this.state;
    const px = 1 / k; // one screen pixel in map units
    const a = (id: LayerId) => this.alpha.get(id) ?? 0;
    const moving = !!this.anim;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = COLORS.water; ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * x, dpr * y);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';


    const vx0 = -x / k - px, vy0 = -y / k - px, vx1 = (w - x) / k + px, vy1 = (h - y) / k + px;
    const seen = ({ box: b }: Drawn) => !b || (b[0] < vx1 && b[2] > vx0 && b[1] < vy1 && b[3] > vy0);
    const antarctica = ramp(k, 2.2, 3.2);

    const shore = shores.get(this.lon0);
    if (shore) { const close = ramp(k, 1.3, 3); this.blit(shore.far, 1 - close); this.blit(shore.near, close); }

    // Land exposed by low seas goes under the modern land so the two read as one landmass.
    const paleo = this.layers.get('paleo') ?? [];
    if (a('paleo') > 0) {
      ctx.strokeStyle = COLORS.shallows;
      for (const reach of [7, 4.5, 2.5]) {
        ctx.globalAlpha = a('paleo') * 0.08; ctx.lineWidth = 2 * reach * px;
        for (const d of paleo) if (d.path && d.f.properties.kind === 'shelf' && this.alive(d.f.properties)) ctx.stroke(d.path);
      }
      ctx.globalAlpha = a('paleo'); ctx.fillStyle = COLORS.shelf;
      for (const d of paleo) if (d.path && d.f.properties.kind === 'shelf' && this.alive(d.f.properties)) ctx.fill(d.path);
    }
    ctx.globalAlpha = 1;
    const land = (!moving && this.layers.get('land-50m')) || this.layers.get('land-110m') || this.layers.get('land-50m');
    if (land) {
      ctx.fillStyle = COLORS.land; ctx.strokeStyle = COLORS.coast; ctx.lineWidth = 0.6 * px;
      for (const d of land) if (d.path && seen(d) && (!d.antarctic || antarctica > 0)) {
        ctx.globalAlpha = d.antarctic ? antarctica : 1;
        ctx.fill(d.path); ctx.stroke(d.path);
      }
      ctx.globalAlpha = 1;
      this.drawRelief(antarctica);
      this.wantRelief();
    }
    const named = new Set(s.highlight?.rivers ?? []), namedShown = this.drawWater(named, seen);
    if (a('paleo') > 0) {
      ctx.globalAlpha = a('paleo'); ctx.fillStyle = COLORS.ice;
      for (const d of paleo) if (d.path && d.f.properties.kind === 'ice' && this.alive(d.f.properties)) ctx.fill(d.path);
    }

    if (a('hominins') > 0) {
      for (const d of this.layers.get('hominins') ?? []) {
        if (!this.alive(d.f.properties)) continue;
        ctx.globalAlpha = a('hominins') * 0.22; ctx.fillStyle = COLORS.accent2;
        const blob = d.path ?? circle(d.xy, 16 * px);
        if (!blob) continue;
        ctx.fill(blob);
        ctx.globalAlpha = a('hominins') * 0.7; ctx.strokeStyle = COLORS.accent2; ctx.lineWidth = 1 * px; ctx.setLineDash([4 * px, 4 * px]);
        ctx.stroke(blob); ctx.setLineDash([]);
      }
    }

    // Centres of domestication (soft green areas) and the spread of farming (lines), each fading in after its `from` year.
    const farmShown: { d: Drawn; o: number; on: boolean }[] = [];
    if (a('farming') > 0) {
      const hi = new Set(s.highlight?.routes ?? []);
      for (const d of this.layers.get('farming') ?? []) {
        const from = d.f.properties.from ?? -Infinity;
        if (!d.path || this.year < from || !this.alive(d.f.properties)) continue;
        const o = a('farming') * Math.max(0, Math.min(1, (this.year - from) / 1500 + 0.35));
        const on = hi.has(String(d.f.properties.id));
        farmShown.push({ d, o, on });
        if (d.f.geometry.type === 'LineString') {
          ctx.globalAlpha = o * 0.9; ctx.strokeStyle = COLORS.farm; ctx.lineWidth = 1.8 * px; ctx.stroke(d.path);
          const p = d.pts;
          if (p && p.length > 1) arrow(ctx, p[p.length - 2], p[p.length - 1], 6 * px, COLORS.farm);
        } else {
          ctx.globalAlpha = o * (on ? 0.7 : 0.5); ctx.fillStyle = COLORS.farm; ctx.fill(d.path);
          ctx.globalAlpha = o; ctx.strokeStyle = COLORS.farm; ctx.lineWidth = (on ? 2.2 : 1.4) * px; ctx.stroke(d.path);
          // A centre of origin can be only a few pixels wide on the world map, so it also gets a marker of fixed size.
          if (d.xy && (d.size ?? 0) * k * (w / 360) < 28) {
            ctx.globalAlpha = o * 0.35; ctx.beginPath(); ctx.arc(d.xy[0], d.xy[1], 11 * px, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = o; ctx.beginPath(); ctx.arc(d.xy[0], d.xy[1], 3.2 * px, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }

    const polKey = this.polityKey(this.year);
    const polities = (polKey && this.layers.get(polKey)) || [];
    // When a stop names states, those stand out and the rest step back.
    const hiPol = new Set((s.highlight?.polities ?? []).map(norm));
    const isHi = (d: Drawn) => hiPol.has(norm(d.f.properties.name));
    if (a('polities') > 0) {
      for (const pass of [false, true]) {
        for (const d of polities) {
          if (!d.path || isHi(d) !== pass) continue;
          const c = POLITY_COLORS[hash(String(d.f.properties.name)) % POLITY_COLORS.length];
          const fill = hiPol.size ? (pass ? 0.62 : 0.2) : 0.42, line = hiPol.size ? (pass ? 1 : 0.45) : 0.9;
          ctx.globalAlpha = a('polities') * fill; ctx.fillStyle = c; ctx.fill(d.path);
          ctx.globalAlpha = a('polities') * line; ctx.strokeStyle = pass ? COLORS.text : c; ctx.lineWidth = (pass ? 1.4 : 1) * px; ctx.stroke(d.path);
        }
      }
    }

    // The rivers a stop names run on across the states drawn over them.
    if (namedShown.length && a('polities') > 0) {
      const names = new Set(namedShown.flatMap((r) => r.names));
      ctx.globalAlpha = a('polities') * 0.85; ctx.strokeStyle = COLORS.river; ctx.lineWidth = 1.8 * px;
      for (const d of this.layers.get('rivers') ?? []) if (d.path && names.has(String(d.f.properties.name)) && seen(d)) ctx.stroke(d.path);
    }

    if (a('borders') > 0) {
      ctx.globalAlpha = a('borders') * 0.5; ctx.strokeStyle = COLORS.muted; ctx.lineWidth = 0.5 * px;
      for (const d of this.layers.get('borders') ?? []) if (d.path && (antarctica > 0 || d.f.properties.name !== 'Antarctica')) ctx.stroke(d.path);
    }

    if (a('routes') > 0) {
      const hi = new Set(s.highlight?.routes ?? []);
      for (const d of this.layers.get('routes') ?? []) {
        if (!d.path || !this.alive(d.f.properties)) continue;
        const on = hi.has(String(d.f.properties.id));
        ctx.globalAlpha = a('routes') * (on ? 1 : 0.55); ctx.strokeStyle = COLORS.accent; ctx.lineWidth = (on ? 2.2 : 1.3) * px;
        ctx.setLineDash([6 * px, 5 * px]); ctx.stroke(d.path); ctx.setLineDash([]);
      }
    }

    // Dispersal routes fade in over the few thousand years after their date, so an animated year draws them in order.
    const routesShown: { d: Drawn; o: number }[] = [];
    if (a('dispersal') > 0) {
      for (const d of this.layers.get('dispersal') ?? []) {
        const date = d.f.properties.date ?? -Infinity;
        const o = Math.max(0, Math.min(1, (this.year - date) / 3000 + 0.15));
        if (!d.path || this.year < date) continue;
        routesShown.push({ d, o });
        ctx.globalAlpha = a('dispersal') * o; ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2 * px; ctx.stroke(d.path);
        const p = d.pts;
        if (p && p.length > 1) arrow(ctx, p[p.length - 2], p[p.length - 1], 7 * px, COLORS.accent);
      }
    }

    const cities = a('cities') > 0 ? (this.layers.get('cities') ?? []).filter((d) => d.xy && this.alive(d.f.properties)) : [];
    const hiPlaces = new Set(s.highlight?.places ?? []);
    for (const d of cities) {
      const on = hiPlaces.has(String(d.f.properties.id));
      ctx.globalAlpha = a('cities'); ctx.fillStyle = on ? COLORS.accent : COLORS.text;
      ctx.beginPath(); ctx.arc(d.xy![0], d.xy![1], (on ? 4 : 2.6) * px, 0, Math.PI * 2); ctx.fill();
      if (on) { ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 1.2 * px; ctx.beginPath(); ctx.arc(d.xy![0], d.xy![1], 8 * px, 0, Math.PI * 2); ctx.stroke(); }
    }

    // ── text, in screen space so it stays crisp and the same size at any zoom ──
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scr = (p: [number, number]): [number, number] => [p[0] * k + x, p[1] * k + y];
    const spot = this.place && this.projection([this.place.lon, this.place.lat]);
    const placeAt = spot ? scr(spot) : null;
    const dot = ([px, py]: [number, number], r: number): Box => [px - r, py - r, px + r, py + r];
    const lit = cities.filter((d) => hiPlaces.has(String(d.f.properties.id)));
    const lines = [...routesShown, ...farmShown].flatMap(({ d }) => { const p = d.pts?.map(scr) ?? []; return p.slice(1).flatMap((q, i) => beads(p[i], q)); });
    const sheet = new LabelSheet(w, h, (t, size, italic) => this.width(t, size, italic),
      [...(placeAt ? [dot(placeAt, 10)] : []), ...lit.map((d) => dot(scr(d.xy!), 9)), ...this.covered],
      [...cities.map((d) => dot(scr(d.xy!), 3)), ...lines]);
    const askTries = (text: unknown, tries: Try[], color: string, alpha = 1, italic = false, again = false) => sheet.place({ text: String(text), tries, color, alpha, italic, again });
    const ask = (text: unknown, sizes: number[], spots: Spots, color: string, alpha = 1, italic = false) => askTries(text, at(sizes, spots), color, alpha, italic);

    // In order of importance: what the stop points at, what it says, then the background.
    for (const d of lit) ask(d.f.properties.name, [13, 12, 11], around(scr(d.xy!), 9), COLORS.accent, a('cities'));
    // The stop's own place, unless a city or a label there already names it.
    const own = this.place, by = (lon: number, lat: number, deg: number) => !!own && Math.hypot(lon - own.lon, lat - own.lat) < deg;
    if (own && placeAt && !lit.some((d) => d.f.geometry.type === 'Point' && by(d.f.geometry.coordinates[0], d.f.geometry.coordinates[1], 0.6)) && !(s.labels ?? []).some((l) => by(l.lon, l.lat, 2)))
      ask(own.name.split(/,| \(/)[0], [13, 12, 11], around(placeAt, 10), COLORS.accent);
    for (const l of s.labels ?? []) {
      const p = this.projection([l.lon, l.lat]); if (!p) continue;
      const l0 = scr(p), onPlace = placeAt && Math.hypot(l0[0] - placeAt[0], l0[1] - placeAt[1]) < 14;
      askTries(l.text, at([12, 11], onPlace ? around(placeAt, 10) : near(l0)), COLORS.said, this.anim ? 0.5 : 1, true, (s.labels ?? []).filter((o) => o.text === l.text).length > 1);
    }
    const sized = a('polities') > 0 ? polities.filter((d) => d.xy).sort((p, q) => (q.size ?? 0) - (p.size ?? 0)) : [];
    const frame = { k, x, y, w, h };
    // A named state's label goes inside it, else a little over its edges, else beside it with a line to it.
    const hiStates = sized.filter(isHi);
    for (const d of hiStates) {
      const sl = this.slicesOf(d), rest = hiStates.filter((o) => o !== d).map((o) => this.slicesOf(o));
      const tries: Try[] = [...at([12.5, 11, 10], inside(sl, frame)), ...at([11, 10], inside(sl, frame, 0.5))];
      for (const to of hearts(sl, frame)) tries.push(...at([11, 10], apart(to, (px, py) => rest.some((o) => covers(o, frame, px, py)))).map((t) => ({ ...t, to })));
      askTries(d.f.properties.name, tries, COLORS.text, a('polities'));
    }
    for (const { d, o, on } of [...farmShown].sort((p, q) => Number(q.on) - Number(p.on))) {
      const line = d.f.geometry.type === 'LineString';
      const label = line ? d.f.properties.label : d.f.properties.name, p = line ? d.pts?.[d.pts.length - 1] : d.xy;
      if (label && p) ask(label, on ? [12, 11] : [11, 10], line ? around(scr(p), 8) : near(scr(p)), COLORS.farmText, Math.max(o, 0.6));
    }
    if (a('hominins') > 0) for (const d of this.layers.get('hominins') ?? []) if (d.xy && this.alive(d.f.properties)) ask(d.f.properties.name, [11, 10], d.path ? near(scr(d.xy)) : around(scr(d.xy), 16), '#e8a48f', a('hominins'), true);
    for (const { d, o } of routesShown) {
      const p = d.pts, label = d.f.properties.label;
      if (label && p && p.length) ask(label, [11, 10], around(scr(p[p.length - 1]), 9), COLORS.accent, a('dispersal') * o);
    }
    for (const r of namedShown) ask(r.label, [11, 10], (tw, th) => r.at.flatMap((c) => { const p = this.projection(c); return p ? around(scr(p), 2)(tw, th).slice(0, 4) : []; }), COLORS.riverText, 1, true);
    // Other states: only the largest few, and only where the name fits inside.
    let n = 0;
    for (const d of sized) {
      if (n >= MAX_POLITY_LABELS || (d.size ?? 0) * k * (w / 360) < 34) break;
      if (!isHi(d) && ask(d.f.properties.name, [11, 10, 9], inside(this.slicesOf(d), frame), COLORS.muted, a('polities') * 0.9)) n++;
    }
    if (k >= 2.5) for (const d of cities) if (!hiPlaces.has(String(d.f.properties.id))) ask(d.f.properties.name, [11, 10], (tw, th) => around(scr(d.xy!), 4)(tw, th).slice(0, 4), COLORS.text, a('cities'));

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = COLORS.halo;
    for (const { line, alpha } of sheet.placed) if (line) {
      const [x0, y0, x1, y1] = line, trace = () => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
      ctx.globalAlpha = alpha; trace();
      ctx.lineWidth = 1; ctx.strokeStyle = COLORS.text; trace();
      ctx.fillStyle = COLORS.text; ctx.beginPath(); ctx.arc(x1, y1, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = COLORS.halo;
    }
    for (const l of sheet.placed) {
      ctx.font = font(l.size, !!l.italic); ctx.globalAlpha = l.alpha; ctx.fillStyle = l.color;
      ctx.strokeText(l.text, l.x, l.y); ctx.fillText(l.text, l.x, l.y);
    }
    ctx.globalAlpha = 1;

    this.onDraw?.(placeAt, this.userMoved);
  }

  private width(text: string, size: number, italic: boolean): number {
    const key = `${size}${italic ? 'i' : ''}|${text}`;
    let v = this.widths.get(key);
    if (v == null) { this.ctx.font = font(size, italic); v = this.ctx.measureText(text).width; this.widths.set(key, v); }
    return v;
  }
  private slicesOf(d: Drawn): Slices {
    if (!d.slices) {
      const rings: [number, number][][] = [], home = HOMES[norm(d.f.properties.name)];
      // geoPath draws into anything with these calls, which gives the outline exactly as it appears on the map.
      geoPath(this.projection).context({
        beginPath() {}, closePath() {}, arc() {},
        moveTo(px: number, py: number) { rings.push([[px, py]]); },
        lineTo(px: number, py: number) { rings[rings.length - 1].push([px, py]); },
      })(d.f as GeoPermissibleObjects);
      d.slices = slice(rings.filter((r) => r.length > 2), home && this.projection(home));
    }
    return d.slices;
  }
}

const aliveAt = (p: Props, y: number) => (p.from == null || y >= p.from) && (p.to == null || y <= p.to);
const font = (size: number, italic: boolean) => `${italic ? 'italic ' : ''}500 ${size}px "Space Grotesk", system-ui, sans-serif`;
function circle(xy: [number, number] | null, r: number): Path2D | null {
  if (!xy) return null;
  const p = new Path2D(); p.arc(xy[0], xy[1], r, 0, Math.PI * 2); return p;
}
function arrow(ctx: CanvasRenderingContext2D, a: [number, number], b: [number, number], size: number, color: string) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(b[0] + Math.cos(ang) * size * 0.6, b[1] + Math.sin(ang) * size * 0.6);
  ctx.lineTo(b[0] + Math.cos(ang + 2.5) * size, b[1] + Math.sin(ang + 2.5) * size);
  ctx.lineTo(b[0] + Math.cos(ang - 2.5) * size, b[1] + Math.sin(ang - 2.5) * size);
  ctx.closePath(); ctx.fill();
}

/** Accepts GeoJSON or TopoJSON and returns plain features. An entry without a shape would stop its whole layer from drawing. */
function toFeatures(data: unknown, key: string): Feat[] { return anyFeatures(data, key).filter((f) => f.geometry); }
function anyFeatures(data: unknown, key: string): Feat[] {
  const d = data as { type: string; objects?: Record<string, unknown>; features?: Feat[] };
  if (d.type === 'Topology' && d.objects) {
    // The borders layer is drawn as outlines only; everything else keeps its own features.
    const name = Object.keys(d.objects).find((n) => (key.startsWith('land') ? n === 'land' : true))!;
    const fc = feature(d as never, d.objects[name] as never) as unknown as FeatureCollection<Geometry, Props> | Feat;
    return fc.type === 'FeatureCollection' ? fc.features : [fc];
  }
  return d.features ?? [];
}

/** One feature for each separate piece of land. */
function pieces(f: Feat): Feat[] {
  const g = f.geometry;
  return g.type === 'MultiPolygon' ? g.coordinates.map((coordinates) => ({ ...f, geometry: { type: 'Polygon', coordinates } })) : [f];
}

/**
 * d3 reads polygon winding on the sphere: a ring wound the other way means "everything except this shape".
 * Hand-drawn and converted files can go either way, so flip any polygon that claims more than half the globe.
 */
function rewind(f: Feat): Feat {
  const fix = (rings: Position[][]) => (geoArea({ type: 'Polygon', coordinates: [rings[0]] }) > 2 * Math.PI ? rings.map((r) => [...r].reverse()) : rings);
  const g = f.geometry;
  if (g.type === 'Polygon') return { ...f, geometry: { ...g, coordinates: fix(g.coordinates) } };
  if (g.type === 'MultiPolygon') return { ...f, geometry: { ...g, coordinates: g.coordinates.map(fix) } };
  return f;
}
