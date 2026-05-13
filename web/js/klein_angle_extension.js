import { app } from "../../../scripts/app.js";

const VIEWER_HTML = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; height: 100%; background: #1e1e1e; color: #e0e0e0;
               font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 12px; overflow: hidden; }
  #toolbar { padding: 6px 10px; background: #2a2a2a; border-bottom: 1px solid #3d3d3d;
             display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  #toolbar strong { color: #aaa; font-weight: 600; }
  #toolbar label { display: inline-flex; align-items: center; gap: 4px; cursor: pointer;
                   padding: 3px 8px; border-radius: 4px; border: 1px solid #3d3d3d; transition: background 0.15s; }
  #toolbar label:hover { background: #353535; }
  #toolbar label.dist-0.active { background: rgba(255,107,107,0.35); border-color: #ff6b6b; }
  #toolbar label.dist-1.active { background: rgba(78,205,196,0.35); border-color: #4ecdc4; }
  #toolbar label.dist-2.active { background: rgba(255,230,109,0.35); border-color: #ffe66d; }
  #toolbar input[type=radio] { margin: 0; }
  #toolbar button { background: #3a3a3a; color: #ddd; border: 1px solid #555;
                    padding: 4px 10px; border-radius: 4px; cursor: pointer; font-size: 11px; }
  #toolbar button:hover { background: #4a4a4a; }
  #count { margin-left: auto; opacity: 0.7; font-size: 11px; }
  #stage { position: relative; width: 100%; height: calc(100% - 36px); }
  #info { position: absolute; bottom: 6px; left: 8px; background: rgba(0,0,0,0.55);
          padding: 4px 8px; border-radius: 4px; pointer-events: none; font-size: 10px; opacity: 0.7; }
  #label { position: absolute; top: 8px; left: 50%; transform: translateX(-50%);
           background: rgba(0,0,0,0.7); padding: 4px 10px; border-radius: 4px;
           pointer-events: none; font-size: 11px; min-height: 18px; opacity: 0; transition: opacity 0.15s; }
  #label.show { opacity: 1; }
  #error { position: absolute; inset: 0; display: none; align-items: center; justify-content: center;
           background: rgba(40,20,20,0.9); color: #ff8888; padding: 20px; text-align: center; }
  canvas { display: block; }
</style>
</head>
<body>
<div id="toolbar">
  <strong>Distance:</strong>
  <label class="dist-0 active"><input type="radio" name="dist" value="0" checked> Close-up</label>
  <label class="dist-1"><input type="radio" name="dist" value="1"> Medium</label>
  <label class="dist-2"><input type="radio" name="dist" value="2"> Wide</label>
  <button id="clear">Clear all</button>
  <button id="reset-view">Reset view</button>
  <span id="count">0 selected</span>
</div>
<div id="stage">
  <div id="label"></div>
  <div id="info">Drag: rotate &middot; Wheel: zoom &middot; Click camera: toggle</div>
  <div id="error">Failed to load three.js from CDN. Check your network connection.</div>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js"></script>
<script>
(function () {
  if (typeof THREE === "undefined") {
    document.getElementById("error").style.display = "flex";
    parent.postMessage({ type: "kleinReady" }, "*");
    return;
  }

  var AZIMUTHS = [
    { name: "front view",               angle:   0 },
    { name: "front-right quarter view", angle:  45 },
    { name: "right side view",          angle:  90 },
    { name: "back-right quarter view",  angle: 135 },
    { name: "back view",                angle: 180 },
    { name: "back-left quarter view",   angle: 225 },
    { name: "left side view",           angle: 270 },
    { name: "front-left quarter view",  angle: 315 }
  ];
  var ELEVATIONS = [
    { name: "low-angle",  angle: -25 },
    { name: "mid-low",    angle: -12 },
    { name: "eye-level",  angle:   0 },
    { name: "mid-angle",  angle:  12 },
    { name: "high-mid",   angle:  25 },
    { name: "high-angle", angle:  40 },
    { name: "steep-mid",  angle:  60 },
    { name: "steep-angle",angle:  78 },
    { name: "overhead",   angle:  90 }
  ];
  var DISTANCES = [
    { name: "close-up",    radius: 2.4, color: 0xff6b6b },
    { name: "medium shot", radius: 3.6, color: 0x4ecdc4 },
    { name: "wide shot",   radius: 4.8, color: 0xffe66d }
  ];

  var N_AZ = AZIMUTHS.length;
  var N_EL = ELEVATIONS.length;
  var N_DIST = DISTANCES.length;
  var TOTAL = N_AZ * N_EL * N_DIST;

  function flatIndex(az, el, dist) { return az * N_EL * N_DIST + el * N_DIST + dist; }

  var currentDist = 0;
  var selectedSet = new Set();

  var stage = document.getElementById("stage");
  var labelEl = document.getElementById("label");
  var countEl = document.getElementById("count");

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1e1e1e);

  var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  var camDistance = 10;
  camera.position.set(0, 2.0, camDistance);
  camera.lookAt(0, 0.4, 0);

  var renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  stage.appendChild(renderer.domElement);

  function resize() {
    var w = stage.clientWidth;
    var h = stage.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);
  var ro = new ResizeObserver(resize);
  ro.observe(stage);

  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  var key = new THREE.DirectionalLight(0xffffff, 0.7);
  key.position.set(4, 6, 4);
  scene.add(key);
  var fill = new THREE.DirectionalLight(0xaaccff, 0.3);
  fill.position.set(-3, 2, -3);
  scene.add(fill);

  var sceneGroup = new THREE.Group();
  scene.add(sceneGroup);

  // ---- subject (stylized humanoid facing +Z) ----
  var subject = new THREE.Group();
  var skinMat = new THREE.MeshPhongMaterial({ color: 0x7090b8, shininess: 30 });
  var body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.0, 18), skinMat);
  body.position.y = 0.2;
  subject.add(body);
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), skinMat);
  head.position.y = 0.95;
  subject.add(head);
  var noseMat = new THREE.MeshPhongMaterial({ color: 0xffaaaa });
  var nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 8), noseMat);
  nose.position.set(0, 0.95, 0.24);
  nose.rotation.x = Math.PI / 2;
  subject.add(nose);
  sceneGroup.add(subject);

  // ---- ground reference (only at eye-level for clarity) ----
  for (var di = 0; di < DISTANCES.length; di++) {
    var ringGeo = new THREE.RingGeometry(DISTANCES[di].radius - 0.012, DISTANCES[di].radius + 0.012, 96);
    var ringMat = new THREE.MeshBasicMaterial({
      color: DISTANCES[di].color, side: THREE.DoubleSide, transparent: true, opacity: 0.18
    });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    sceneGroup.add(ring);
  }

  // subtle hemisphere wire reference at medium distance
  var hemi = new THREE.Mesh(
    new THREE.SphereGeometry(DISTANCES[1].radius, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x444444, wireframe: true, transparent: true, opacity: 0.15 })
  );
  sceneGroup.add(hemi);

  // ---- camera markers (72) ----
  var markerGeo = new THREE.ConeGeometry(0.11, 0.26, 14);
  var dotGeo = new THREE.SphereGeometry(0.05, 10, 8);
  var camMarkers = [];

  function positionFor(az, el, radius) {
    var azR = AZIMUTHS[az].angle * Math.PI / 180;
    var elR = ELEVATIONS[el].angle * Math.PI / 180;
    return new THREE.Vector3(
      radius * Math.cos(elR) * Math.sin(azR),
      radius * Math.sin(elR),
      radius * Math.cos(elR) * Math.cos(azR)
    );
  }

  for (var az = 0; az < N_AZ; az++) {
    for (var el = 0; el < N_EL; el++) {
      var mat = new THREE.MeshPhongMaterial({ color: 0x777777, emissive: 0x000000 });
      var marker = new THREE.Mesh(markerGeo, mat);
      marker.userData = { az: az, el: el, dots: [], baseColor: 0x777777 };
      var p = positionFor(az, el, DISTANCES[currentDist].radius);
      marker.position.copy(p);
      marker.lookAt(0, 0.4, 0);
      marker.rotateX(Math.PI / 2);
      sceneGroup.add(marker);

      var dots = [];
      for (var d = 0; d < N_DIST; d++) {
        var dotMat = new THREE.MeshBasicMaterial({ color: DISTANCES[d].color });
        var dot = new THREE.Mesh(dotGeo, dotMat);
        dot.visible = false;
        dot.position.set((d - 1) * 0.13, 0.22, 0);
        marker.add(dot);
        dots.push(dot);
      }
      marker.userData.dots = dots;
      camMarkers.push(marker);
    }
  }

  function updateMarkerPositions() {
    var radius = DISTANCES[currentDist].radius;
    for (var i = 0; i < camMarkers.length; i++) {
      var m = camMarkers[i];
      var p = positionFor(m.userData.az, m.userData.el, radius);
      m.position.copy(p);
      m.lookAt(0, 0.4, 0);
      m.rotateX(Math.PI / 2);
    }
  }

  function updateVisuals() {
    for (var i = 0; i < camMarkers.length; i++) {
      var m = camMarkers[i];
      var ud = m.userData;
      var idx = flatIndex(ud.az, ud.el, currentDist);
      var sel = selectedSet.has(idx);
      if (sel) {
        m.material.color.setHex(DISTANCES[currentDist].color);
        m.material.emissive.setHex(DISTANCES[currentDist].color);
        m.material.emissiveIntensity = 0.45;
      } else {
        m.material.color.setHex(0x777777);
        m.material.emissive.setHex(0x000000);
        m.material.emissiveIntensity = 0;
      }
      for (var d = 0; d < N_DIST; d++) {
        ud.dots[d].visible = selectedSet.has(flatIndex(ud.az, ud.el, d));
      }
    }
    countEl.textContent = selectedSet.size + " selected";
  }

  // ---- interaction ----
  var rotY = 0, rotX = 0;
  var isDragging = false;
  var lastX = 0, lastY = 0;
  var downX = 0, downY = 0, downT = 0;
  var raycaster = new THREE.Raycaster();
  var mouse = new THREE.Vector2();

  function applyRotation() {
    sceneGroup.rotation.y = rotY;
    sceneGroup.rotation.x = rotX;
  }

  renderer.domElement.addEventListener("mousedown", function (e) {
    isDragging = true;
    lastX = e.clientX; lastY = e.clientY;
    downX = e.clientX; downY = e.clientY; downT = Date.now();
  });
  window.addEventListener("mousemove", function (e) {
    if (!isDragging) {
      hoverCheck(e);
      return;
    }
    var dx = e.clientX - lastX;
    var dy = e.clientY - lastY;
    rotY += dx * 0.008;
    rotX += dy * 0.008;
    rotX = Math.max(-Math.PI / 2 + 0.15, Math.min(Math.PI / 2 - 0.15, rotX));
    applyRotation();
    lastX = e.clientX; lastY = e.clientY;
  });
  window.addEventListener("mouseup", function (e) {
    if (!isDragging) return;
    isDragging = false;
    var moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (moved < 5 && (Date.now() - downT) < 350) handleClick(e);
  });

  renderer.domElement.addEventListener("wheel", function (e) {
    e.preventDefault();
    camDistance += e.deltaY * 0.005;
    camDistance = Math.max(4, Math.min(18, camDistance));
    camera.position.z = camDistance;
  }, { passive: false });

  function pickMarker(e) {
    var rect = renderer.domElement.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return null;
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    var hits = raycaster.intersectObjects(camMarkers, false);
    return hits.length > 0 ? hits[0].object : null;
  }

  function handleClick(e) {
    var m = pickMarker(e);
    if (!m) return;
    var ud = m.userData;
    var idx = flatIndex(ud.az, ud.el, currentDist);
    if (selectedSet.has(idx)) selectedSet.delete(idx);
    else selectedSet.add(idx);
    updateVisuals();
    sendSelection();
  }

  function hoverCheck(e) {
    var m = pickMarker(e);
    if (m) {
      var ud = m.userData;
      labelEl.textContent = AZIMUTHS[ud.az].name + "  /  " + ELEVATIONS[ud.el].name + "  /  " + DISTANCES[currentDist].name;
      labelEl.classList.add("show");
      renderer.domElement.style.cursor = "pointer";
    } else {
      labelEl.classList.remove("show");
      renderer.domElement.style.cursor = isDragging ? "grabbing" : "grab";
    }
  }

  // ---- toolbar wiring ----
  var radios = document.querySelectorAll('input[name="dist"]');
  for (var r = 0; r < radios.length; r++) {
    radios[r].addEventListener("change", function (e) {
      currentDist = parseInt(e.target.value, 10);
      var labels = document.querySelectorAll("#toolbar label");
      for (var i = 0; i < labels.length; i++) labels[i].classList.toggle("active", i === currentDist);
      updateMarkerPositions();
      updateVisuals();
    });
  }
  document.getElementById("clear").addEventListener("click", function () {
    selectedSet.clear();
    updateVisuals();
    sendSelection();
  });
  document.getElementById("reset-view").addEventListener("click", function () {
    rotY = 0; rotX = 0;
    applyRotation();
    camDistance = 10;
    camera.position.z = camDistance;
  });

  // ---- parent sync ----
  var pendingSend = null;
  function sendSelection() {
    if (pendingSend) clearTimeout(pendingSend);
    pendingSend = setTimeout(function () {
      var indices = Array.from(selectedSet).sort(function (a, b) { return a - b; });
      parent.postMessage({ type: "kleinSelectionChange", indices: indices }, "*");
      pendingSend = null;
    }, 30);
  }
  window.addEventListener("message", function (e) {
    var data = e.data;
    if (!data || data.type !== "kleinInit") return;
    selectedSet.clear();
    var list = Array.isArray(data.indices) ? data.indices : [];
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (typeof v === "number" && v >= 0 && v < TOTAL && (v | 0) === v) selectedSet.add(v);
    }
    updateVisuals();
  });

  // initial render loop
  function animate() {
    requestAnimationFrame(animate);
    renderer.render(scene, camera);
  }
  animate();

  updateMarkerPositions();
  updateVisuals();

  parent.postMessage({ type: "kleinReady" }, "*");
})();
</script>
</body>
</html>`;

const NODE_WIDTH = 480;
const NODE_HEIGHT = 560;
const VIEWER_HEIGHT = 460;

app.registerExtension({
  name: "KleinAngleSelector.Visual3D",

  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== "KleinAngleSelector") return;

    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      const ret = onNodeCreated ? onNodeCreated.apply(this, arguments) : undefined;
      try {
        setupKleinViewer(this);
      } catch (err) {
        console.error("[KleinAngleSelector] setup failed:", err);
      }
      return ret;
    };
  },
});

function setupKleinViewer(node) {
  if (node._kleinViewerInited) return;
  node._kleinViewerInited = true;

  if (typeof node.addDOMWidget !== "function") {
    console.error("[KleinAngleSelector] node.addDOMWidget unavailable; ComfyUI frontend is too old.");
    return;
  }

  const container = document.createElement("div");
  Object.assign(container.style, {
    width: "100%",
    height: "100%",
    minHeight: VIEWER_HEIGHT + "px",
    display: "flex",
    flexDirection: "column",
    border: "1px solid #333",
    borderRadius: "4px",
    overflow: "hidden",
    background: "#1e1e1e",
  });

  const iframe = document.createElement("iframe");
  Object.assign(iframe.style, {
    flex: "1 1 auto",
    width: "100%",
    height: "100%",
    minHeight: (VIEWER_HEIGHT - 20) + "px",
    border: "none",
    background: "#1e1e1e",
    display: "block",
  });
  iframe.setAttribute("frameborder", "0");
  container.appendChild(iframe);

  const widget = node.addDOMWidget("klein_viewer", "klein_viewer", container, {
    serialize: false,
    hideOnZoom: false,
    getValue() { return ""; },
    setValue() {},
  });
  widget.computeSize = () => [NODE_WIDTH, VIEWER_HEIGHT];

  iframe.srcdoc = VIEWER_HTML;

  if (typeof node.setSize === "function") {
    const w = Math.max(NODE_WIDTH, (node.size && node.size[0]) || 0);
    const h = Math.max(NODE_HEIGHT, (node.size && node.size[1]) || 0);
    node.setSize([w, h]);
  } else if (Array.isArray(node.size)) {
    if (node.size[0] < NODE_WIDTH) node.size[0] = NODE_WIDTH;
    if (node.size[1] < NODE_HEIGHT) node.size[1] = NODE_HEIGHT;
  }

  bindIndexWidget(node, iframe);
}

function bindIndexWidget(node, iframe) {
  const findIndexWidget = () =>
    node.widgets && node.widgets.find((w) => w.name === "selected_indices");

  let attempts = 0;
  function tryBind() {
    const indexWidget = findIndexWidget();
    if (indexWidget) {
      wireMessaging(node, iframe, indexWidget);
      return;
    }
    if (++attempts > 100) {
      console.warn("[KleinAngleSelector] selected_indices widget never appeared.");
      return;
    }
    setTimeout(tryBind, 30);
  }
  tryBind();
}

function wireMessaging(node, iframe, indexWidget) {
  if (indexWidget.inputEl) {
    indexWidget.inputEl.style.opacity = "0.5";
    indexWidget.inputEl.style.fontSize = "10px";
  }

  function sendInit() {
    if (!iframe.contentWindow) return;
    let parsed = [];
    try {
      parsed = JSON.parse(indexWidget.value || "[]");
      if (!Array.isArray(parsed)) parsed = [];
    } catch (e) {
      parsed = [];
    }
    iframe.contentWindow.postMessage({ type: "kleinInit", indices: parsed }, "*");
  }

  function onMessage(e) {
    if (!iframe.contentWindow || e.source !== iframe.contentWindow) return;
    const data = e.data;
    if (!data) return;
    if (data.type === "kleinReady") {
      sendInit();
    } else if (data.type === "kleinSelectionChange") {
      const next = JSON.stringify(Array.isArray(data.indices) ? data.indices : []);
      if (indexWidget.value !== next) {
        indexWidget.value = next;
        if (indexWidget.inputEl) indexWidget.inputEl.value = next;
        if (indexWidget.callback) {
          try { indexWidget.callback(next); } catch (err) { /* noop */ }
        }
        if (node.graph && node.graph.setDirtyCanvas) {
          node.graph.setDirtyCanvas(true, true);
        }
      }
    }
  }
  window.addEventListener("message", onMessage);

  // The iframe may have posted kleinReady before binding completed; trigger init now.
  sendInit();

  const origCallback = indexWidget.callback;
  indexWidget.callback = function () {
    if (origCallback) origCallback.apply(this, arguments);
    sendInit();
  };

  const onRemoved = node.onRemoved;
  node.onRemoved = function () {
    window.removeEventListener("message", onMessage);
    if (onRemoved) onRemoved.apply(this, arguments);
  };
}
