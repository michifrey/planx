// PLANX RTS-Prototyp — 3D-Darstellung mit Babylon.js.
// Quelle für prototyp/js/render3d.js (Build: npm run build). Die Simulation rechnet in Kartenfeldern
// (x nach Osten, y nach Süden); die 3D-Welt nutzt X = x, Z = y und Y als Höhe (rechtshändig).
// Alle Modelle bestehen aus wenigen Grundkörpern, die pro Bild als Thin Instances gezeichnet werden:
// ein Draw-Call je Grundkörper und Material, egal wie viele Einheiten im Bild sind.
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';

var PX = window.PX = window.PX || {};

// ---------- Konstanten ----------
var HS = 0.9;                                   // Höhe einer Geländestufe (Weltmass, 1 = Feldbreite)
var ELEV = 38 * Math.PI / 180, SINE = Math.sin(ELEV), COSE = Math.cos(ELEV);
var RT2 = Math.SQRT1_2;
var FWD = new Vector3(-COSE * RT2, -SINE, -COSE * RT2);   // Blickrichtung (von Südost nach Nordwest)
var RIGHT = new Vector3(RT2, 0, -RT2);
var UP = new Vector3(-SINE * RT2, COSE, -SINE * RT2);
var HF = new Vector3(-RT2, 0, -RT2);             // Blickrichtung am Boden
var BASE_PPU = 44;                                // Bildpunkte pro Feld bei Zoom 1
var TEX = 24;                                     // Bildpunkte pro Feld in der Bodentextur
var AIR_Y = 1.7;

// ---------- Hilfen ----------
function hash(x, y) { var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function smooth(x, y) {
  var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
function tint(c, f) {
  if (f < 1) return [c[0] * f, c[1] * f, c[2] * f];
  var k = f - 1; return [c[0] + (1 - c[0]) * k, c[1] + (1 - c[1]) * k, c[2] + (1 - c[2]) * k];
}
function mixc(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
function css(c, a) { return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + (a == null ? 1 : a) + ')'; }

// Paletten der Völker
var PAL = {
  terraner: { hull: [0.80, 0.82, 0.85], panel: [0.52, 0.56, 0.61], dark: [0.15, 0.17, 0.2], trim: [0.95, 0.76, 0.22], glow: [0.55, 0.88, 1.0], base: [0.36, 0.39, 0.43] },
  heliopathen: { hull: [0.70, 0.53, 0.35], panel: [0.47, 0.35, 0.24], dark: [0.2, 0.14, 0.1], trim: [0.93, 0.82, 0.62], glow: [1.0, 0.72, 0.32], base: [0.38, 0.31, 0.24] }
};
var BUILD_H = { basiskern: 2.5, generator: 1.6, aufbereitung: 1.3, bergwerk: 2.1, depot: 1.0, huette: 2.7, werkstatt: 1.5, labor: 2.0 };

// ---------- Thin-Instance-Stapel ----------
function Batch(mesh) {
  this.mesh = mesh; this.cap = 0; this.n = 0; this.grown = true;
  this.mats = null; this.cols = null;
  this.grow(512);
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
}
Batch.prototype.grow = function (cap) {
  var m = new Float32Array(cap * 16), c = new Float32Array(cap * 4);
  if (this.mats) { m.set(this.mats); c.set(this.cols); }
  this.mats = m; this.cols = c; this.cap = cap; this.grown = true;
};
Batch.prototype.flush = function () {
  var mesh = this.mesh;
  // Babylon zeichnet einen Stapel nicht mehr, wenn er einmal 0 Instanzen hatte:
  // leere Stapel bekommen deshalb eine unsichtbare Instanz (Skalierung 0).
  if (this.n === 0) { this.mats.fill(0, 0, 16); this.mats[15] = 1; this.cols.fill(0, 0, 4); this.n = 1; }
  if (this.grown) {
    mesh.thinInstanceSetBuffer('matrix', this.mats, 16, false);
    mesh.thinInstanceSetBuffer('color', this.cols, 4, false);
    this.grown = false;
  } else {
    mesh.thinInstanceBufferUpdated('matrix');
    mesh.thinInstanceBufferUpdated('color');
  }
  mesh.thinInstanceCount = this.n;
};

var tmpM = new Matrix(), tmpQ = new Quaternion(), tmpS = new Vector3(), tmpP = new Vector3();

// Einheitswürfel mit eigenen Flächennormalen
function makeBox(scene) {
  var F = [
    [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[-1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, 0, 1], [-1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]]
  ];
  var pos = [], nor = [], uv = [], ind = [];
  F.forEach(function (f) {
    var n = f[0], u = f[1], v = f[2], b = pos.length / 3;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
      pos.push(n[0] * 0.5 + u[0] * c[0] * 0.5 + v[0] * c[1] * 0.5, n[1] * 0.5 + u[1] * c[0] * 0.5 + v[1] * c[1] * 0.5, n[2] * 0.5 + u[2] * c[0] * 0.5 + v[2] * c[1] * 0.5);
      nor.push(n[0], n[1], n[2]); uv.push((c[0] + 1) / 2, (c[1] + 1) / 2);
    });
    ind.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  var m = new Mesh('box', scene), vd = new VertexData();
  vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = ind; vd.applyToMesh(m);
  return m;
}

// ---------- Renderer ----------
function Renderer(canvas, minimap, game) {
  var R = this.R = PX.RULES; this.S = PX.Sim; this.T = R.TERRAIN;
  this.W = R.MAP_W; this.H = R.MAP_H;
  this.canvas = canvas; this.game = game;
  this.mini = minimap; this.mctx = minimap.getContext('2d');
  this.cam = { zoom: 1 };
  this.target = new Vector3(this.W / 2, 0, this.H / 2);
  this.time = 0;

  var engine = this.engine = new Engine(canvas, true, { antialias: true, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance', doNotHandleContextLost: true }, false);
  var scene = this.scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.015, 0.025, 0.045, 1);
  scene.ambientColor = new Color3(0.25, 0.28, 0.33);
  scene.skipPointerMovePicking = true;
  if (scene.detachControl) scene.detachControl();

  var cam = this.camera = new TargetCamera('cam', new Vector3(0, 50, 0), scene);
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  cam.minZ = 1; cam.maxZ = 400;

  var sky = new HemisphericLight('sky', new Vector3(0.2, 1, 0.1), scene);
  sky.intensity = 0.42; sky.diffuse = new Color3(0.62, 0.72, 0.88); sky.groundColor = new Color3(0.14, 0.13, 0.15); sky.specular = new Color3(0, 0, 0);
  var sun = this.sun = new DirectionalLight('sun', new Vector3(-0.45, -1, -0.8).normalize(), scene);
  sun.intensity = 1.45; sun.diffuse = new Color3(1.0, 0.94, 0.84); sun.specular = new Color3(0.5, 0.5, 0.5);
  sun.autoUpdateExtends = false; sun.shadowMinZ = 1; sun.shadowMaxZ = 140;
  var sg = this.shadows = new ShadowGenerator(2048, sun);
  sg.usePercentageCloserFiltering = true;
  sg.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  sg.bias = 0.0015; sg.normalBias = 0.02; sg.darkness = 0.25;

  var pipe = this.pipeline = new DefaultRenderingPipeline('pipe', true, scene, [cam]);
  pipe.samples = 4;
  pipe.fxaaEnabled = true;
  pipe.bloomEnabled = true; pipe.bloomThreshold = 0.72; pipe.bloomWeight = 0.55; pipe.bloomKernel = 48; pipe.bloomScale = 0.5;
  pipe.imageProcessingEnabled = true;
  var ip = pipe.imageProcessing;
  ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.exposure = 1.15; ip.contrast = 1.18;
  ip.vignetteEnabled = true; ip.vignetteWeight = 2.2; ip.vignetteColor = new Color4(0, 0.01, 0.03, 0); ip.vignetteStretch = 0.4;

  // 2D-Ebene für Balken, Auswahlrahmen und Hinweise
  var ov = this.overlay = document.createElement('canvas');
  ov.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  canvas.parentNode.insertBefore(ov, canvas.nextSibling);
  this.octx = ov.getContext('2d');
  this.flakes = [];
  for (var i = 0; i < 110; i++) this.flakes.push({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.8, v: 0.3 + Math.random() * 0.7 });

  this.buildMaterials();
  this.buildShapes();
  this.buildTerrain();
  this.updateCamera();
}

// ---------- Materialien und Grundkörper ----------
Renderer.prototype.buildMaterials = function () {
  var scene = this.scene, m = this.mats = {};
  var lit = m.lit = new StandardMaterial('lit', scene);
  lit.diffuseColor = new Color3(1, 1, 1); lit.specularColor = new Color3(0.28, 0.28, 0.3); lit.specularPower = 48;
  lit.ambientColor = new Color3(0.35, 0.35, 0.35);
  var glow = m.glow = new StandardMaterial('glow', scene);
  glow.disableLighting = true; glow.diffuseColor = new Color3(0, 0, 0); glow.emissiveColor = new Color3(1, 1, 1);
  var fx = m.fx = new StandardMaterial('fx', scene);
  fx.disableLighting = true; fx.diffuseColor = new Color3(0, 0, 0); fx.emissiveColor = new Color3(1, 1, 1); fx.alpha = 0.999; fx.backFaceCulling = false;
  var ghost = m.ghost = new StandardMaterial('ghost', scene);
  ghost.diffuseColor = new Color3(1, 1, 1); ghost.specularColor = new Color3(0.1, 0.1, 0.1); ghost.alpha = 0.5;
  var smoke = m.smoke = new StandardMaterial('smoke', scene);
  smoke.diffuseColor = new Color3(1, 1, 1); smoke.specularColor = new Color3(0, 0, 0); smoke.alpha = 0.999; smoke.backFaceCulling = false;
};
Renderer.prototype.buildShapes = function () {
  var scene = this.scene, sh = this.shapes = {};
  function flat(mesh) { mesh.convertToFlatShadedMesh(); return mesh; }
  sh.box = makeBox(scene);
  [3, 4, 6, 8, 12, 20].forEach(function (n) { sh['cyl' + n] = flat(CreateCylinder('cyl' + n, { height: 1, diameter: 1, tessellation: n }, scene)); });
  sh.cone4 = flat(CreateCylinder('cone4', { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 4 }, scene));
  sh.cone6 = flat(CreateCylinder('cone6', { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 6 }, scene));
  sh.cone12 = flat(CreateCylinder('cone12', { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 12 }, scene));
  sh.frust4 = flat(CreateCylinder('frust4', { height: 1, diameterTop: 0.35, diameterBottom: 1, tessellation: 4 }, scene));
  sh.frust8 = flat(CreateCylinder('frust8', { height: 1, diameterTop: 0.6, diameterBottom: 1, tessellation: 8 }, scene));
  sh.sphere = CreateSphere('sphere', { segments: 10, diameter: 1 }, scene);
  sh.ico = flat(CreateSphere('ico', { segments: 3, diameter: 1 }, scene));
  sh.ring = CreateTorus('ring', { diameter: 1, thickness: 0.05, tessellation: 40 }, scene);
  for (var k in sh) sh[k].setEnabled(false);
  this.batches = {};
  this.batchList = [];
  // alle Stapel vorab anlegen
  var self = this;
  ['lit', 'glow', 'fx', 'ghost', 'smoke'].forEach(function (m) { Object.keys(sh).forEach(function (k) { self.batch(m, k); }); });
};
// Stapel je Material und Grundkörper (lazy)
Renderer.prototype.batch = function (mat, shape) {
  var key = mat + ':' + shape, b = this.batches[key];
  if (b) return b;
  // eigenes Mesh je Stapel (kein clone(): Klone teilen Instanzdaten mit ihrer Quelle)
  var mesh = new Mesh(key, this.scene);
  VertexData.ExtractFromMesh(this.shapes[shape]).applyToMesh(mesh);
  mesh.material = this.mats[mat];
  if (mat === 'fx' || mat === 'smoke' || mat === 'ghost') mesh.hasVertexAlpha = true;
  if (mat === 'lit') { this.shadows.getShadowMap().renderList.push(mesh); mesh.receiveShadows = true; }
  b = this.batches[key] = new Batch(mesh);
  this.batchList.push(b);
  return b;
};

// ---------- Modell-Hilfen: Teile relativ zu einem Objekt ----------
Renderer.prototype.frame = function (x, y, z, facing) {
  this.fx0 = x; this.fy0 = z; this.fz0 = y; this.fang = -(facing || 0);
  this.fcos = Math.cos(this.fang); this.fsin = Math.sin(this.fang);
};
// lx: nach vorn, ly: hoch, lz: zur Seite; s*: Grösse; yaw/pitch/roll: eigene Drehung des Teils
Renderer.prototype.put = function (mat, shape, col, a, lx, ly, lz, sx, sy, sz, yaw, pitch, roll) {
  var b = this.batch(mat, shape);
  if (b.n >= b.cap) b.grow(b.cap * 2);
  var c = this.fcos, s = this.fsin;
  tmpP.set(this.fx0 + lx * c + lz * s, this.fy0 + ly, this.fz0 - lx * s + lz * c);
  tmpS.set(sx, sy, sz);
  Quaternion.RotationYawPitchRollToRef(this.fang + (yaw || 0), pitch || 0, roll || 0, tmpQ);
  Matrix.ComposeToRef(tmpS, tmpQ, tmpP, tmpM);
  tmpM.copyToArray(b.mats, b.n * 16);
  var o = b.n * 4;
  b.cols[o] = col[0]; b.cols[o + 1] = col[1]; b.cols[o + 2] = col[2]; b.cols[o + 3] = a == null ? 1 : a;
  b.n++;
};
Renderer.prototype.part = function (shape, col, lx, ly, lz, sx, sy, sz, yaw, pitch, roll) {
  this.put(this.ghostMode ? 'ghost' : 'lit', shape, this.dim ? tint(col, this.dim) : col, this.ghostMode ? 0.5 : 1, lx, ly, lz, sx, sy, sz, yaw, pitch, roll);
};
Renderer.prototype.glowPart = function (shape, col, lx, ly, lz, sx, sy, sz, yaw, pitch, roll) {
  if (this.ghostMode) { this.put('ghost', shape, col, 0.5, lx, ly, lz, sx, sy, sz, yaw, pitch, roll); return; }
  this.put('glow', shape, this.dim ? tint(col, this.dim * 0.8) : col, 1, lx, ly, lz, sx, sy, sz, yaw, pitch, roll);
};
// Balken zwischen zwei lokalen Punkten
Renderer.prototype.beam = function (mat, col, a, p, q, w) {
  var dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
  var yaw = -Math.atan2(dz, dx) - this.fang, pitch = 0, roll = Math.asin(Math.max(-1, Math.min(1, dy / len)));
  // Box entlang lokaler X-Achse: erst rollen (Steigung), dann gieren
  this.put(mat, 'box', col, a, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, len, w, w, yaw, pitch, roll);
};

// ---------- Gelände ----------
Renderer.prototype.groundY = function (x, y) { return this.S.heightAt(this.game, x, y) * HS; };
Renderer.prototype.cornerHeights = function (x, y) {
  var g = this.game, W = this.W, i = y * W + x, l = g.level[i] * HS, c = [l, l, l, l]; // 00 10 01 11
  if (g.ramp[i]) {
    switch (g.rampDir[i]) {
      case 0: c[1] += HS; c[3] += HS; break;
      case 1: c[0] += HS; c[2] += HS; break;
      case 2: c[2] += HS; c[3] += HS; break;
      default: c[0] += HS; c[1] += HS;
    }
  }
  if (g.terrain[i] === this.T.ROCK) {
    var self = this;
    c = c.map(function (v, k) { var vx = x + (k & 1), vy = y + (k >> 1); return v + self.rockLift(vx, vy); });
  }
  return c;
};
Renderer.prototype.rockLift = function (vx, vy) { return 0.55 + smooth(vx / 2.2 + 5, vy / 2.2) * 1.0 + hash(vx * 3, vy * 5) * 0.3; };

Renderer.prototype.buildTerrain = function () {
  var g = this.game, W = this.W, H = this.H, T = this.T, scene = this.scene, self = this;
  // Bodentextur
  this.groundTex = new DynamicTexture('groundTex', { width: W * TEX, height: H * TEX }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  this.groundTex.wrapU = this.groundTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  this.groundTex.anisotropicFilteringLevel = 8;
  var gctx = this.groundTex.getContext();
  this.groundImg = gctx.createImageData(W * TEX, H * TEX);
  this.paintGround(0, 0, W, H);
  gctx.putImageData(this.groundImg, 0, 0);
  this.groundTex.update(true);
  var y, x;
  // Nebel (multipliziert über Boden und Klippen)
  this.fogTex = new DynamicTexture('fogTex', { width: W, height: H }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  this.fogTex.wrapU = this.fogTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  this.fogImg = this.fogTex.getContext().createImageData(W, H);
  this.fogMini = document.createElement('canvas'); this.fogMini.width = W; this.fogMini.height = H;
  this.fogMiniData = this.fogMini.getContext('2d').createImageData(W, H);

  // Oberflächen
  var pos = [], nor = [], uv = [], ind = [];
  var wpos = [], wnor = [], wcol = [], wuv = [], wind = [];
  var corners = [];
  for (var ty = 0; ty < H; ty++) for (var tx = 0; tx < W; tx++) corners.push(this.cornerHeights(tx, ty));
  function tri(P, N, U, I, a, b, c, up) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= l; ny /= l; nz /= l;
    if (nx * up[0] + ny * up[1] + nz * up[2] < 0) { nx = -nx; ny = -ny; nz = -nz; var t = b; b = c; c = t; }
    var base = P.length / 3;
    [a, b, c].forEach(function (p) { P.push(p[0], p[1], p[2]); N.push(nx, ny, nz); U.push(p[0] / W, 1 - p[2] / H); });
    // Babylon (rechtshändig): Dreiecke gegen den Uhrzeigersinn von aussen
    I.push(base, base + 2, base + 1);
  }
  // Abgeschrägte Ecken: an Klippenecken wird der Eckpunkt der oberen Felder diagonal verschoben
  // (aussen liegende Ecke nach innen, innen liegende nach aussen), damit Diagonalen nicht als Treppe erscheinen.
  var VW = W + 1, offX = new Float32Array(VW * (H + 1)), offZ = new Float32Array(VW * (H + 1)), offH = new Float32Array(VW * (H + 1)).fill(1e9);
  var CH = this.R.HEIGHT && this.R.HEIGHT.chamfer != null ? this.R.HEIGHT.chamfer : 0.62;
  var QT = [[-1, -1, 3], [0, -1, 2], [-1, 0, 1], [0, 0, 0]];   // Felder um einen Eckpunkt und ihre Ecke
  for (var vy = 1; vy < H; vy++) for (var vx = 1; vx < W; vx++) {
    var hs = QT.map(function (q) { return corners[(vy + q[1]) * W + vx + q[0]][q[2]]; });
    var lo = Math.min.apply(null, hs), hi = Math.max.apply(null, hs);
    if (hi - lo < 0.05 || hs.some(function (h) { return h > lo + 0.05 && h < hi - 0.05; })) continue;
    var high = hs.map(function (h) { return h > lo + 0.05; }), nh = high.filter(Boolean).length, q;
    if (nh === 1) q = QT[high.indexOf(true)];
    else if (nh === 3) q = QT[high.indexOf(false)];
    else continue;
    var vi = vy * VW + vx;
    offX[vi] = (q[0] + 0.5) * CH; offZ[vi] = (q[1] + 0.5) * CH; offH[vi] = lo + 0.05;
  }
  function P(tx, ty, k, h) {
    var vx = tx + (k & 1), vy = ty + (k >> 1), vi = vy * VW + vx;
    if (h > offH[vi]) return [vx + offX[vi], h, vy + offZ[vi]];
    return [vx, h, vy];
  }
  var UPV = [0, 1, 0];
  for (ty = 0; ty < H; ty++) for (tx = 0; tx < W; tx++) {
    var c = corners[ty * W + tx];
    var p00 = P(tx, ty, 0, c[0]), p10 = P(tx, ty, 1, c[1]), p01 = P(tx, ty, 2, c[2]), p11 = P(tx, ty, 3, c[3]);
    tri(pos, nor, uv, ind, p00, p10, p11, UPV);
    tri(pos, nor, uv, ind, p00, p11, p01, UPV);
  }
  // Klippen: Wand zwischen einem Feld und einem tieferen Nachbarn
  var SIDES = [
    { d: [1, 0], a: [1, 3], b: [0, 2], e0: [1, 0], e1: [1, 1], n: [1, 0, 0] },
    { d: [-1, 0], a: [0, 2], b: [1, 3], e0: [0, 0], e1: [0, 1], n: [-1, 0, 0] },
    { d: [0, 1], a: [2, 3], b: [0, 1], e0: [0, 1], e1: [1, 1], n: [0, 0, 1] },
    { d: [0, -1], a: [0, 1], b: [2, 3], e0: [0, 0], e1: [1, 0], n: [0, 0, -1] }
  ];
  for (ty = 0; ty < H; ty++) for (tx = 0; tx < W; tx++) {
    var ca = corners[ty * W + tx], rockA = g.terrain[ty * W + tx] === T.ROCK;
    SIDES.forEach(function (sd) {
      var nx = tx + sd.d[0], ny = ty + sd.d[1], a1 = ca[sd.a[0]], a2 = ca[sd.a[1]], b1, b2;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) { b1 = b2 = -0.8; }
      else { var cb = corners[ny * W + nx]; b1 = cb[sd.b[0]]; b2 = cb[sd.b[1]]; }
      if (a1 - b1 < 0.02 && a2 - b2 < 0.02) return;
      var bot1 = Math.min(a1, b1), bot2 = Math.min(a2, b2);
      // obere Kante mit den Ecken von A, untere mit denen von B (beide ggf. abgeschrägt)
      var T1 = P(tx, ty, sd.a[0], a1), T2 = P(tx, ty, sd.a[1], a2);
      var inB = nx >= 0 && ny >= 0 && nx < W && ny < H;
      var B1 = inB ? P(nx, ny, sd.b[0], bot1) : [T1[0], bot1, T1[2]], B2 = inB ? P(nx, ny, sd.b[1], bot2) : [T2[0], bot2, T2[2]];
      if (a1 <= b1 + 0.02) B1 = T1.slice(); if (a2 <= b2 + 0.02) B2 = T2.slice();
      var diff = Math.max(a1 - bot1, a2 - bot2), rows = Math.max(1, Math.ceil(diff / 0.32)), cols = 3;
      var grid = [];
      for (var j = 0; j <= rows; j++) {
        var row = [];
        for (var i = 0; i <= cols; i++) {
          var u = i / cols, s = j / rows;
          var tpx = T1[0] + (T2[0] - T1[0]) * u, tpz = T1[2] + (T2[2] - T1[2]) * u;
          var bpx = B1[0] + (B2[0] - B1[0]) * u, bpz = B1[2] + (B2[2] - B1[2]) * u;
          var px = bpx + (tpx - bpx) * s, pz = bpz + (tpz - bpz) * s;
          var bot = bot1 + (bot2 - bot1) * u, top = a1 + (a2 - a1) * u, py = bot + (top - bot) * s;
          if (i > 0 && i < cols && j > 0 && j < rows) {
            var k = (hash(Math.round(px * 13 + py * 7), Math.round(pz * 11 - py * 5)) - 0.4) * 0.14;
            px += sd.n[0] * k; pz += sd.n[2] * k; py += (hash(Math.round(px * 17), Math.round(pz * 19)) - 0.5) * 0.08;
          }
          row.push([px, py, pz, s]);
        }
        grid.push(row);
      }
      for (j = 0; j < rows; j++) for (var i2 = 0; i2 < cols; i2++) {
        var q00 = grid[j][i2], q10 = grid[j][i2 + 1], q01 = grid[j + 1][i2], q11 = grid[j + 1][i2 + 1];
        [[q00, q10, q11], [q00, q11, q01]].forEach(function (t3) {
          var before = wpos.length / 3;
          tri(wpos, wnor, wuv, wind, t3[0], t3[1], t3[2], sd.n);
          var hm = (t3[0][3] + t3[1][3] + t3[2][3]) / 3, n = hash(Math.round(t3[0][0] * 31 + t3[0][1] * 17), Math.round(t3[0][2] * 29));
          var base = rockA ? [0.56, 0.58, 0.62] : [0.52, 0.5, 0.5];
          var col = tint(base, 0.82 + n * 0.3);
          col = mixc(col, [0.2, 0.22, 0.26], (1 - hm) * 0.35);
          if ((n > 0.82 && hm > 0.4) || (hm > 0.85 && !rockA)) col = mixc(col, [0.9, 0.94, 0.98], 0.65);   // Schnee in Ritzen und an der Kante
          for (var v = before; v < before + 3; v++) wcol.push(col[0], col[1], col[2], 1);
        });
      }
    });
  }
  var top = this.terrainTop = new Mesh('terrainTop', scene);
  var vd = new VertexData(); vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = ind; vd.applyToMesh(top);
  var walls = this.terrainWalls = new Mesh('terrainWalls', scene);
  var wd = new VertexData(); wd.positions = wpos; wd.normals = wnor; wd.uvs = wuv; wd.colors = wcol; wd.indices = wind; wd.applyToMesh(walls);
  var mt = new StandardMaterial('groundMat', scene);
  mt.diffuseTexture = this.groundTex; mt.specularColor = new Color3(0.06, 0.07, 0.08);
  mt.lightmapTexture = this.fogTex; mt.useLightmapAsShadowmap = true; mt.backFaceCulling = false;
  top.material = mt;
  var mw = new StandardMaterial('wallMat', scene);
  mw.diffuseColor = new Color3(1, 1, 1); mw.specularColor = new Color3(0.08, 0.08, 0.1);
  mw.lightmapTexture = this.fogTex; mw.useLightmapAsShadowmap = true; mw.backFaceCulling = false;
  walls.material = mw;
  [top, walls].forEach(function (m) { m.receiveShadows = true; m.isPickable = false; m.freezeWorldMatrix(); self.shadows.getShadowMap().renderList.push(m); });
  // Boden unterhalb der Karte
  var under = CreateBox('under', { width: W + 80, depth: H + 80, height: 0.2 }, scene);
  under.position.set(W / 2, -0.9, H / 2);
  var mu = new StandardMaterial('underMat', scene); mu.diffuseColor = new Color3(0.03, 0.045, 0.07); mu.specularColor = new Color3(0, 0, 0);
  under.material = mu;

  // Minikarte
  this.miniTerrain = document.createElement('canvas'); this.miniTerrain.width = W; this.miniTerrain.height = H;
  var mctx = this.miniTerrain.getContext('2d');
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) this.drawMiniTile(mctx, x, y);
  // Deko: Felsbrocken und Eisschollen (fest, nur Darstellung)
  this.decor = [];
  for (y = 1; y < H - 1; y++) for (x = 1; x < W - 1; x++) {
    var ii = y * W + x;
    if (g.terrain[ii] !== T.GROUND || g.ramp[ii]) continue;
    var h1 = hash(x * 7 + 3, y * 13 + 1);
    if (h1 < 0.07) this.decor.push({ x: x + 0.2 + hash(x, y + 5) * 0.6, y: y + 0.2 + hash(y, x + 5) * 0.6, s: 0.12 + hash(x + 9, y) * 0.22, r: hash(y + 2, x) * 6, ice: h1 < 0.02 });
  }
};
// Bodentextur Bildpunkt für Bildpunkt: weiche Schneeverwehungen, Lagerstätten mit ausgefransten Rändern
function fbm(x, y) { return smooth(x, y) * 0.55 + smooth(x * 2.1 + 7, y * 2.1 + 3) * 0.28 + smooth(x * 4.3 + 1, y * 4.3 + 9) * 0.17; }
Renderer.prototype.paintGround = function (x0, y0, x1, y1) {
  var g = this.game, T = this.T, W = this.W, H = this.H, img = this.groundImg, d = img.data, iw = W * TEX;
  for (var py = y0 * TEX; py < y1 * TEX; py++) {
    for (var px = x0 * TEX; px < x1 * TEX; px++) {
      var x = (px + 0.5) / TEX, y = (py + 0.5) / TEX;
      var jx = x + (smooth(x * 1.9, y * 1.9) - 0.5) * 0.55, jy = y + (smooth(x * 1.9 + 11, y * 1.9 + 5) - 0.5) * 0.55;
      var tx = Math.max(0, Math.min(W - 1, Math.floor(jx))), ty = Math.max(0, Math.min(H - 1, Math.floor(jy)));
      var ti = ty * W + tx, t = g.terrain[ti];
      var ox = Math.floor(x), oy = Math.floor(y), oi = Math.max(0, Math.min(W * H - 1, oy * W + ox));
      // Lagerstätten nur auf gleicher Höhe ausfransen, Fels nie in den Boden ziehen
      if (t === T.ROCK || g.terrain[oi] === T.ROCK || g.level[ti] !== g.level[oi]) { t = g.terrain[oi]; ti = oi; }
      var n = fbm(x / 6, y / 6), grain = hash(px, py) - 0.5;
      var snow = Math.max(0, Math.min(1, (fbm(x / 3.5 + 20, y / 3.5) - 0.48) * 4));
      var lv = g.level[oi];
      var r = 60 + n * 30 + lv * 7, gg = 72 + n * 32 + lv * 8, bb = 86 + n * 34 + lv * 8;
      r += (205 - r) * snow * 0.85; gg += (218 - gg) * snow * 0.85; bb += (232 - bb) * snow * 0.85;
      if (t === T.ORE) {
        var o = fbm(x * 1.3, y * 1.3), spark = hash(px * 3, py * 7) > 0.965;
        r = 92 + o * 40; gg = 54 + o * 18; bb = 38 + o * 10;
        if (o > 0.6) { r = 170; gg = 86; bb = 44; }
        if (spark) { r = 240; gg = 160; bb = 90; }
      } else if (t === T.CRYSTAL) {
        var c = fbm(x * 2.2, y * 2.2);
        r = 20 + c * 20; gg = 48 + c * 40; bb = 62 + c * 50;
        if (Math.abs(c - 0.55) < 0.035) { r = 120; gg = 230; bb = 255; }
      } else if (t === T.ICE) {
        var ic = fbm(x * 1.6 + 5, y * 1.6);
        r = 158 + ic * 40; gg = 196 + ic * 30; bb = 222 + ic * 25;
        if (Math.abs(ic - 0.5) < 0.012) { r = 70; gg = 120; bb = 150; }
      } else if (t === T.ROCK) {
        r = 88 + n * 30; gg = 93 + n * 30; bb = 100 + n * 30;
        if (snow > 0.2 || n > 0.62) { r = 210; gg = 222; bb = 234; }
      }
      if (g.ramp[oi]) {
        var dd = g.rampDir[oi], f = dd < 2 ? x - ox : y - oy;
        if ((f * 5) % 1 < 0.22) { r *= 0.78; gg *= 0.78; bb *= 0.8; }
      }
      var k = (py * iw + px) * 4;
      d[k] = Math.max(0, Math.min(255, r + grain * 14)); d[k + 1] = Math.max(0, Math.min(255, gg + grain * 14)); d[k + 2] = Math.max(0, Math.min(255, bb + grain * 14)); d[k + 3] = 255;
    }
  }
};
var MINI = { 0: [58, 72, 86], 1: [104, 110, 118], 2: [200, 116, 60], 3: [127, 227, 255], 4: [191, 220, 238] };
Renderer.prototype.drawMiniTile = function (m, x, y) {
  var g = this.game, i = y * this.W + x, t = g.terrain[i], c = MINI[t] || MINI[0];
  var k = t === this.T.GROUND ? 0.8 + g.level[i] * 0.22 + (g.ramp[i] ? 0.1 : 0) : 1;
  m.fillStyle = 'rgb(' + Math.min(255, c[0] * k | 0) + ',' + Math.min(255, c[1] * k | 0) + ',' + Math.min(255, c[2] * k | 0) + ')';
  m.fillRect(x, y, 1, 1);
};
Renderer.prototype.updateTerrain = function () {
  var g = this.game;
  if (!g.terrainDirty.length) return;
  var ctx = this.groundTex.getContext(), m = this.miniTerrain.getContext('2d');
  g.terrainDirty.forEach(function (i) {
    var x = i % this.W, y = (i / this.W) | 0;
    this.paintGround(Math.max(0, x - 1), Math.max(0, y - 1), Math.min(this.W, x + 2), Math.min(this.H, y + 2));
    ctx.putImageData(this.groundImg, 0, 0, Math.max(0, x - 1) * TEX, Math.max(0, y - 1) * TEX, 3 * TEX, 3 * TEX);
    ctx.fillStyle = 'rgba(70,55,45,0.5)'; ctx.fillRect(x * TEX + 3, y * TEX + 3, TEX - 6, TEX - 6);
    this.drawMiniTile(m, x, y);
  }, this);
  g.terrainDirty.length = 0;
  this.groundTex.update(true);
};
Renderer.prototype.updateFog = function (pid) {
  var p = this.game.players[pid], d = this.fogImg.data, md = this.fogMiniData.data, n = this.W * this.H;
  for (var i = 0; i < n; i++) {
    var v = p.visible[i] ? 255 : p.explored[i] ? 105 : 14;
    d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = Math.min(255, v + 12); d[i * 4 + 3] = 255;
    md[i * 4] = 5; md[i * 4 + 1] = 9; md[i * 4 + 2] = 16; md[i * 4 + 3] = p.visible[i] ? 0 : p.explored[i] ? 125 : 250;
  }
  this.fogTex.getContext().putImageData(this.fogImg, 0, 0);
  this.fogTex.update(true);
  this.fogMini.getContext('2d').putImageData(this.fogMiniData, 0, 0);
};

// ---------- Kamera und Projektion ----------
Renderer.prototype.ppu = function () { return BASE_PPU * this.cam.zoom; };
Renderer.prototype.updateCamera = function () {
  var cw = this.canvas.width, ch = this.canvas.height, k = 1 / this.ppu(), cam = this.camera, t = this.target;
  cam.orthoLeft = -cw / 2 * k; cam.orthoRight = cw / 2 * k; cam.orthoTop = ch / 2 * k; cam.orthoBottom = -ch / 2 * k;
  cam.position.set(t.x - FWD.x * 120, t.y - FWD.y * 120, t.z - FWD.z * 120);
  cam.setTarget(t);
  // Schattenausschnitt folgt dem Bild
  var span = Math.sqrt(cw * cw + ch * ch) * k / SINE;
  this.sun.shadowFrustumSize = Math.min(200, span * 1.1 + 6);
  this.sun.position.set(t.x - this.sun.direction.x * 60, t.y - this.sun.direction.y * 60, t.z - this.sun.direction.z * 60);
};
Renderer.prototype.worldToScreen = function (x, y, h) {
  var t = this.target, dx = x - t.x, dy = (h || 0) - t.y, dz = y - t.z, p = this.ppu();
  return { x: this.canvas.width / 2 + (dx * RIGHT.x + dz * RIGHT.z) * p, y: this.canvas.height / 2 - (dx * UP.x + dy * UP.y + dz * UP.z) * p };
};
// Strahl durch den Bildpunkt mit dem Gelände schneiden
Renderer.prototype.screenToWorld = function (sx, sy) {
  var p = this.ppu(), a = (sx - this.canvas.width / 2) / p, b = -(sy - this.canvas.height / 2) / p, t = this.target;
  var qx = t.x + RIGHT.x * a + UP.x * b, qy = t.y + UP.y * b, qz = t.z + RIGHT.z * a + UP.z * b;
  var top = 2 * HS + 0.2, s = (qy - top) / -FWD.y, last = null, W = this.W, H = this.H;
  for (var i = 0; i < 80; i++) {
    var x = qx + FWD.x * s, y = qy + FWD.y * s, z = qz + FWD.z * s;
    var gy = x >= 0 && z >= 0 && x < W && z < H ? this.groundY(x, z) : 0;
    if (y <= gy) {
      if (last) { // verfeinern
        var lo = last, hi = s;
        for (var r = 0; r < 6; r++) {
          var mid = (lo + hi) / 2, mx = qx + FWD.x * mid, my = qy + FWD.y * mid, mz = qz + FWD.z * mid;
          var mg = mx >= 0 && mz >= 0 && mx < W && mz < H ? this.groundY(mx, mz) : 0;
          if (my <= mg) hi = mid; else lo = mid;
        }
        s = hi;
      }
      return { x: qx + FWD.x * s, y: qz + FWD.z * s };
    }
    last = s; s += 0.08;
  }
  s = qy / -FWD.y;
  return { x: qx + FWD.x * s, y: qz + FWD.z * s };
};
Renderer.prototype.centerOn = function (wx, wy) { this.target.set(wx, 0, wy); this.clampCam(); };
Renderer.prototype.clampCam = function () {
  var t = this.target;
  t.x = Math.max(2, Math.min(this.W - 2, t.x)); t.z = Math.max(2, Math.min(this.H - 2, t.z));
};
Renderer.prototype.panBy = function (dx, dy) {
  var p = this.ppu(), a = dx / p, b = -dy / p / SINE;
  this.target.x += RIGHT.x * a + HF.x * b; this.target.z += RIGHT.z * a + HF.z * b;
  this.clampCam();
};
Renderer.prototype.zoomAt = function (sx, sy, f) {
  var before = this.screenToWorld(sx, sy);
  this.cam.zoom = Math.max(0.45, Math.min(2.4, this.cam.zoom * f));
  var after = this.screenToWorld(sx, sy);
  this.target.x += before.x - after.x; this.target.z += before.y - after.y;
  this.clampCam();
};
Renderer.prototype.entityY = function (e) {
  if (e.kind === 'building') return this.game.level[Math.floor(e.ty) * this.W + Math.floor(e.tx)] * HS;
  return this.groundY(e.x, e.y) + (e.def.air ? AIR_Y : 0);
};
Renderer.prototype.screenPos = function (e) {
  var h = this.entityY(e) + (e.kind === 'unit' ? 0.25 : 0.5);
  return this.worldToScreen(e.x, e.y, h);
};
Renderer.prototype.viewRange = function () {
  var cw = this.canvas.width, ch = this.canvas.height, self = this;
  var pts = [[0, 0], [cw, 0], [0, ch], [cw, ch]].map(function (p) {
    var a = (p[0] - cw / 2) / self.ppu(), b = -(p[1] - ch / 2) / self.ppu(), t = self.target;
    var qx = t.x + RIGHT.x * a + UP.x * b, qy = UP.y * b, qz = t.z + RIGHT.z * a + UP.z * b;
    var s0 = (qy - 2.5) / -FWD.y, s1 = (qy + 1) / -FWD.y;
    return [[qx + FWD.x * s0, qz + FWD.z * s0], [qx + FWD.x * s1, qz + FWD.z * s1]];
  });
  var xs = [], ys = [];
  pts.forEach(function (pp) { pp.forEach(function (q) { xs.push(q[0]); ys.push(q[1]); }); });
  return { x0: Math.min.apply(null, xs) - 2, x1: Math.max.apply(null, xs) + 2, y0: Math.min.apply(null, ys) - 2, y1: Math.max.apply(null, ys) + 2 };
};

// ---------- Einheiten ----------
Renderer.prototype.drawUnit = function (u, team, t) {
  var d = u.def, helio = d.faction === 'heliopathen', P = PAL[d.faction] || PAL.terraner, self = this;
  var flash = u.hitFlash > 0, body = flash ? [1, 1, 1] : team, light = tint(team, 1.4), dark = P.dark;
  var moving = u.order && (u.order.type === 'move' || u.order.type === 'amove' || u.order.type === 'build') && !u.working;
  var y = this.groundY(u.x, u.y);
  if (d.air) y += AIR_Y + Math.sin(t * 2.5 + u.id) * 0.08;
  this.frame(u.x, u.y, y, u.facing);
  switch (d.category) {
    case 'Infanterie': {
      var spots = [[0.14, 0], [-0.1, -0.17], [-0.1, 0.17]];
      spots.forEach(function (s, i) {
        var bob = moving ? Math.abs(Math.sin(t * 9 + i * 2 + u.id)) * 0.04 : 0;
        if (helio) {
          // Chitin-Krieger: gebeugter Körper, drei Beine, leuchtende Augen
          for (var k = 0; k < 3; k++) {
            var la = Math.PI + (k - 1) * 0.8;
            self.part('box', dark, s[0] + Math.cos(la) * 0.07, 0.06, s[1] + Math.sin(la) * 0.07, 0.03, 0.14, 0.03, -la, 0, 0.5);
          }
          self.part('ico', P.hull, s[0], 0.2 + bob, s[1], 0.17, 0.2, 0.15);
          self.part('cone6', body, s[0] + 0.03, 0.31 + bob, s[1], 0.1, 0.12, 0.1, 0, 0, -0.5);
          self.glowPart('sphere', P.glow, s[0] + 0.08, 0.27 + bob, s[1], 0.04, 0.04, 0.04);
          if (d.id === 'heliopathen-sonnenspeer') {
            self.part('box', P.trim, s[0] + 0.1, 0.32 + bob, s[1] + 0.04, 0.34, 0.025, 0.025, 0, 0, 0.35);
            self.glowPart('sphere', [1, 0.86, 0.45], s[0] + 0.25, 0.39 + bob, s[1] + 0.04, 0.07, 0.07, 0.07);
          }
        } else {
          self.part('box', dark, s[0], 0.07, s[1], 0.07, 0.14, 0.09);
          self.part('box', body, s[0], 0.2 + bob, s[1], 0.09, 0.13, 0.12);
          self.part('box', P.hull, s[0] - 0.05, 0.21 + bob, s[1], 0.05, 0.1, 0.1);      // Tornister
          self.part('sphere', P.hull, s[0], 0.31 + bob, s[1], 0.08, 0.08, 0.08);
          self.glowPart('box', P.glow, s[0] + 0.035, 0.315 + bob, s[1], 0.02, 0.025, 0.06);
          self.part('box', dark, s[0] + 0.09, 0.22 + bob, s[1] + 0.05, 0.18, 0.03, 0.03);
        }
      });
      break;
    }
    case 'Unterstützung': {
      if (helio) {
        var spin = t * (u.working ? 3 : 0.6);
        for (var k2 = 0; k2 < 4; k2++) {
          var a2 = k2 * Math.PI / 2 + spin;
          self.part('box', dark, Math.cos(a2) * 0.17, 0.08, Math.sin(a2) * 0.17, 0.2, 0.03, 0.04, -a2, 0, -0.5);
        }
        this.part('sphere', P.hull, 0, 0.17, 0, 0.36, 0.24, 0.36);
        this.part('sphere', body, 0, 0.27, 0, 0.22, 0.16, 0.22);
        this.glowPart('sphere', P.glow, 0.1, 0.27, 0, 0.07, 0.07, 0.07);
      } else {
        this.part('box', dark, 0, 0.06, -0.15, 0.48, 0.12, 0.09);
        this.part('box', dark, 0, 0.06, 0.15, 0.48, 0.12, 0.09);
        this.part('box', P.hull, 0, 0.17, 0, 0.44, 0.12, 0.26);
        this.part('box', body, 0.02, 0.17, 0, 0.46, 0.04, 0.27);
        this.part('box', P.trim, -0.08, 0.28, 0, 0.18, 0.12, 0.2);
        this.glowPart('box', P.glow, -0.0, 0.3, 0, 0.02, 0.06, 0.16);
        var armUp = u.working ? 0.3 + Math.sin(t * 10) * 0.25 : 0.6;
        this.beam('lit', P.trim, 1, [-0.05, 0.33, 0.08], [0.3, 0.33 + Math.sin(armUp) * 0.15, 0.08], 0.04);
      }
      if (u.working && Math.sin(t * 23 + u.id) > 0.1) this.glowPart('sphere', [1, 0.95, 0.7], 0.36, 0.2, 0.08, 0.09, 0.09, 0.09);
      break;
    }
    case 'Fahrzeug': {
      var cmd = d.id === 'terraner-kommandofahrzeug', aa = d.id === 'terraner-flugabwehr';
      if (cmd) {
        for (var w = 0; w < 6; w++) this.part('cyl12', dark, (w % 3 - 1) * 0.24, 0.08, w < 3 ? -0.21 : 0.21, 0.16, 0.06, 0.16, 0, Math.PI / 2, 0);
        this.part('box', P.hull, 0, 0.2, 0, 0.74, 0.16, 0.38);
        this.part('box', body, 0, 0.29, 0, 0.5, 0.04, 0.39);
        this.part('box', P.panel, -0.1, 0.34, 0, 0.32, 0.12, 0.3);
        this.glowPart('box', P.glow, 0.065, 0.36, 0, 0.02, 0.06, 0.26);
        this.part('box', P.hull, -0.12, 0.6, 0, 0.025, 0.42, 0.025);
        this.part('cyl12', P.trim, -0.12, 0.8, 0, 0.3, 0.03, 0.3, t * 1.5, 0, 0.5);
        this.glowPart('sphere', [0.6, 0.9, 1], -0.12, 0.86, 0, 0.07 + 0.03 * Math.sin(t * 6), 0.07, 0.07);
      } else {
        this.part('box', dark, 0, 0.08, -0.22, 0.76, 0.16, 0.13);
        this.part('box', dark, 0, 0.08, 0.22, 0.76, 0.16, 0.13);
        this.part('box', P.hull, 0, 0.2, 0, 0.7, 0.14, 0.34);
        this.part('box', P.hull, 0.28, 0.17, 0, 0.18, 0.08, 0.32, 0, 0, -0.5);
        this.part('box', body, -0.05, 0.28, 0, 0.36, 0.035, 0.35);
        this.part('cyl6', P.panel, -0.04, 0.33, 0, 0.32, 0.12, 0.32);
        this.part('box', body, -0.04, 0.4, 0, 0.18, 0.03, 0.18);
        if (aa) {
          [-0.06, 0.06].forEach(function (o) { self.part('box', P.hull, 0.08, 0.5, o, 0.34, 0.035, 0.035, 0, 0, 0.9); });
          this.glowPart('box', [1, 0.5, 0.4], -0.12, 0.4, 0, 0.04, 0.04, 0.2);
        } else {
          [-0.045, 0.045].forEach(function (o) { self.part('box', P.hull, 0.33, 0.35, o, 0.46, 0.04, 0.04); });
        }
      }
      break;
    }
    case 'Mech': {
      var k = d.radius / 0.62, step = moving ? Math.sin(t * 7 + u.id) : 0;
      if (helio) {
        // Exoläufer: vier Spinnenbeine, Panzerkugel, Glutauge
        for (var l = 0; l < 4; l++) {
          var la2 = (l - 1.5) * 0.9 + (l < 2 ? 0 : Math.PI) - (l < 2 ? 0 : 0), sw = (l % 2 ? 1 : -1) * step * 0.2;
          var lx = Math.cos(la2 + sw) * 0.42 * k, lz = Math.sin(la2 + sw) * 0.42 * k;
          this.beam('lit', dark, 1, [0, 0.42 * k, 0], [lx * 0.7, 0.55 * k, lz * 0.7], 0.06 * k);
          this.beam('lit', dark, 1, [lx * 0.7, 0.55 * k, lz * 0.7], [lx, 0, lz], 0.05 * k);
        }
        this.part('ico', P.hull, 0, 0.5 * k, 0, 0.55 * k, 0.4 * k, 0.5 * k);
        this.part('ico', body, -0.05 * k, 0.66 * k, 0, 0.36 * k, 0.2 * k, 0.32 * k);
        this.glowPart('sphere', P.glow, 0.24 * k, 0.52 * k, 0, 0.14 * k, 0.14 * k, 0.14 * k);
        [-0.2, 0.2].forEach(function (o) { self.part('cone6', P.trim, 0.25 * k, 0.45 * k, o * k, 0.08 * k, 0.32 * k, 0.08 * k, 0, 0, -1.4); });
      } else {
        var lift1 = Math.max(0, step) * 0.06, lift2 = Math.max(0, -step) * 0.06;
        this.part('box', dark, step * 0.08 * k, 0.17 * k + lift1, -0.16 * k, 0.14 * k, 0.34 * k, 0.11 * k);
        this.part('box', dark, -step * 0.08 * k, 0.17 * k + lift2, 0.16 * k, 0.14 * k, 0.34 * k, 0.11 * k);
        this.part('box', P.panel, step * 0.08 * k, 0.03, -0.16 * k, 0.24 * k, 0.06, 0.15 * k);
        this.part('box', P.panel, -step * 0.08 * k, 0.03, 0.16 * k, 0.24 * k, 0.06, 0.15 * k);
        this.part('box', P.hull, 0, 0.5 * k, 0, 0.4 * k, 0.32 * k, 0.46 * k);
        this.part('box', body, 0.02 * k, 0.6 * k, 0, 0.3 * k, 0.08 * k, 0.48 * k);
        this.part('box', P.panel, 0.12 * k, 0.7 * k, 0, 0.16 * k, 0.14 * k, 0.22 * k);
        this.glowPart('box', P.glow, 0.205 * k, 0.72 * k, 0, 0.02, 0.05 * k, 0.16 * k);
        if (d.id === 'terraner-siege') {
          this.part('box', dark, -0.1, 0.86, 0, 0.36, 0.2, 0.3);
          this.part('cyl8', P.hull, 0.35, 0.92, 0, 0.12, 0.85, 0.12, 0, 0, -Math.PI / 2 + 0.25);
          this.part('cyl8', dark, 0.74, 1.02, 0, 0.16, 0.12, 0.16, 0, 0, -Math.PI / 2 + 0.25);
        } else {
          [-0.3, 0.3].forEach(function (o) {
            self.part('box', P.panel, 0.05 * k, 0.5 * k, o * k, 0.2 * k, 0.16 * k, 0.12 * k);
            self.part('box', dark, 0.25 * k, 0.48 * k, o * k, 0.34 * k, 0.05 * k, 0.05 * k);
          });
        }
      }
      break;
    }
    case 'Luft': {
      if (helio) {
        this.part('sphere', P.hull, 0, 0.1, 0, 0.46, 0.3, 0.46);
        this.glowPart('sphere', P.glow, 0, 0.06, 0, 0.3, 0.18, 0.3);
        for (var j = 0; j < 6; j++) {
          var ja = j / 6 * Math.PI * 2, sway = Math.sin(t * 3 + j) * 0.05;
          this.beam('fx', [1, 0.72, 0.4], 0.7, [Math.cos(ja) * 0.15, 0, Math.sin(ja) * 0.15], [Math.cos(ja) * 0.18 + sway, -0.5, Math.sin(ja) * 0.18 - sway], 0.025);
        }
      } else {
        var big = d.id === 'terraner-bomberdrohne' ? 1.35 : 1;
        this.part('cyl3', P.hull, -0.02 * big, 0, 0, 0.75 * big, 0.04, 0.6 * big, 0, Math.PI, 0);
        this.part('box', body, 0.02, 0.04, 0, 0.42 * big, 0.08, 0.12);
        this.part('box', P.panel, 0.18 * big, 0.06, 0, 0.12, 0.06, 0.09);
        [-0.22, 0.22].forEach(function (o) {
          self.part('cyl8', dark, -0.12 * big, 0.02, o * big, 0.14, 0.05, 0.14);
          self.glowPart('cyl8', P.glow, -0.12 * big, 0.0, o * big, 0.1, 0.03, 0.1);
        });
        this.glowPart('sphere', P.glow, -0.24 * big, 0.04, 0, 0.08, 0.06, 0.08);
      }
      break;
    }
    default:
      this.part('cyl8', body, 0, 0.2, 0, d.radius, 0.4, d.radius);
  }
};

// ---------- Gebäude ----------
Renderer.prototype.drawBuilding = function (b, team, t, opts) {
  opts = opts || {};
  var s = b.size, helio = b.faction === 'heliopathen', P = PAL[b.faction] || PAL.terraner, self = this;
  var ghost = !!opts.ghost;
  var gy = this.game.level[b.ty * this.W + b.tx] * HS;
  this.frame(b.tx + s / 2, b.ty + s / 2, gy, 0);
  this.ghostMode = ghost;
  var active = ghost || (b.state === 'betrieb' && !(b.block && b.block.indexOf('Energiemangel') === 0));
  var building = !ghost && b.state && b.state !== 'betrieb' && b.state !== 'anschluss';
  var flash = b.hitFlash > 0, c = flash ? [1, 1, 1] : team, hull = flash ? [1, 1, 1] : P.hull;
  var pulse = 0.5 + 0.5 * Math.sin(t * 3 + (b.id || 0));
  var glowC = mixc(P.glow, [1, 1, 1], 0.15 * pulse);
  // Fundamentplatte
  if (helio) this.part('cyl8', P.base, 0, 0.05, 0, s - 0.1, 0.1, s - 0.1, Math.PI / 8);
  else {
    this.part('box', P.base, 0, 0.05, 0, s - 0.08, 0.1, s - 0.08);
    this.part('box', P.trim, 0, 0.101, 0, s - 0.5, 0.01, 0.08);
  }
  if (building) {
    var hb = BUILD_H[b.type] || 1.5, ph = Math.max(0.05, hb * 0.8 * b.progress), m = s / 2 - 0.15;
    this.part(helio ? 'cyl8' : 'box', P.panel, 0, 0.1 + ph / 2, 0, s - 0.6, ph, s - 0.6);
    var corners = [[-m, -m], [m, -m], [m, m], [-m, m]];
    corners.forEach(function (q) { self.part('box', P.trim, q[0], 0.1 + hb / 2, q[1], 0.05, hb, 0.05); });
    for (var lv = 0.5; lv < hb; lv += 0.5) {
      this.part('box', P.trim, 0, 0.1 + lv, -m, s - 0.3, 0.03, 0.03);
      this.part('box', P.trim, 0, 0.1 + lv, m, s - 0.3, 0.03, 0.03);
      this.part('box', P.trim, -m, 0.1 + lv, 0, 0.03, 0.03, s - 0.3);
      this.part('box', P.trim, m, 0.1 + lv, 0, 0.03, 0.03, s - 0.3);
    }
    if (b.builders || (b.state !== 'bauplatz' && Math.sin(t * 17 + b.id) > 0.6)) this.glowPart('sphere', [1, 0.95, 0.7], m * 0.6, 0.1 + ph, m * 0.3, 0.12, 0.12, 0.12);
    this.ghostMode = false;
    return;
  }
  switch (b.type) {
    case 'basiskern':
      if (helio) {
        this.part('sphere', hull, 0, 0.25, 0, 2.3, 1.5, 2.3);
        this.part('sphere', c, 0, 0.55, 0, 1.6, 1.4, 1.6);
        for (var r6 = 0; r6 < 6; r6++) {
          var ra = r6 * Math.PI / 3 + 0.3;
          this.part('box', P.trim, Math.cos(ra) * 1.0, 0.55, Math.sin(ra) * 1.0, 0.16, 1.0, 0.42, -ra, 0, 0);
          this.part('cone6', P.panel, Math.cos(ra) * 1.25, 0.6, Math.sin(ra) * 1.25, 0.24, 1.2, 0.24);
        }
        this.glowPart('sphere', glowC, 0, 1.35, 0, 0.6 + 0.08 * pulse, 0.6 + 0.08 * pulse, 0.6 + 0.08 * pulse);
        this.glowPart('ring', P.glow, 0, 1.8 + 0.1 * pulse, 0, 1.3, 1, 1.3);
      } else {
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) { self.part('box', P.panel, q[0] * 1.12, 0.3, q[1] * 1.12, 0.2, 0.5, 0.2); });
        this.part('cyl8', hull, 0, 0.45, 0, 2.3, 0.7, 2.3, Math.PI / 8);
        this.part('cyl8', c, 0, 0.82, 0, 2.34, 0.1, 2.34, Math.PI / 8);
        this.part('cyl8', P.panel, 0, 1.05, 0, 1.7, 0.4, 1.7, Math.PI / 8);
        for (var w8 = 0; w8 < 8; w8++) { var wa = w8 * Math.PI / 4; this.glowPart('box', P.glow, Math.cos(wa) * 1.08, 0.55, Math.sin(wa) * 1.08, 0.04, 0.12, 0.3, -wa); }
        this.part('cyl6', hull, 0, 1.6, 0, 0.75, 0.9, 0.75);
        this.part('cyl6', c, 0, 1.95, 0, 0.78, 0.08, 0.78);
        this.glowPart('cyl6', glowC, 0, 2.1, 0, 0.55, 0.14, 0.55);
        this.part('box', P.dark, 0.25, 2.45, 0.2, 0.04, 0.7, 0.04);
        this.glowPart('sphere', [1, 0.35, 0.3], 0.25, 2.82, 0.2, 0.1 * (0.6 + pulse), 0.1 * (0.6 + pulse), 0.1 * (0.6 + pulse));
        this.part('box', hull, -0.95, 0.4, 0.95, 0.7, 0.5, 0.7);
        this.part('box', hull, 0.95, 0.4, -0.95, 0.7, 0.5, 0.7);
        this.part('cyl12', P.panel, 0.9, 0.95, 0.9, 0.5, 0.05, 0.5, 0, 0.5, 0);
      }
      break;
    case 'generator':
      if (helio) {
        this.part('cyl6', P.panel, 0, 0.6, 0, 0.28, 1.1, 0.28);
        for (var p5 = 0; p5 < 5; p5++) {
          var pa = p5 / 5 * Math.PI * 2 + t * 0.15;
          this.part('box', hull, Math.cos(pa) * 0.42, 1.15, Math.sin(pa) * 0.42, 0.7, 0.04, 0.3, -pa, 0, 0.45);
          this.glowPart('box', c, Math.cos(pa) * 0.72, 1.3, Math.sin(pa) * 0.72, 0.1, 0.05, 0.26, -pa, 0, 0.45);
        }
        if (active) this.glowPart('sphere', glowC, 0, 1.25, 0, 0.36, 0.36, 0.36);
      } else {
        this.part('cyl12', hull, 0, 0.55, 0, 1.15, 0.9, 1.15);
        this.part('cyl12', c, 0, 0.75, 0, 1.18, 0.08, 1.18);
        for (var f4 = 0; f4 < 4; f4++) { var fa = f4 * Math.PI / 2 + Math.PI / 4; this.part('box', P.panel, Math.cos(fa) * 0.62, 0.5, Math.sin(fa) * 0.62, 0.3, 0.7, 0.08, -fa); }
        this.part('cyl12', P.panel, 0, 1.05, 0, 0.85, 0.12, 0.85);
        if (active) this.glowPart('cyl12', mixc([1, 0.95, 0.6], [1, 1, 1], pulse * 0.3), 0, 1.13, 0, 0.6, 0.06, 0.6);
        this.part('cyl8', P.dark, -0.55, 0.85, 0.55, 0.2, 1.5, 0.2);
      }
      break;
    case 'aufbereitung':
      if (helio) {
        this.part('cyl12', P.panel, 0, 0.18, 0, 1.6, 0.2, 1.6);
        this.glowPart('cyl12', [0.35, 0.95, 0.8], 0, 0.27, 0, 1.3, 0.04, 1.3);
        [0, 1, 2].forEach(function (k3) { var a3 = k3 * 2.1 + 0.5; self.part('sphere', hull, Math.cos(a3) * 0.55, 0.45, Math.sin(a3) * 0.55, 0.42, 0.5, 0.42); self.glowPart('sphere', c, Math.cos(a3) * 0.55, 0.62, Math.sin(a3) * 0.55, 0.14, 0.1, 0.14); });
      } else {
        [[-0.38, -0.38], [0.38, 0.38]].forEach(function (q, i3) {
          self.part('cyl12', hull, q[0], 0.5 + i3 * 0.08, q[1], 0.75, 0.8 + i3 * 0.16, 0.75);
          self.part('sphere', P.panel, q[0], 0.9 + i3 * 0.16, q[1], 0.74, 0.4, 0.74);
          self.glowPart('cyl12', [0.6, 0.9, 1], q[0], 0.62, q[1], 0.77, 0.06, 0.77);
          self.part('cyl12', c, q[0], 0.3, q[1], 0.77, 0.06, 0.77);
        });
        this.beam('lit', P.dark, 1, [-0.38, 0.45, -0.38], [0.38, 0.45, 0.38], 0.12);
        this.part('box', P.panel, 0.4, 0.3, -0.45, 0.5, 0.4, 0.4);
      }
      break;
    case 'bergwerk': {
      var spinA = active ? t * 2.5 : 0.6;
      if (helio) {
        this.part('ico', hull, 0, 0.35, 0, 1.4, 0.6, 1.4);
        var bobA = active ? Math.sin(t * 2) * 0.25 : 0;
        this.part('cyl6', P.panel, 0, 1.0 + bobA, 0, 0.3, 1.2, 0.3);
        this.part('cone6', c, 0, 1.75 + bobA, 0, 0.5, 0.4, 0.5, 0, Math.PI, 0);
        this.glowPart('sphere', P.glow, 0, 0.75, 0, 0.3, 0.2, 0.3);
      } else {
        this.part('box', P.panel, 0, 0.3, 0, 1.5, 0.4, 1.5);
        this.part('frust4', P.dark, 0, 1.2, 0, 1.1, 1.6, 1.1, Math.PI / 4);
        this.part('box', c, 0, 2.05, 0, 0.3, 0.15, 0.3);
        this.part('box', hull, 0, 2.15, 0, 1.3, 0.08, 0.1, spinA);
        this.part('cyl8', P.trim, 0, 1.2, 0, 0.12, 1.8, 0.12);
        this.part('box', hull, 0.55, 0.55, 0.55, 0.5, 0.3, 0.5);
        this.part('cone12', [0.55, 0.3, 0.2], -0.5, 0.25, 0.55, 0.6, 0.35, 0.6);
      }
      if (active && !ghost) for (var pd = 0; pd < 3; pd++) {
        var ph2 = (t * 0.6 + pd / 3 + (b.id || 0) * 0.13) % 1;
        this.put('smoke', 'sphere', [0.55, 0.42, 0.34], (1 - ph2) * 0.5, Math.sin(pd * 2.4) * 0.7, 0.2 + ph2 * 0.9, Math.cos(pd * 1.7) * 0.7, 0.25 + ph2 * 0.4, 0.25 + ph2 * 0.4, 0.25 + ph2 * 0.4);
      }
      break;
    }
    case 'depot': {
      var crates = [[-0.45, -0.45, 0.5, P.panel], [0.45, -0.45, 0.35, P.trim], [-0.45, 0.45, 0.3, c], [0.45, 0.45, 0.6, hull]];
      crates.forEach(function (k4) {
        if (helio) self.part('sphere', k4[3], k4[0], 0.1 + k4[2] / 2, k4[1], 0.7, k4[2] * 1.3, 0.7);
        else { self.part('box', k4[3], k4[0], 0.1 + k4[2] / 2, k4[1], 0.72, k4[2], 0.72); self.part('box', P.dark, k4[0], 0.1 + k4[2] + 0.01, k4[1], 0.5, 0.02, 0.5); }
      });
      if (!helio) { this.part('box', P.dark, 0.85, 0.7, 0, 0.08, 1.2, 0.08); this.part('box', P.trim, 0.45, 1.25, 0, 0.9, 0.06, 0.06); }
      break;
    }
    case 'huette':
      if (helio) {
        this.part('frust8', hull, -0.2, 0.55, 0.1, 2.1, 0.9, 2.1);
        this.part('cone12', P.panel, 0.7, 1.2, -0.7, 0.7, 2.2, 0.7);
        if (active) this.glowPart('sphere', mixc([1, 0.45, 0.15], [1, 0.8, 0.4], pulse), -0.2, 1.0, 0.1, 0.8, 0.3, 0.8);
      } else {
        this.part('box', hull, -0.35, 0.55, 0.3, 1.9, 0.9, 2.0);
        this.part('box', c, -0.35, 0.98, 0.3, 1.92, 0.08, 2.02);
        this.part('box', P.panel, -0.35, 1.08, 0.3, 1.5, 0.15, 1.7, 0, 0, 0);
        if (active) this.glowPart('box', mixc([1, 0.45, 0.12], [1, 0.75, 0.3], pulse), 0.62, 0.45, 0.3, 0.02, 0.3, 1.2);
        this.part('cyl8', P.dark, 0.85, 1.35, -0.85, 0.5, 2.5, 0.5);
        this.part('cyl8', P.panel, 0.85, 2.5, -0.85, 0.56, 0.15, 0.56);
      }
      if (active) {
        this.glowPart('cyl8', [1, 0.5, 0.2], 0.85, 2.62, -0.85, 0.36, 0.04, 0.36);
        if (!ghost) for (var sm = 0; sm < 5; sm++) {
          var q = (t * 0.3 + sm / 5 + (b.id || 0) * 0.07) % 1;
          this.put('smoke', 'sphere', [0.7, 0.73, 0.77], (1 - q) * 0.55, 0.85 + q * 0.5, 2.7 + q * 1.8, -0.85 - q * 0.3, 0.3 + q * 0.7, 0.3 + q * 0.7, 0.3 + q * 0.7);
        }
      }
      break;
    case 'werkstatt':
      if (helio) {
        this.part('frust8', hull, 0, 0.5, 0, 2.6, 0.8, 2.6, Math.PI / 8);
        this.part('sphere', c, 0, 0.9, 0, 1.6, 0.8, 1.6);
        for (var rr = 0; rr < 4; rr++) { var ar = rr * Math.PI / 2 + Math.PI / 4; this.part('cone6', P.trim, Math.cos(ar) * 1.05, 0.9, Math.sin(ar) * 1.05, 0.2, 1.0, 0.2); }
      } else {
        this.part('box', hull, 0, 0.55, 0, 2.6, 0.9, 2.5);
        for (var sw = 0; sw < 3; sw++) {
          this.part('box', sw % 2 ? P.panel : hull, -0.85 + sw * 0.85, 1.15, 0, 0.8, 0.12, 2.5, 0, 0, 0.32);
          this.glowPart('box', [0.6, 0.88, 1], -0.85 + sw * 0.85 + 0.38, 1.13, 0, 0.02, 0.18, 2.3, 0, 0, 0);
        }
        this.part('box', c, 0, 1.0, 0, 2.62, 0.08, 2.52);
      }
      var producing = b.queue && b.queue.length && active && !ghost;
      // Tor zur Kamera hin (Süd-Ost-Seite)
      if (producing) this.glowPart('box', mixc([1, 0.8, 0.45], [1, 1, 1], pulse * 0.4), 0.6, 0.45, 1.27, 0.9, 0.7, 0.02);
      else this.part('box', P.dark, 0.6, 0.45, 1.27, 0.9, 0.7, 0.02);
      break;
    case 'labor': {
      var dishA = t * (b.research ? 1.2 : 0.2);
      if (helio) {
        this.part('cyl8', hull, 0, 0.5, 0, 1.2, 0.8, 1.2);
        this.part('cone12', P.panel, 0, 1.3, 0, 0.9, 0.9, 0.9);
        this.glowPart('ico', b.research ? [0.6, 1, 0.9] : P.glow, 0, 1.95, 0, 0.36, 0.36, 0.36, dishA);
      } else {
        this.part('box', hull, 0, 0.45, 0, 1.4, 0.7, 1.4);
        this.part('box', c, 0, 0.82, 0, 1.42, 0.06, 1.42);
        this.part('cyl8', P.panel, 0, 1.15, 0, 0.18, 0.7, 0.18);
        this.part('cyl20', hull, 0, 1.6, 0, 1.1, 0.12, 1.1, dishA, 0, 0.6);
        this.part('cyl8', P.dark, 0, 1.65, 0, 0.06, 0.4, 0.06, dishA, 0, 0.6);
      }
      this.glowPart('sphere', b.research ? [0.6, 0.95, 1] : [1, 0.35, 0.35], 0.55, 0.95, 0.55, 0.12 * (0.7 + pulse * 0.5), 0.12 * (0.7 + pulse * 0.5), 0.12 * (0.7 + pulse * 0.5));
      break;
    }
  }
  this.ghostMode = false;
};

// ---------- Markierungen am Boden ----------
Renderer.prototype.groundRing = function (x, y, r, col, a, h) {
  this.frame(x, y, (h != null ? h : this.groundY(x, y)) + 0.04, 0);
  this.put('fx', 'ring', col, a == null ? 0.9 : a, 0, 0, 0, r * 2, 1, r * 2);
};
// gestrichelter Kreis entlang des Geländes
Renderer.prototype.dashCircle = function (x, y, r, col, a, n) {
  n = n || Math.max(16, Math.round(r * 5));
  this.frame(0, 0, 0, 0);
  for (var i = 0; i < n; i++) {
    var ang = (i + 0.25) / n * Math.PI * 2, px = x + Math.cos(ang) * r, py = y + Math.sin(ang) * r;
    if (px < 0 || py < 0 || px >= this.W || py >= this.H) continue;
    var len = Math.PI * 2 * r / n * 0.55;
    this.put('fx', 'box', col, a, px, this.groundY(px, py) + 0.06, py, len, 0.03, 0.06, -(ang + Math.PI / 2), 0, 0);
  }
};
Renderer.prototype.dashLine = function (x0, y0, x1, y1, col, a) {
  var d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.floor(d / 0.45));
  this.frame(0, 0, 0, 0);
  var ang = Math.atan2(y1 - y0, x1 - x0);
  for (var i = 0; i < n; i++) {
    var k = (i + 0.5) / n, px = x0 + (x1 - x0) * k, py = y0 + (y1 - y0) * k;
    this.put('fx', 'box', col, a, px, this.groundY(px, py) + 0.06, py, 0.22, 0.03, 0.05, -ang, 0, 0);
  }
};
Renderer.prototype.groundRect = function (tx, ty, w, h, col, a) {
  var y = this.game.level[Math.max(0, ty) * this.W + Math.max(0, tx)] * HS;
  this.frame(0, 0, 0, 0);
  var e = 0.03;
  this.put('fx', 'box', col, a, tx + w / 2, y + 0.06, ty - e, w + 2 * e, 0.04, 0.06);
  this.put('fx', 'box', col, a, tx + w / 2, y + 0.06, ty + h + e, w + 2 * e, 0.04, 0.06);
  this.put('fx', 'box', col, a, tx - e, y + 0.06, ty + h / 2, 0.06, 0.04, h + 2 * e);
  this.put('fx', 'box', col, a, tx + w + e, y + 0.06, ty + h / 2, 0.06, 0.04, h + 2 * e);
};

// ---------- Hauptbild ----------
Renderer.prototype.render = function (ui) {
  var g = this.game, S = this.S, T = this.T, W = this.W, pid = ui.pid, t = performance.now() / 1000, self = this, me = g.players[pid];
  var cw = this.canvas.width, ch = this.canvas.height;
  if (this.engine.getRenderWidth() !== cw || this.engine.getRenderHeight() !== ch) this.engine.setSize(cw, ch);
  if (this.overlay.width !== cw || this.overlay.height !== ch) { this.overlay.width = cw; this.overlay.height = ch; }
  this.updateCamera();
  this.updateTerrain();
  this.batchList.forEach(function (b) { b.n = 0; });
  var vr = this.viewRange();
  function inView(x, y, pad) { pad = pad || 0; return x >= vr.x0 - pad && x <= vr.x1 + pad && y >= vr.y0 - pad && y <= vr.y1 + pad; }

  // Deko und Kristalle
  this.frame(0, 0, 0, 0);
  this.decor.forEach(function (d) {
    if (!inView(d.x, d.y)) return;
    var i = Math.floor(d.y) * W + Math.floor(d.x);
    if (!me.explored[i]) return;
    var dim = me.visible[i] ? 1 : 0.5;
    self.frame(d.x, d.y, self.groundY(d.x, d.y), d.r);
    if (d.ice) self.part('cyl6', tint([0.55, 0.68, 0.78], dim), 0, 0.02, 0, d.s * 1.8, 0.04, d.s * 1.2);
    else self.part('ico', tint([0.42, 0.43, 0.46], dim), 0, d.s * 0.3, 0, d.s * 1.6, d.s, d.s * 1.3);
  });
  for (var y = Math.max(0, Math.floor(vr.y0)); y <= Math.min(this.H - 1, vr.y1); y++)
    for (var x = Math.max(0, Math.floor(vr.x0)); x <= Math.min(W - 1, vr.x1); x++) {
      var ii = y * W + x;
      if (g.terrain[ii] !== T.CRYSTAL || !me.explored[ii]) continue;
      var k = Math.max(0.35, Math.min(1, g.amount[ii] / this.R.DEPOSIT.crystal)), vis = me.visible[ii];
      var gy = g.level[ii] * HS;
      for (var c3 = 0; c3 < 3; c3++) {
        var cx = x + 0.2 + hash(x * 7 + c3, y) * 0.6, cy = y + 0.2 + hash(y * 7 + c3, x) * 0.6, hh = (0.35 + hash(x + c3, y + c3) * 0.6) * k;
        this.frame(cx, cy, gy, hash(c3, x + y) * 6);
        var col = vis ? mixc([0.35, 0.85, 1], [0.8, 1, 1], 0.3 + 0.3 * Math.sin(t * 2 + x + y + c3)) : [0.18, 0.35, 0.42];
        this.put(vis ? 'glow' : 'lit', 'cyl6', col, 1, 0, hh / 2, 0, 0.13, hh, 0.13, 0, (hash(c3, y) - 0.5) * 0.6, (hash(x, c3) - 0.5) * 0.6);
      }
    }

  // Bezirke beim Platzieren
  if (ui.placing) {
    g.entities.forEach(function (e) {
      if (e.kind !== 'building' || e.owner !== pid) return;
      var rr = e.type === 'basiskern' ? 16 : e.type === 'depot' ? 10 : 0;
      if (rr) self.dashCircle(e.x, e.y, rr, [0.45, 0.85, 1], 0.55);
    });
  }
  // Auswahl
  var sel = new Set(ui.selection.map(function (e) { return e.id; }));
  ui.selection.forEach(function (e) {
    var col = e.owner === pid ? [0.45, 1, 0.6] : [1, 0.4, 0.4];
    if (e.kind === 'unit') self.groundRing(e.x, e.y, e.def.radius + 0.12, col, 0.95);
    else self.groundRect(e.tx, e.ty, e.size, e.size, col, 0.9);
    if (e.kind === 'building' && e.rally && e.owner === pid) {
      self.dashLine(e.x, e.y, e.rally.x, e.rally.y, [0.55, 1, 0.68], 0.8);
      var ry = self.groundY(e.rally.x, e.rally.y);
      self.frame(e.rally.x, e.rally.y, ry, 0);
      self.put('lit', 'box', [0.85, 0.9, 0.95], 1, 0, 0.4, 0, 0.03, 0.8, 0.03);
      self.put('glow', 'box', [0.55, 1, 0.68], 1, 0.12, 0.7, 0, 0.24, 0.16, 0.02);
    }
  });
  // Platzierung
  if (ui.placing && ui.hover) {
    var def = S.buildingDefs[ui.placing], ptx = Math.round(ui.hover.x - def.size / 2), pty = Math.round(ui.hover.y - def.size / 2);
    var chk = S.canPlace(g, pid, ui.placing, ptx, pty);
    ui.placeCheck = { tx: ptx, ty: pty, ok: chk.ok, reason: chk.reason };
  }

  // Objekte
  g.entities.forEach(function (e) {
    if (!inView(e.x, e.y, 3)) return;
    var team = rgb(g.players[e.owner].color);
    if (e.kind === 'building') {
      if (e.owner !== pid && !e.seenBy[pid]) return;
      e.faction = g.players[e.owner].faction;
      self.dim = e.owner !== pid && !S.visibleTo(g, pid, e) ? 0.45 : 0;
      self.drawBuilding(e, team, t);
      self.dim = 0;
    } else {
      if (e.owner !== pid && !S.visibleTo(g, pid, e)) return;
      self.drawUnit(e, team, t);
    }
  });
  if (ui.placing && ui.placeCheck) {
    var pc = ui.placeCheck, pdef = S.buildingDefs[ui.placing];
    var okc = pc.ok ? [0.4, 1, 0.55] : [1, 0.35, 0.35];
    if (pdef.needs) {
      var nr = pdef.needsRadius;
      this.groundRect(pc.tx - nr, pc.ty - nr, pdef.size + 2 * nr, pdef.size + 2 * nr, [0.5, 0.9, 1], 0.45);
    }
    this.groundRect(pc.tx, pc.ty, pdef.size, pdef.size, okc, 0.95);
    if (pc.tx >= 0 && pc.ty >= 0 && pc.tx < W && pc.ty < this.H) {
      this.frame(pc.tx + pdef.size / 2, pc.ty + pdef.size / 2, g.level[pc.ty * W + pc.tx] * HS, 0);
      this.put('fx', 'box', okc, 0.25, 0, 0.05, 0, pdef.size, 0.04, pdef.size);
      this.drawBuilding({ tx: pc.tx, ty: pc.ty, size: pdef.size, type: ui.placing, faction: me.faction, state: 'betrieb', queue: [], id: 0 }, rgb(me.color), t, { ghost: true });
    }
  }

  // Effekte
  g.fx.forEach(function (f) {
    var col = g.players[f.owner] ? tint(rgb(g.players[f.owner].color), 1.5) : [1, 1, 1], k = f.life / f.max;
    if (!inView(f.x1, f.y1, 4)) return;
    if (f.type === 'shot') {
      var ya = self.groundY(f.x1, f.y1) + 0.35, yb = self.groundY(f.x2, f.y2) + 0.3;
      self.frame(0, 0, 0, 0);
      self.beam('fx', col, k, [f.x1, ya, f.y1], [f.x2, yb, f.y2], f.heavy ? 0.07 : 0.035);
      if (k > 0.5) { self.frame(f.x1, f.y1, ya, 0); self.put('fx', 'sphere', [1, 0.92, 0.7], k, 0, 0, 0, f.heavy ? 0.35 : 0.2, f.heavy ? 0.35 : 0.2, f.heavy ? 0.35 : 0.2); }
      if (k < 0.6) { self.frame(f.x2, f.y2, yb, 0); self.put('fx', 'sphere', [1, 0.85, 0.6], k * 1.5, 0, 0, 0, 0.18, 0.18, 0.18); }
    } else if (f.type === 'shell') {
      var p = 1 - k, sx = f.x1 + (f.x2 - f.x1) * p, sy = f.y1 + (f.y2 - f.y1) * p;
      var sh = self.groundY(f.x1, f.y1) * (1 - p) + self.groundY(f.x2, f.y2) * p + 0.6 + Math.sin(p * Math.PI) * 2.2;
      self.frame(sx, sy, sh, 0);
      self.put('fx', 'sphere', [1, 0.85, 0.5], 1, 0, 0, 0, 0.22, 0.22, 0.22);
      self.put('smoke', 'sphere', [0.7, 0.7, 0.72], 0.35, -0.1, -0.05, 0, 0.18, 0.18, 0.18);
    } else if (f.type === 'boom') {
      var by = self.groundY(f.x1, f.y1);
      self.frame(f.x1, f.y1, by, 0);
      var rr2 = (1.15 - k) * f.r;
      self.put('fx', 'sphere', mixc([1, 0.55, 0.2], [1, 0.95, 0.7], k), k * 0.9, 0, 0.2, 0, rr2 * 1.4, rr2 * 1.1, rr2 * 1.4);
      self.put('fx', 'ring', [1, 0.7, 0.35], k, 0, 0.05, 0, rr2 * 2.6, 1, rr2 * 2.6);
      for (var dp = 0; dp < 5; dp++) {
        var da = dp * 1.256 + f.x1, dr = (1 - k) * f.r * 0.8;
        self.put('smoke', 'sphere', [0.3, 0.3, 0.33], k * 0.6, Math.cos(da) * dr, 0.3 + (1 - k) * 0.8, Math.sin(da) * dr, 0.4 + (1 - k) * 0.4, 0.4 + (1 - k) * 0.4, 0.4 + (1 - k) * 0.4);
      }
    }
  });
  ui.pings.forEach(function (pg) {
    var k = pg.life / pg.max;
    self.dashCircle(pg.x, pg.y, (1 - k) * 0.9 + 0.2, rgb(pg.color.length === 7 ? pg.color : '#ff6b6b'), k, 14);
  });

  this.batchList.forEach(function (b) { b.flush(); });
  this.scene.render();
  this.drawOverlay(ui, sel, t);
};

// ---------- 2D-Ebene ----------
Renderer.prototype.drawOverlay = function (ui, sel, t) {
  var ctx = this.octx, g = this.game, S = this.S, pid = ui.pid, cw = this.overlay.width, ch = this.overlay.height, self = this;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  var zm = Math.max(0.75, Math.min(1.4, this.cam.zoom));
  g.entities.forEach(function (e) {
    if (e.kind === 'unit' && e.owner !== pid && !S.visibleTo(g, pid, e)) return;
    if (e.kind === 'building' && e.owner !== pid && !e.seenBy[pid]) return;
    var isB = e.kind === 'building';
    var show = sel.has(e.id) || e.hp < e.maxHp * 0.999 || (isB && e.state !== 'betrieb') || (isB && (e.queue.length || e.research));
    var warn = isB && e.owner === pid && ((e.block && e.state !== 'betrieb') || e.state === 'anschluss' || (e.block && e.block.indexOf('Energiemangel') === 0));
    if (!show && !warn) return;
    var top = isB ? (BUILD_H[e.type] || 1.5) + 0.35 : (e.def.category === 'Mech' ? 1.1 * e.def.radius / 0.62 : e.def.air ? 0.5 : 0.62);
    var p = self.worldToScreen(e.x, e.y, self.entityY(e) + top);
    if (p.x < -50 || p.y < -50 || p.x > cw + 50 || p.y > ch + 50) return;
    var w = (isB ? e.size * 22 : Math.max(22, e.def.radius * 52)) * zm, bx = Math.round(p.x - w / 2), by = Math.round(p.y);
    if (show) {
      var fr = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(bx - 1, by - 1, w + 2, 5);
      ctx.fillStyle = fr > 0.6 ? '#62e07e' : fr > 0.3 ? '#f3d35a' : '#ff5d5d'; ctx.fillRect(bx, by, w * fr, 3);
      var sub = null;
      if (isB && e.state !== 'betrieb' && e.state !== 'anschluss') sub = ['#f3d35a', e.progress];
      else if (isB && (e.queue.length || e.research)) { var q = e.research || e.queue[0]; sub = ['#7fd8ff', Math.min(1, q.t / q.total)]; }
      if (sub) { ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(bx - 1, by + 4, w + 2, 4); ctx.fillStyle = sub[0]; ctx.fillRect(bx, by + 5, w * sub[1], 2); }
    }
    if (warn) {
      var wy = by - 14 * zm, pulse = 0.6 + 0.4 * Math.sin(t * 5);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = e.state === 'bauplatz' ? '#f3d35a' : '#ff6b6b';
      ctx.beginPath(); ctx.moveTo(p.x, wy - 9 * zm); ctx.lineTo(p.x + 8 * zm, wy + 5 * zm); ctx.lineTo(p.x - 8 * zm, wy + 5 * zm); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#10161e'; ctx.font = 'bold ' + Math.round(11 * zm) + 'px system-ui'; ctx.textAlign = 'center'; ctx.fillText('!', p.x, wy + 4 * zm);
      ctx.globalAlpha = 1;
    }
  });
  // Schneefall
  ctx.fillStyle = 'rgba(230,240,250,0.5)';
  this.flakes.forEach(function (f) {
    var fx = ((f.x * cw + t * 18 * f.v + Math.sin(t * f.v + f.s * 9) * 12) % cw + cw) % cw;
    var fy = ((f.y * ch + t * 34 * f.v) % ch + ch) % ch;
    ctx.fillRect(fx, fy, f.s, f.s);
  });
  if (ui.drag && ui.drag.active) {
    ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 1; ctx.fillStyle = 'rgba(125,255,154,0.08)';
    var d = ui.drag, rx = Math.min(d.x0, d.x1), ry = Math.min(d.y0, d.y1);
    ctx.fillRect(rx, ry, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
    ctx.strokeRect(rx + 0.5, ry + 0.5, Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
  }
  if (ui.placing && ui.placeCheck && !ui.placeCheck.ok && ui.mouse) {
    ctx.font = '13px system-ui'; ctx.textAlign = 'left';
    var txt = ui.placeCheck.reason, tw = ctx.measureText(txt).width;
    ctx.fillStyle = 'rgba(10,16,26,0.92)'; ctx.fillRect(ui.mouse.x + 16, ui.mouse.y + 14, tw + 14, 22);
    ctx.fillStyle = '#ff9b9b'; ctx.fillText(txt, ui.mouse.x + 23, ui.mouse.y + 30);
  }
  if (ui.attackArmed && ui.mouse) {
    ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ui.mouse.x, ui.mouse.y, 10, 0, Math.PI * 2); ctx.moveTo(ui.mouse.x - 14, ui.mouse.y); ctx.lineTo(ui.mouse.x + 14, ui.mouse.y); ctx.moveTo(ui.mouse.x, ui.mouse.y - 14); ctx.lineTo(ui.mouse.x, ui.mouse.y + 14); ctx.stroke();
  }
};

// Auswahl unter dem Mauszeiger (Bildschirmkoordinaten)
Renderer.prototype.pick = function (sx, sy, pid) {
  var g = this.game, S = this.S, best = null, bd = Infinity, self = this, p = this.ppu();
  g.entities.forEach(function (e) {
    if (e.kind !== 'unit') return;
    if (e.owner !== pid && !S.visibleTo(g, pid, e)) return;
    var sp = self.screenPos(e), r = (e.def.radius * 1.0 + 0.2) * p;
    var d = Math.hypot(sx - sp.x, sy - sp.y);
    if (d < r && d < bd) { bd = d; best = e; }
  });
  if (best) return best;
  var w = this.screenToWorld(sx, sy), hit = null, hk = -Infinity;
  g.entities.forEach(function (e) {
    if (e.kind !== 'building') return;
    if (e.owner !== pid && !e.seenBy[pid]) return;
    var onFoot = w.x >= e.tx && w.x <= e.tx + e.size && w.y >= e.ty && w.y <= e.ty + e.size;
    var gy = self.entityY(e), top = self.worldToScreen(e.x, e.y, gy + (BUILD_H[e.type] || 1.5)), base = self.worldToScreen(e.x, e.y, gy), half = e.size * 0.5 * p;
    var onBody = sx > base.x - half && sx < base.x + half && sy > top.y && sy < base.y;
    if ((onFoot || onBody) && e.x + e.y > hk) { hk = e.x + e.y; hit = e; }
  });
  return hit;
};

Renderer.prototype.renderMinimap = function (pid, alerts) {
  var g = this.game, S = this.S, m = this.mctx, mw = this.mini.width, mh = this.mini.height, sx = mw / this.W, sy = mh / this.H;
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.imageSmoothingEnabled = false;
  m.drawImage(this.miniTerrain, 0, 0, mw, mh);
  g.entities.forEach(function (e) {
    if (e.owner !== pid) {
      if (e.kind === 'unit' && !S.visibleTo(g, pid, e)) return;
      if (e.kind === 'building' && !e.seenBy[pid]) return;
    }
    m.fillStyle = e.owner === pid ? '#7dff9a' : g.players[e.owner].color;
    if (e.kind === 'building') m.fillRect(e.tx * sx, e.ty * sy, e.size * sx, e.size * sy);
    else m.fillRect(e.x * sx - 1.5, e.y * sy - 1.5, 3, 3);
  });
  m.imageSmoothingEnabled = true;
  m.drawImage(this.fogMini, 0, 0, mw, mh);
  var cw = this.canvas.width, ch = this.canvas.height, self = this;
  var corners = [[0, 0], [cw, 0], [cw, ch], [0, ch]].map(function (c) { return self.screenToWorld(c[0], c[1]); });
  m.strokeStyle = '#ffffff'; m.lineWidth = 1;
  m.beginPath(); corners.forEach(function (p, i) { if (i) m.lineTo(p.x * sx, p.y * sy); else m.moveTo(p.x * sx, p.y * sy); }); m.closePath(); m.stroke();
  alerts.forEach(function (p) {
    m.strokeStyle = p.color; m.globalAlpha = p.life / p.max;
    m.beginPath(); m.arc(p.x * sx, p.y * sy, (1 - p.life / p.max) * 12 + 3, 0, Math.PI * 2); m.stroke();
    m.globalAlpha = 1;
  });
};

Renderer.prototype.dispose = function () {
  this.engine.dispose();
  if (this.overlay.parentNode) this.overlay.parentNode.removeChild(this.overlay);
};

function supported() {
  try {
    var c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) { return false; }
}

PX.Render3D = { Renderer: Renderer, supported: supported, HS: HS };
