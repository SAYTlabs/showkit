/**
 * @file editor-wysiwyg.js: Canvas-basierter WYSIWYG-Editor mit Fabric.js.
 *
 * Aktivierung: Dev-Server mit ?edit=2.
 * Basierend auf Fabric.js für echte Drag & Drop, Resizing und Layer-Management.
 * Die SPEC liegt als window.SHOWKIT_SPEC vor (vom Dev-Server injiziert).
 *
 * Fabric.js wird dynamisch über CDN geladen, falls nicht bereits vorhanden.
 */

import { renderSpec } from './spec.js';
import { renderModule, moduleKinds } from './modules.js';
import { el } from './dom.js';

window.__SHOWKIT_EDIT = true;

// ============================================================================
// Fabric.js Lader
// ============================================================================

let fabric = null;
const fabricReady = new Promise((resolve, reject) => {
  const checkFabric = () => {
    if (typeof window.fabric !== 'undefined') {
      fabric = window.fabric;
      resolve(fabric);
      return true;
    }
    return false;
  };
  
  if (checkFabric()) return;
  
  // Fabric.js über CDN laden
  const script = document.createElement('script');
  script.src = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js';
  script.crossOrigin = 'anonymous';
  script.onload = () => {
    if (checkFabric()) return;
    reject(new Error('Fabric.js geladen, aber window.fabric nicht verfügbar'));
  };
  script.onerror = () => {
    reject(new Error('Fehler beim Laden von Fabric.js von CDN'));
  };
  document.head.appendChild(script);
});

// ============================================================================
// Zustand
// ============================================================================

const rootEl = document.getElementById('show');
let SPEC = (typeof SHOWKIT_SPEC !== 'undefined' && SHOWKIT_SPEC) || {
  brand: '',
  menuTitle: 'Inhalt',
  topics: [{ name: 'Thema 1', slides: [{ title: 'Neue Folie', modules: [] }] }]
};

let show = null;
let TI = 0;
let RI = 0;
let SEL = null;
let dirty = false;

/** @type {fabric.Canvas} */
let canvas = null;

/** @type {Map<fabric.Object, {spec: Object, index: number, parentSpec: Object|null}>} */
const fabricMap = new Map();

// ============================================================================
// History (Undo/Redo)
// ============================================================================

const historyStack = [];
const redoStack = [];
let currentHistoryIndex = -1;

function saveToHistory() {
  const snapshot = JSON.stringify(SPEC);
  historyStack.push(snapshot);
  currentHistoryIndex = historyStack.length - 1;
  if (redoStack.length > 0) redoStack.length = 0;
}

function undo() {
  if (currentHistoryIndex <= 0) return;
  redoStack.push(JSON.stringify(SPEC));
  currentHistoryIndex--;
  SPEC = JSON.parse(historyStack[currentHistoryIndex]);
  fullRebuild();
  markDirty();
}

function redo() {
  if (currentHistoryIndex >= historyStack.length - 1) return;
  if (redoStack.length === 0) return;
  const snapshot = redoStack.pop();
  SPEC = JSON.parse(snapshot);
  currentHistoryIndex++;
  historyStack.push(snapshot);
  fullRebuild();
  markDirty();
}

// ============================================================================
// Helfer
// ============================================================================

function slideSpec() {
  return SPEC.topics[TI].slides[RI];
}

function locateModule(target) {
  const visit = (list, parent = null) => {
    if (!Array.isArray(list)) return null;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m === target) return { list, idx: i, parentSpec: parent };
      if (m && (m.type === 'panel' || m.type === 'grid2')) {
        let childList = m.modules || [];
        if (m.type === 'grid2' && m.columns) {
          for (let c = 0; c < m.columns.length; c++) {
            const result = visit(m.columns[c].modules, m);
            if (result) return result;
          }
        } else {
          const result = visit(childList, m);
          if (result) return result;
        }
      }
    }
    return null;
  };
  return visit(slideSpec().modules);
}

function isContainer(m) {
  return !!m && (m.type === 'panel' || m.type === 'grid2');
}

function defaultSpec(kind) {
  switch (kind) {
    case 'heading': return { type: 'heading', text: 'Überschrift', level: 3 };
    case 'paragraph': return { type: 'paragraph', html: 'Text ...' };
    case 'list': return { type: 'list', items: ['Punkt 1', 'Punkt 2'], ordered: false };
    case 'kpiCards': return {
      type: 'kpiCards',
      items: [{ label: 'KPI', value: 100, dec: 0, unit: '' }]
    };
    case 'chart': return {
      type: 'chart',
      kind: 'lineMulti',
      cfg: {
        labels: ['Jan', 'Feb', 'Mär'],
        series: [{ name: 'Serie 1', values: [10, 20, 30], color: '#38bdf8' }],
        min: 0,
        max: 100
      }
    };
    case 'table': return {
      type: 'table',
      headers: ['Spalte A', 'Spalte B'],
      rows: [['1', '2']]
    };
    case 'panel': return { type: 'panel', title: 'Panel-Titel', modules: [] };
    case 'grid2': return {
      type: 'grid2',
      columns: [{ title: 'Links', modules: [] }, { title: 'Rechts', modules: [] }]
    };
    case 'foot': return { type: 'foot', html: 'Fußzeile' };
    case 'stackRow': return {
      type: 'stackRow',
      name: 'Verteilung',
      parts: [{ v: 30, color: '#38bdf8' }, { v: 70, color: '#818cf8' }],
      total: 100
    };
    case 'gauge': return {
      type: 'chart',
      kind: 'gauge',
      cfg: { label: 'Auslastung', value: 75, max: 100, color: '#38bdf8', dec: 0, unit: '%' }
    };
    case 'waterfall': return {
      type: 'chart',
      kind: 'waterfall',
      cfg: {
        steps: [
          { label: 'Basis', v: 100, type: 'base' },
          { label: 'Kosten', v: -30, type: 'down' },
          { label: 'Erlös', v: 50, type: 'up' },
          { label: 'Ergebnis', v: 120, type: 'total' }
        ]
      }
    };
    default: return { type: kind };
  }
}

function formatNumber(value, decimals = 0) {
  if (value === null || value === undefined) return '0';
  const num = Number(value);
  if (isNaN(num)) return '0';
  const factor = Math.pow(10, decimals);
  return Math.round(num * factor) / factor;
}

// ============================================================================
// Show & SPEC Management
// ============================================================================

function fullRebuild() {
  const oldCanvas = document.getElementById('wysiwyg-canvas');
  if (oldCanvas) oldCanvas.remove();
  
  if (show) {
    rootEl.innerHTML = '';
  }
  
  show = renderSpec(SPEC);
  show.mount(rootEl);
  TI = Math.min(TI, SPEC.topics.length - 1);
  RI = Math.min(RI, SPEC.topics[TI].slides.length - 1);
  show.go(TI, RI, 'R');
  
  setTimeout(() => {
    initCanvasForSlide();
  }, 100);
}

function rerenderSlide() {
  const sl = show.topics[TI].slides[RI];
  const s = slideSpec();
  sl.body.innerHTML = '';
  (s.modules || []).forEach((m) => sl.body.appendChild(renderModule(m)));
  show.refitAll();
  loadSpecToCanvas();
}

function goToSlide(ti, ri) {
  TI = ti;
  RI = ri;
  SEL = null;
  show.go(ti, ri, 'R');
  loadSpecToCanvas();
}

// ============================================================================
// Snapping-Konfiguration
// ============================================================================

const SNAP_GRID = 20; // Rastergröße in Pixeln
const SNAP_DISTANCE = 10; // Maximale Distanz für Snapping in Pixeln

// ============================================================================
// Zoom/Pan-Konfiguration
// ============================================================================

let zoomLevel = 1;
let panOffset = { x: 0, y: 0 };
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.1;

// ============================================================================
// Canvas & Fabric Integration
// ============================================================================

async function initCanvasForSlide() {
  try {
    fabric = await fabricReady;
  } catch (error) {
    console.error('Fabric.js nicht verfügbar:', error);
    // Zeige Hinweis im Inspector
    const box = document.getElementById('ed-inspector');
    if (box) {
      box.innerHTML = '<div style="color:#f87171">Fabric.js konnte nicht geladen werden. Der WYSIWYG-Editor ist deaktiviert. Verwenden Sie stattdessen ?edit=1 für den DOM-Editor.</div>';
    }
    return;
  }
  
  if (canvas) {
    canvas.dispose();
    canvas = null;
  }
  
  const slideEl = show.topics[TI].slides[RI].sec;
  if (!slideEl) {
    setTimeout(initCanvasForSlide, 100);
    return;
  }
  
  const slideFit = slideEl.querySelector('.slide-fit');
  if (!slideFit) {
    setTimeout(initCanvasForSlide, 100);
    return;
  }
  
  // Canvas-Element erstellen
  const canvasEl = document.createElement('canvas');
  canvasEl.id = 'wysiwyg-canvas';
  canvasEl.style.cssText = `
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: auto;
    z-index: 1000;
  `;
  
  slideFit.appendChild(canvasEl);
  
  // Fabric Canvas initialisieren
  canvas = new fabric.Canvas(canvasEl, {
    selection: true,
    preserveObjectStacking: true,
    backgroundColor: 'rgba(0,0,0,0)',
    selectionColor: 'rgba(56, 189, 248, 0.2)',
    selectionBorderColor: '#38bdf8',
    selectionLineWidth: 2,
    defaultCursor: 'default'
  });
  
  // Event-Handler registrieren
  setupCanvasHandlers();
  
  // Snapping aktivieren
  enableSnapping();
  
  // Zoom/Pan aktivieren
  enableZoomPan();
  
  // SPEC in Canvas laden
  loadSpecToCanvas();
  
  // Canvas-Größe anpassen
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
}

function resizeCanvas() {
  if (!canvas) return;
  const slideFit = canvas.getElement().parentElement;
  if (slideFit) {
    const rect = slideFit.getBoundingClientRect();
    canvas.setWidth(rect.width);
    canvas.setHeight(rect.height);
    applyZoomPan();
  }
}

function applyZoomPan() {
  if (!canvas) return;
  canvas.setZoom(zoomLevel);
  canvas.setViewportTransform([zoomLevel, 0, 0, zoomLevel, panOffset.x, panOffset.y]);
  canvas.renderAll();
}

// ============================================================================
// Snapping-Funktionen
// ============================================================================

function enableZoomPan() {
  if (!canvas) return;
  
  const canvasEl = canvas.getElement();
  if (!canvasEl) return;
  
  // Mouse Wheel für Zoom
  canvasEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    e.stopPropagation();
    
    const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomLevel + delta));
    
    if (newZoom !== zoomLevel) {
      // Zoom um Mausposition zentrieren
      const pointer = canvas.getPointer(e);
      const beforePoint = new fabric.Point(pointer.x, pointer.y);
      
      zoomLevel = newZoom;
      
      const afterPoint = new fabric.Point(
        (beforePoint.x - panOffset.x) / (newZoom / zoomLevel) + panOffset.x,
        (beforePoint.y - panOffset.y) / (newZoom / zoomLevel) + panOffset.y
      );
      
      panOffset.x += beforePoint.x - afterPoint.x;
      panOffset.y += beforePoint.y - afterPoint.y;
      
      applyZoomPan();
    }
  }, { passive: false });
  
  // Panning mit gedrückter Leertaste oder mittlerer Maustaste
  let isPanning = false;
  let lastX, lastY;
  
  canvasEl.addEventListener('mousedown', (e) => {
    if (e.button === 1 || e.key === ' ') { // Mittlere Maustaste oder Leertaste
      isPanning = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvasEl.style.cursor = 'grab';
      e.preventDefault();
    }
  });
  
  document.addEventListener('mousemove', (e) => {
    if (!isPanning) return;
    
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    
    panOffset.x += dx;
    panOffset.y += dy;
    
    lastX = e.clientX;
    lastY = e.clientY;
    
    applyZoomPan();
  });
  
  document.addEventListener('mouseup', () => {
    isPanning = false;
    canvasEl.style.cursor = '';
  });
  
  // ============================================================================
  // Mobile/Touch-Unterstützung (Aufgabe 24)
  // ============================================================================
  
  // Touch-State
  let touchStartTime = 0;
  let touchStartX = 0;
  let touchStartY = 0;
  let isTouchDragging = false;
  let touchDraggedObject = null;
  let touchStartDistance = 0;
  let touchStartZoom = 1;
  let touchStartPan = { x: 0, y: 0 };
  
  // Long-Press-Dauer (ms) für Drag-Start
  const LONG_PRESS_DURATION = 300;
  
  canvasEl.addEventListener('touchstart', (e) => {
    const touch = e.touches[0];
    touchStartTime = Date.now();
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    isTouchDragging = false;
    touchDraggedObject = null;
    
    // Zwei-Finger: Zoom starten
    if (e.touches.length === 2) {
      e.preventDefault();
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      touchStartDistance = Math.hypot(
        touch1.clientX - touch2.clientX,
        touch1.clientY - touch2.clientY
      );
      touchStartZoom = zoomLevel;
      touchStartPan = { x: panOffset.x, y: panOffset.y };
    }
  }, { passive: false });
  
  canvasEl.addEventListener('touchmove', (e) => {
    // Zwei-Finger: Zoomen
    if (e.touches.length === 2) {
      e.preventDefault();
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const currentDistance = Math.hypot(
        touch1.clientX - touch2.clientX,
        touch1.clientY - touch2.clientY
      );
      
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, 
        touchStartZoom * (currentDistance / touchStartDistance)
      ));
      
      if (newZoom !== zoomLevel) {
        const centerX = (touch1.clientX + touch2.clientX) / 2;
        const centerY = (touch1.clientY + touch2.clientY) / 2;
        const rect = canvasEl.getBoundingClientRect();
        const center = new fabric.Point(centerX - rect.left, centerY - rect.top);
        
        const beforePoint = new fabric.Point(center.x, center.y);
        zoomLevel = newZoom;
        const afterPoint = new fabric.Point(
          (beforePoint.x - touchStartPan.x) / (newZoom / touchStartZoom) + touchStartPan.x,
          (beforePoint.y - touchStartPan.y) / (newZoom / touchStartZoom) + touchStartPan.y
        );
        
        panOffset.x = touchStartPan.x + beforePoint.x - afterPoint.x;
        panOffset.y = touchStartPan.y + beforePoint.y - afterPoint.y;
        
        applyZoomPan();
      }
      return;
    }
    
    // Ein-Finger: Bewegung
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const dx = touch.clientX - touchStartX;
      const dy = touch.clientY - touchStartY;
      const distance = Math.hypot(dx, dy);
      
      // Wenn Bewegung groß genug ist, als Drag betrachten
      if (distance > 5) {
        // Long-Press: Modul verschieben
        if (touchDraggedObject) {
          e.preventDefault();
          const pointer = canvas.getPointer(e);
          touchDraggedObject.set({ left: pointer.x, top: pointer.y });
          
          const data = fabricMap.get(touchDraggedObject);
          if (data) {
            data.spec.x = pointer.x;
            data.spec.y = pointer.y;
            markDirty();
          }
          canvas.renderAll();
        } 
        // Kurze Bewegung: Pan
        else if (Date.now() - touchStartTime > LONG_PRESS_DURATION || distance > 10) {
          e.preventDefault();
          isPanning = true;
          isTouchDragging = true;
          lastX = touch.clientX;
          lastY = touch.clientY;
          
          const dx = touch.clientX - lastX;
          const dy = touch.clientY - lastY;
          panOffset.x += dx;
          panOffset.y += dy;
          lastX = touch.clientX;
          lastY = touch.clientY;
          applyZoomPan();
        }
      }
    }
  }, { passive: false });
  
  canvasEl.addEventListener('touchend', (e) => {
    // Ein-Finger-Tap: Modul auswählen oder Pan beenden
    if (e.touches.length === 0) {
      const touch = e.changedTouches[0];
      const duration = Date.now() - touchStartTime;
      const distance = Math.hypot(touch.clientX - touchStartX, touch.clientY - touchStartY);
      
      // Kurzer Tap: Modul auswählen
      if (duration < 300 && distance < 5) {
        const pointer = new fabric.Point(touch.clientX, touch.clientY);
        const obj = canvas.findTarget(pointer);
        
        if (obj) {
          const data = fabricMap.get(obj);
          if (data) {
            SEL = data.spec;
            canvas.setActiveObject(obj);
            renderInspector();
          }
        } else {
          SEL = null;
          canvas.discardActiveObject();
          renderInspector();
        }
      }
      
      // Drag beenden
      if (touchDraggedObject) {
        touchDraggedObject = null;
        canvas.renderAll();
      }
      
      isPanning = false;
      isTouchDragging = false;
      canvasEl.style.cursor = '';
    }
  });
  
  // Long-Press-Erkennung für Modul-Drag
  canvasEl.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const pointer = new fabric.Point(touch.clientX, touch.clientY);
      const obj = canvas.findTarget(pointer);
      
      if (obj) {
        const data = fabricMap.get(obj);
        if (data) {
          // Long-Press-Timer starten
          const longPressTimer = setTimeout(() => {
            touchDraggedObject = obj;
            isTouchDragging = true;
            canvas.setActiveObject(obj);
            SEL = data.spec;
            renderInspector();
          }, LONG_PRESS_DURATION);
          
          // Timer beim touchend oder touchmove (wenn Bewegung) abbrechen
          const clearTimer = () => clearTimeout(longPressTimer);
          
          const moveHandler = () => {
            if (Math.hypot(e.touches[0].clientX - touchStartX, e.touches[0].clientY - touchStartY) > 5) {
              clearTimer();
              canvasEl.removeEventListener('touchmove', moveHandler);
            }
          };
          
          const endHandler = () => {
            clearTimer();
            canvasEl.removeEventListener('touchmove', moveHandler);
            canvasEl.removeEventListener('touchend', endHandler);
          };
          
          canvasEl.addEventListener('touchmove', moveHandler, { once: true });
          canvasEl.addEventListener('touchend', endHandler, { once: true });
        }
      }
    }
  }, { passive: true });
}

function enableSnapping() {
  if (!canvas) return;
  
  canvas.on('object:moving', (e) => {
    const obj = e.target;
    if (!obj || !obj.data) return;
    
    const data = fabricMap.get(obj);
    if (!data) return;
    
    // Raster-Snapping
    const gridX = Math.round(obj.left / SNAP_GRID) * SNAP_GRID;
    const gridY = Math.round(obj.top / SNAP_GRID) * SNAP_GRID;
    
    // Snapping an andere Objekte - alle Kandidaten sammeln und beste auswählen
    let bestSnapX = null;
    let bestSnapY = null;
    let minDistX = SNAP_DISTANCE;
    let minDistY = SNAP_DISTANCE;
    
    canvas.getObjects().forEach((other) => {
      if (other === obj || !other.data) return;
      
      const otherData = fabricMap.get(other);
      if (!otherData) return;
      
      // Horizontales Snapping (linke/rechte Kante)
      const distLeft = Math.abs(obj.left - other.left);
      const distRight = Math.abs(obj.left + obj.width - (other.left + other.width));
      const distLeftOther = Math.abs(obj.left + obj.width - other.left);
      const distRightOther = Math.abs(obj.left - (other.left + other.width));
      
      if (distLeft < minDistX) {
        minDistX = distLeft;
        bestSnapX = other.left;
      }
      if (distRight < minDistX) {
        minDistX = distRight;
        bestSnapX = other.left + other.width - obj.width;
      }
      if (distLeftOther < minDistX) {
        minDistX = distLeftOther;
        bestSnapX = other.left - obj.width;
      }
      if (distRightOther < minDistX) {
        minDistX = distRightOther;
        bestSnapX = other.left + other.width;
      }
      
      // Vertikales Snapping (obere/untere Kante)
      const distTop = Math.abs(obj.top - other.top);
      const distBottom = Math.abs(obj.top + obj.height - (other.top + other.height));
      const distTopOther = Math.abs(obj.top + obj.height - other.top);
      const distBottomOther = Math.abs(obj.top - (other.top + other.height));
      
      if (distTop < minDistY) {
        minDistY = distTop;
        bestSnapY = other.top;
      }
      if (distBottom < minDistY) {
        minDistY = distBottom;
        bestSnapY = other.top + other.height - obj.height;
      }
      if (distTopOther < minDistY) {
        minDistY = distTopOther;
        bestSnapY = other.top - obj.height;
      }
      if (distBottomOther < minDistY) {
        minDistY = distBottomOther;
        bestSnapY = other.top + other.height;
      }
    });
    
    // Snapping anwenden (Objekt-Snapping hat Priorität über Raster)
    if (bestSnapX !== null && minDistX < SNAP_DISTANCE) {
      obj.set({ left: bestSnapX });
    } else if (Math.abs(obj.left - gridX) < SNAP_DISTANCE) {
      obj.set({ left: gridX });
    }
    
    if (bestSnapY !== null && minDistY < SNAP_DISTANCE) {
      obj.set({ top: bestSnapY });
    } else if (Math.abs(obj.top - gridY) < SNAP_DISTANCE) {
      obj.set({ top: gridY });
    }
    
    // SPEC aktualisieren
    data.spec.x = obj.left;
    data.spec.y = obj.top;
    markDirty();
  });
}

function loadSpecToCanvas() {
  if (!canvas || !fabric) return;
  
  canvas.clear();
  fabricMap.clear();
  
  const slide = slideSpec();
  const modules = slide.modules || [];
  
  modules.forEach((module, index) => {
    const fabricObj = createFabricObject(module, index, null);
    if (fabricObj) {
      canvas.add(fabricObj);
      fabricMap.set(fabricObj, { spec: module, index: index, parentSpec: null });
    }
  });
  
  canvas.renderAll();
}

/**
 * Erstellt ein Fabric-Objekt aus einem SPEC-Modul
 */
function createFabricObject(module, index, parentSpec) {
  if (!module || !module.type) return null;
  
  let obj = null;
  const baseConfig = {
    left: module.x || 50,
    top: module.y || 50,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    lockRotation: true,
    borderColor: '#38bdf8',
    cornerColor: '#38bdf8',
    cornerSize: 12,
    transparentCorners: false,
    padding: 10,
    data: { index, parentSpec, type: module.type }
  };
  
  switch (module.type) {
    case 'heading':
      obj = new fabric.Text(module.text || 'Überschrift', {
        ...baseConfig,
        fontSize: module.level ? (40 - (module.level * 6)) : 28,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fill: module.color || '#e6edf7',
        fontWeight: module.level <= 2 ? 'bold' : 'normal'
      });
      break;
    
    case 'paragraph':
      obj = new fabric.Text(module.html || 'Text ...', {
        ...baseConfig,
        fontSize: module.fontSize || 16,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fill: module.color || '#e6edf7'
      });
      break;
    
    case 'panel':
      obj = new fabric.Rect({
        ...baseConfig,
        width: module.width || 300,
        height: module.height || 200,
        fill: module.color || '#141f36',
        stroke: module.borderColor || '#22304d',
        rx: 8,
        ry: 8
      });
      
      // Titel als Text-Element hinzufügen
      if (module.title) {
        const title = new fabric.Text(module.title, {
          left: 10,
          top: 10,
          fontSize: 18,
          fill: '#e6edf7',
          fontWeight: 'bold',
          originX: 'left',
          originY: 'top',
          selectable: false,
          hasControls: false,
          hasBorders: false
        });
        obj.add(title);
      }
      break;
    
    case 'foot':
      obj = new fabric.Group([], {
        ...baseConfig,
        width: module.width || 400,
        height: module.height || 40
      });
      
      const text = new fabric.Text(module.html || 'Fußzeile', {
        left: 0,
        top: 0,
        fontSize: 14,
        fill: module.color || '#93a4bf',
        originX: 'left',
        originY: 'top',
        selectable: false,
        hasControls: false,
        hasBorders: false
      });
      obj.add(text);
      obj.set({ width: Math.max(obj.width || 0, text.width + 20), height: text.height + 20 });
      break;
    
    case 'list':
      obj = new fabric.Group([], {
        ...baseConfig,
        width: module.width || 300,
        height: module.height || (100 + (module.items ? module.items.length * 25 : 0))
      });
      
      (module.items || []).forEach((item, i) => {
        const marker = new fabric.Text(module.ordered ? (i + 1) + '.' : '•', {
          left: 10,
          top: 15 + (i * 25),
          fontSize: 14,
          fill: '#38bdf8',
          originX: 'left',
          originY: 'top',
          selectable: false
        });
        obj.add(marker);
        
        const text = new fabric.Text(item, {
          left: 30,
          top: 15 + (i * 25),
          fontSize: 14,
          fill: '#e6edf7',
          originX: 'left',
          originY: 'top',
          selectable: false
        });
        obj.add(text);
      });
      break;
    
    case 'kpiCards':
      obj = createKpiCardsObject(module, index, parentSpec);
      break;
    
    case 'chart':
      obj = createChartObject(module, index, parentSpec);
      break;
    
    case 'table':
      obj = createTableObject(module, index, parentSpec);
      break;
    
    case 'grid2':
      obj = createGrid2Object(module, index, parentSpec);
      break;
    
    case 'stackRow':
      obj = createStackRowObject(module, index, parentSpec);
      break;
    
    default:
      obj = new fabric.Rect({
        ...baseConfig,
        width: 100,
        height: 60,
        fill: '#38bdf8'
      });
      obj.add(new fabric.Text(module.type, {
        originX: 'center',
        originY: 'center',
        fill: '#04121f'
      }));
  }
  
  if (obj) {
    obj.on('selected', () => {
      const data = obj.get('data');
      if (data) {
        SEL = fabricMap.get(obj)?.spec || null;
        renderInspector();
      }
    });
    
    obj.on('deselected', () => {
      if (SEL === fabricMap.get(obj)?.spec) {
        SEL = null;
        renderInspector();
      }
    });
  }
  
  return obj;
}

function createKpiCardsObject(module, index, parentSpec) {
  const items = module.items || [];
  const cardWidth = 120;
  const cardHeight = 80;
  const gap = 10;
  
  const group = new fabric.Group([], {
    left: module.x || 50,
    top: module.y || 50,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    data: { index, parentSpec, type: 'kpiCards' }
  });
  
  items.forEach((item, i) => {
    const card = new fabric.Rect({
      left: i * (cardWidth + gap),
      top: 0,
      width: cardWidth,
      height: cardHeight,
      fill: '#141f36',
      stroke: '#22304d',
      rx: 6,
      ry: 6,
      originX: 'left',
      originY: 'top',
      selectable: false
    });
    
    const label = new fabric.Text(item.label || 'KPI', {
      left: i * (cardWidth + gap) + 6,
      top: 8,
      fontSize: 11,
      fill: '#93a4bf',
      originX: 'left',
      originY: 'top',
      selectable: false
    });
    
    const value = new fabric.Text(formatNumber(item.value, item.dec), {
      left: i * (cardWidth + gap) + 6,
      top: 25,
      fontSize: 18,
      fill: '#e6edf7',
      fontWeight: 'bold',
      originX: 'left',
      originY: 'top',
      selectable: false
    });
    
    const unit = new fabric.Text(item.unit || '', {
      left: i * (cardWidth + gap) + 6,
      top: 50,
      fontSize: 11,
      fill: '#93a4bf',
      originX: 'left',
      originY: 'top',
      selectable: false
    });
    
    group.add(card);
    group.add(label);
    group.add(value);
    group.add(unit);
  });
  
  return group;
}

function createChartObject(module, index, parentSpec) {
  const kind = module.kind || 'lineMulti';
  const cfg = module.cfg || {};
  const width = module.width || 500;
  const height = module.height || 300;
  
  const group = new fabric.Group([], {
    left: module.x || 50,
    top: module.y || 50,
    width: width,
    height: height,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    data: { index, parentSpec, type: 'chart', kind: kind }
  });
  
  // Hintergrund
  const bg = new fabric.Rect({
    width: width,
    height: height,
    fill: '#141f36',
    stroke: '#22304d',
    rx: 8,
    ry: 8,
    originX: 'left',
    originY: 'top',
    selectable: false
  });
  group.add(bg);
  
  // Titel
  if (cfg.title) {
    const title = new fabric.Text(cfg.title, {
      left: 10,
      top: 10,
      fontSize: 14,
      fill: '#e6edf7',
      originX: 'left',
      originY: 'top',
      selectable: false
    });
    group.add(title);
  }
  
  // Chart-Typ anzeigen
  const typeLabel = new fabric.Text(kind, {
    left: 10,
    top: height - 25,
    fontSize: 12,
    fill: '#93a4bf',
    originX: 'left',
    originY: 'top',
    selectable: false
  });
  group.add(typeLabel);
  
  return group;
}

function createTableObject(module, index, parentSpec) {
  const headers = module.headers || [];
  const rows = module.rows || [];
  
  const colWidth = 120;
  const rowHeight = 30;
  const headerHeight = 35;
  const width = Math.max(200, headers.length * colWidth);
  const height = headerHeight + (rows.length * rowHeight);
  
  const group = new fabric.Group([], {
    left: module.x || 50,
    top: module.y || 50,
    width: width,
    height: height,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    data: { index, parentSpec, type: 'table' }
  });
  
  // Hintergrund
  const bg = new fabric.Rect({
    width: width,
    height: height,
    fill: '#141f36',
    stroke: '#22304d',
    originX: 'left',
    originY: 'top',
    selectable: false
  });
  group.add(bg);
  
  // Header
  headers.forEach((h, i) => {
    const cell = new fabric.Rect({
      left: i * colWidth,
      top: 0,
      width: colWidth,
      height: headerHeight,
      fill: '#1e293b',
      originX: 'left',
      originY: 'top',
      selectable: false
    });
    group.add(cell);
    
    const text = new fabric.Text(h, {
      left: i * colWidth + 6,
      top: 8,
      fontSize: 12,
      fill: '#e6edf7',
      fontWeight: 'bold',
      originX: 'left',
      originY: 'top',
      selectable: false
    });
    group.add(text);
  });
  
  // Rows
  rows.forEach((row, r) => {
    row.forEach((cell, c) => {
      if (c >= headers.length) return;
      const cellBg = new fabric.Rect({
        left: c * colWidth,
        top: headerHeight + (r * rowHeight),
        width: colWidth,
        height: rowHeight,
        fill: r % 2 === 0 ? '#141f36' : '#1e293b',
        originX: 'left',
        originY: 'top',
        selectable: false
      });
      group.add(cellBg);
      
      const text = new fabric.Text(cell, {
        left: c * colWidth + 6,
        top: headerHeight + (r * rowHeight) + 6,
        fontSize: 12,
        fill: '#e6edf7',
        originX: 'left',
        originY: 'top',
        selectable: false
      });
      group.add(text);
    });
  });
  
  return group;
}

function createGrid2Object(module, index, parentSpec) {
  const columns = module.columns || [{ modules: [] }, { modules: [] }];
  const gap = 20;
  const colWidth = (module.width || 600) / columns.length - gap;
  
  const group = new fabric.Group([], {
    left: module.x || 50,
    top: module.y || 50,
    width: module.width || 600,
    height: module.height || 300,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    data: { index, parentSpec, type: 'grid2' }
  });
  
  // Hintergrund
  const bg = new fabric.Rect({
    width: group.width,
    height: group.height,
    fill: 'transparent',
    stroke: '#22304d',
    strokeDashArray: [5, 5],
    originX: 'left',
    originY: 'top',
    selectable: false
  });
  group.add(bg);
  
  // Spalten-Titel
  columns.forEach((col, c) => {
    if (col.title) {
      const title = new fabric.Text(col.title, {
        left: c * (colWidth + gap),
        top: 5,
        fontSize: 14,
        fill: '#e6edf7',
        fontWeight: 'bold',
        originX: 'left',
        originY: 'top',
        selectable: false
      });
      group.add(title);
    }
  });
  
  // Kinder-Module (vereinfacht als Platzhalter)
  columns.forEach((col, c) => {
    const count = (col.modules || []).length;
    if (count > 0) {
      const label = new fabric.Text(count + ' Module', {
        left: c * (colWidth + gap) + 10,
        top: 30,
        fontSize: 12,
        fill: '#93a4bf',
        originX: 'left',
        originY: 'top',
        selectable: false
      });
      group.add(label);
    }
  });
  
  return group;
}

function createStackRowObject(module, index, parentSpec) {
  const name = module.name || 'Verteilung';
  const parts = module.parts || [];
  const total = module.total || 100;
  
  const barHeight = 30;
  const width = module.width || 400;
  const height = 60;
  
  const group = new fabric.Group([], {
    left: module.x || 50,
    top: module.y || 50,
    width: width,
    height: height,
    originX: 'left',
    originY: 'top',
    selectable: true,
    hasControls: true,
    hasBorders: true,
    data: { index, parentSpec, type: 'stackRow' }
  });
  
  // Hintergrund
  const bg = new fabric.Rect({
    width: width,
    height: height,
    fill: '#141f36',
    stroke: '#22304d',
    rx: 8,
    ry: 8,
    originX: 'left',
    originY: 'top',
    selectable: false
  });
  group.add(bg);
  
  // Titel
  const title = new fabric.Text(name, {
    left: 10,
    top: 5,
    fontSize: 12,
    fill: '#e6edf7',
    originX: 'left',
    originY: 'top',
    selectable: false
  });
  group.add(title);
  
  // Stacked Bars
  let x = 10;
  parts.forEach((part) => {
    const w = (width - 20) * (part.v / total);
    const bar = new fabric.Rect({
      left: x,
      top: 25,
      width: Math.max(w, 2),
      height: barHeight,
      fill: part.color || '#38bdf8',
      originX: 'left',
      originY: 'top',
      selectable: false
    });
    group.add(bar);
    x += w;
  });
  
  return group;
}

// ============================================================================
// Palette Drop Zone
// ============================================================================

function setupPaletteDropZone() {
  if (!canvas) return;
  
  const canvasEl = canvas.getElement();
  if (!canvasEl) return;
  
  // Drop-Events auf dem Canvas
  canvasEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
  });
  
  canvasEl.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    
    const kind = e.dataTransfer.getData('text/plain');
    if (!kind) return;
    
    // Position relativ zum Canvas berechnen
    const rect = canvasEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Modul an der Drop-Position hinzufügen
    addModule(kind, x, y);
  });
}

// ============================================================================
// Event-Handler
// ============================================================================

function setupCanvasHandlers() {
  if (!canvas || !fabric) return;
  
  // Objekt verschieben
  canvas.on('object:moving', (e) => {
    const obj = e.target;
    const data = fabricMap.get(obj);
    if (!data) return;
    
    data.spec.x = obj.left;
    data.spec.y = obj.top;
    markDirty();
  });
  
  // Objekt skalieren
  canvas.on('object:scaling', (e) => {
    const obj = e.target;
    const data = fabricMap.get(obj);
    if (!data) return;
    
    data.spec.width = obj.width * obj.scaleX;
    data.spec.height = obj.height * obj.scaleY;
    markDirty();
  });
  
  // Auswahl geändert
  canvas.on('selection:created', (e) => {
    const obj = e.selected[0];
    const data = fabricMap.get(obj);
    if (data) {
      SEL = data.spec;
      renderInspector();
    }
  });
  
  canvas.on('selection:updated', (e) => {
    const obj = e.selected[0];
    const data = fabricMap.get(obj);
    if (data) {
      SEL = data.spec;
      renderInspector();
    }
  });
  
  canvas.on('selection:cleared', () => {
    SEL = null;
    renderInspector();
  });
  
  // Doppelklick für Text-Editing
  canvas.on('mouse:dblclick', (e) => {
    const obj = e.target;
    if (!obj) return;
    
    const data = fabricMap.get(obj);
    if (!data) return;
    
    if (data.spec.type === 'heading' || data.spec.type === 'paragraph') {
      startTextEditing(obj, data.spec);
    }
  });
  
  // Tastendruck
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (canvas && canvas.getActiveObject()) {
        const obj = canvas.getActiveObject();
        const data = fabricMap.get(obj);
        if (data) {
          const loc = locateModule(data.spec);
          if (loc) {
            loc.list.splice(loc.idx, 1);
            canvas.remove(obj);
            fabricMap.delete(obj);
            markDirty();
            SEL = null;
            renderInspector();
          }
        }
      }
    }
    
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      undo();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
      e.preventDefault();
      redo();
    }
    
    // Copy (Strg+C)
    if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
      e.preventDefault();
      copySelected();
    }
    
    // Paste (Strg+V)
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
      e.preventDefault();
      pasteModule();
    }
    
    // Duplicate (Strg+D)
    if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
      e.preventDefault();
      duplicateSelected();
    }
  });
}

function startTextEditing(obj, spec) {
  if (!canvas || !fabric) return;
  
  const currentText = spec.text || spec.html || '';
  
  // Input-Element erstellen
  const input = document.createElement('input');
  input.type = 'text';
  input.value = currentText;
  input.style.cssText = `
    position: fixed;
    left: ${obj.left + obj.width / 2 - 100}px;
    top: ${obj.top + obj.height / 2 - 10}px;
    width: 200px;
    padding: 5px;
    background: #141f36;
    color: #e6edf7;
    border: 2px solid #38bdf8;
    border-radius: 5px;
    font-size: ${obj.fontSize || 16}px;
    z-index: 10001;
    pointer-events: auto;
  `;
  
  document.body.appendChild(input);
  input.focus();
  input.select();
  
  const finishEditing = () => {
    const newText = input.value;
    if (spec.type === 'heading') {
      spec.text = newText;
    } else if (spec.type === 'paragraph') {
      spec.html = newText;
    }
    
    // Fabric-Objekt aktualisieren
    if (obj instanceof fabric.Text) {
      obj.set({ text: newText });
      canvas.renderAll();
    }
    
    input.remove();
    markDirty();
    rerenderSlide();
  };
  
  input.addEventListener('blur', finishEditing);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      finishEditing();
    }
    if (e.key === 'Escape') {
      input.remove();
    }
  });
}

// ============================================================================
// Palette
// ============================================================================

function buildPalette() {
  const box = document.getElementById('ed-palette');
  if (!box) return;
  
  const inner = document.getElementById('ed-palette-inner');
  if (inner) inner.remove();
  
  const paletteInner = el('div', 'ed-palette-inner');
  paletteInner.id = 'ed-palette-inner';
  
  const groups = { Text: [], Data: [], Layout: [] };
  const allKinds = moduleKinds();
  
  allKinds.forEach((k) => {
    const c = moduleCategory(k) || 'Layout';
    (groups[c] = groups[c] || []).push(k);
  });
  
  Object.keys(groups).forEach((cat) => {
    const g = el('div', 'ed-group');
    g.appendChild(el('span', 'ed-lbl', cat));
    const row = el('div', 'ed-row');
    
    groups[cat].forEach((k) => {
      const b = el('button', 'ed-btn ed-pal', k);
      b.addEventListener('click', () => {
        addModule(k);
      });
      
      // Drag & Drop von der Palette auf den Canvas
      b.draggable = true;
      b.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', k);
        e.dataTransfer.effectAllowed = 'copy';
      });
      
      row.appendChild(b);
    });
    g.appendChild(row);
    paletteInner.appendChild(g);
  });
  
  box.appendChild(paletteInner);
  
  // Drop-Zone auf dem Canvas einrichten
  setupPaletteDropZone();
}

function moduleCategory(kind) {
  const textTypes = ['heading', 'paragraph', 'list', 'foot'];
  const dataTypes = ['kpiCards', 'chart', 'table'];
  const layoutTypes = ['panel', 'grid2', 'stackRow'];
  
  if (textTypes.includes(kind)) return 'Text';
  if (dataTypes.includes(kind)) return 'Data';
  if (layoutTypes.includes(kind)) return 'Layout';
  return 'Layout';
}

function addModule(kind, x, y) {
  const node = defaultSpec(kind);
  let list = slideSpec().modules = slideSpec().modules || [];
  
  // Position setzen, wenn Koordinaten übergeben wurden
  if (x !== undefined && y !== undefined) {
    node.x = x;
    node.y = y;
  }
  
  list.push(node);
  SEL = node;
  markDirty();
  rerenderSlide();
  
  setTimeout(() => {
    const index = list.length - 1;
    const fabricObj = createFabricObject(node, index, null);
    if (fabricObj) {
      canvas.add(fabricObj);
      fabricMap.set(fabricObj, { spec: node, index: index, parentSpec: null });
      canvas.renderAll();
      canvas.setActiveObject(fabricObj);
    }
  }, 100);
}

// ============================================================================
// ============================================================================
// Thema-Editor (Aufgabe 23)
// ============================================================================

// Aktuell ausgewähltes Thema für Drag & Drop
let draggedTopicIndex = null;

function renderOutline() {
  const box = document.getElementById('ed-outline');
  if (!box) return;
  
  box.innerHTML = '';
  box.appendChild(el('span', 'ed-lbl', 'Gliederung'));
  
  // Thema-Editor-Controls
  const topicControls = el('div', 'ed-topic-controls');
  
  const addTopic = el('button', 'ed-btn ed-add', '+ Thema');
  addTopic.addEventListener('click', () => {
    SPEC.topics.push({ name: 'Neues Thema', slides: [{ title: 'Neue Folie', modules: [] }] });
    markDirty();
    goToSlide(SPEC.topics.length - 1, 0);
    renderOutline();
  });
  topicControls.appendChild(addTopic);
  
  box.appendChild(topicControls);
  
  // Themen-Liste (Drag & Drop-fähig)
  const topicsList = el('div', 'ed-topics-list');
  topicsList.id = 'ed-topics-list';
  
  SPEC.topics.forEach((t, ti) => {
    const row = el('div', 'ed-row ed-topic');
    row.dataset.topicIndex = ti;
    row.draggable = true;
    
    // Drag & Drop für Themen
    row.addEventListener('dragstart', (e) => {
      draggedTopicIndex = ti;
      e.dataTransfer.effectAllowed = 'move';
      row.classList.add('ed-dragging');
    });
    
    row.addEventListener('dragend', () => {
      draggedTopicIndex = null;
      row.classList.remove('ed-dragging');
    });
    
    row.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    });
    
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      if (draggedTopicIndex !== null && draggedTopicIndex !== ti) {
        // Thema verschieben
        const draggedTopic = SPEC.topics[draggedTopicIndex];
        SPEC.topics.splice(draggedTopicIndex, 1);
        SPEC.topics.splice(ti, 0, draggedTopic);
        
        // Aktuelle Position anpassen
        if (TI === draggedTopicIndex) {
          TI = ti;
        } else if (TI > draggedTopicIndex && TI <= ti) {
          TI--;
        } else if (TI < draggedTopicIndex && TI >= ti) {
          TI++;
        }
        
        markDirty();
        renderOutline();
      }
    });
    
    // Thema-Name (editierbar)
    const nameSpan = el('span', 'ed-tname ed-editable');
    nameSpan.textContent = t.name;
    nameSpan.title = 'Doppelklick zum Umbenennen';
    nameSpan.addEventListener('dblclick', () => {
      const input = el('input');
      input.type = 'text';
      input.value = t.name;
      input.className = 'ed-topic-name-input';
      
      nameSpan.textContent = '';
      nameSpan.appendChild(input);
      input.focus();
      
      input.addEventListener('blur', () => {
        t.name = input.value || 'Unbenanntes Thema';
        markDirty();
        renderOutline();
      });
      
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          input.blur();
        } else if (e.key === 'Escape') {
          renderOutline();
        }
      });
    });
    row.appendChild(nameSpan);
    
    // Thema-Buttons
    const buttons = el('div', 'ed-topic-buttons');
    
    const addSlide = el('button', 'ed-btn', '+');
    addSlide.title = 'Folie hinzufügen';
    addSlide.addEventListener('click', () => {
      t.slides.push({ title: 'Neue Folie', modules: [] });
      markDirty();
      goToSlide(ti, t.slides.length - 1);
      renderOutline();
    });
    buttons.appendChild(addSlide);
    
    const dupTopic = el('button', 'ed-btn', '📋');
    dupTopic.title = 'Thema duplizieren';
    dupTopic.addEventListener('click', () => {
      const newTopic = JSON.parse(JSON.stringify(t));
      newTopic.name = t.name + ' (Kopie)';
      SPEC.topics.splice(ti + 1, 0, newTopic);
      markDirty();
      renderOutline();
    });
    buttons.appendChild(dupTopic);
    
    const delTopic = el('button', 'ed-btn ed-danger', 'x');
    delTopic.title = 'Thema löschen';
    delTopic.addEventListener('click', () => {
      if (SPEC.topics.length <= 1) return;
      SPEC.topics.splice(ti, 1);
      
      // Aktuelle Position anpassen
      if (TI >= ti) {
        TI = Math.max(0, TI - 1);
      }
      
      markDirty();
      goToSlide(TI, 0);
      renderOutline();
    });
    buttons.appendChild(delTopic);
    
    row.appendChild(buttons);
    topicsList.appendChild(row);
    
    // Folien-Liste
    t.slides.forEach((s, ri) => {
      const srow = el('div', 'ed-row ed-slide' + (ti === TI && ri === RI ? ' ed-active' : ''));
      
      const btn = el('button', 'ed-slidebtn', s.title || '(ohne Titel)');
      btn.addEventListener('click', () => {
        goToSlide(ti, ri);
        renderOutline();
        renderInspector();
      });
      
      const delSlide = el('button', 'ed-btn ed-danger', 'x');
      delSlide.title = 'Folie löschen';
      delSlide.addEventListener('click', () => {
        t.slides.splice(ri, 1);
        markDirty();
        goToSlide(ti, Math.max(0, ri - 1));
        renderOutline();
      });
      
      srow.appendChild(btn);
      srow.appendChild(delSlide);
      box.appendChild(srow);
    });
  });
  
  box.appendChild(topicsList);
  
  // Deck-Eigenschaften
  const dset = el('div', 'ed-group');
  dset.appendChild(el('span', 'ed-lbl', 'Deck'));
  dset.appendChild(field('Brand', 'text', () => SPEC.brand, (v) => { SPEC.brand = v; }));
  dset.appendChild(field('Menü-Titel', 'text', () => SPEC.menuTitle, (v) => { SPEC.menuTitle = v; }));
  box.appendChild(dset);
}

// ============================================================================
// Inspector
// ============================================================================

function field(label, kind, get, set) {
  const w = el('label', 'ed-field');
  w.appendChild(el('span', null, label));
  
  let input;
  switch (kind) {
    case 'text':
      input = el('input');
      input.type = 'text';
      input.value = get() == null ? '' : get();
      input.addEventListener('input', () => { set(input.value); markDirty(); });
      break;
    case 'number':
      input = el('input');
      input.type = 'number';
      input.step = 'any';
      input.value = get() == null ? '' : get();
      input.addEventListener('input', () => { 
        set(input.value === '' ? null : Number(input.value)); markDirty(); 
      });
      break;
    case 'bool':
      input = el('input');
      input.type = 'checkbox';
      input.checked = !!get();
      input.addEventListener('change', () => { set(input.checked); markDirty(); });
      w.classList.add('ed-check');
      w.appendChild(input);
      w.appendChild(el('span', null, label));
      return w;
    case 'color':
      input = createColorPicker(get, set);
      break;
  }
  
  if (kind !== 'bool' && input) {
    w.appendChild(input);
  }
  
  return w;
}

function strListEditor(list, label, placeholder) {
  const box = el('div', 'ed-listbox');
  box.appendChild(el('span', 'ed-lbl', label));
  
  list.forEach((_, i) => {
    const row = el('div', 'ed-row');
    const input = el('input');
    input.type = 'text';
    input.placeholder = placeholder || '';
    input.value = list[i] == null ? '' : list[i];
    input.addEventListener('input', () => { list[i] = input.value; markDirty(); });
    
    const del = el('button', 'ed-btn', 'x');
    del.addEventListener('click', () => { 
      list.splice(i, 1); markDirty(); renderInspector(); 
    });
    
    row.appendChild(input);
    row.appendChild(del);
    box.appendChild(row);
  });
  
  const add = el('button', 'ed-btn ed-add', '+ Eintrag');
  add.addEventListener('click', () => { 
    list.push(''); markDirty(); renderInspector(); 
  });
  box.appendChild(add);
  
  return box;
}

// ============================================================================
// Farbenpicker (Aufgabe 22)
// ============================================================================

// Standard-Farbenpalette
const COLOR_PALETTE = [
  '#000000', '#333333', '#666666', '#999999', '#cccccc', '#ffffff',
  '#ff0000', '#ff3333', '#ff6666', '#ff9999', '#ffcccc',
  '#00ff00', '#33ff33', '#66ff66', '#99ff99', '#ccffcc',
  '#0000ff', '#3333ff', '#6666ff', '#9999ff', '#ccccff',
  '#ffff00', '#ffff33', '#ffff66', '#ffff99', '#ffffcc',
  '#00ffff', '#33ffff', '#66ffff', '#99ffff', '#ccffff',
  '#ff00ff', '#ff33ff', '#ff66ff', '#ff99ff', '#ffccff',
  '#38bdf8', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6', '#ec4899'
];

// Hilfsfunktion: Farbstring parsen (hex, rgb, rgba)
function parseColor(color) {
  if (!color) return { r: 0, g: 0, b: 0, a: 1 };
  
  // Hex (z.B. #ff0000 oder #f00)
  if (color.startsWith('#')) {
    let hex = color.slice(1);
    if (hex.length === 3) {
      hex = hex.split('').map(c => c + c).join('');
    }
    return {
      r: parseInt(hex.slice(0, 2), 16) / 255,
      g: parseInt(hex.slice(2, 4), 16) / 255,
      b: parseInt(hex.slice(4, 6), 16) / 255,
      a: 1
    };
  }
  
  // rgb() oder rgba()
  const rgbMatch = color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
  if (rgbMatch) {
    return {
      r: Math.min(255, parseInt(rgbMatch[1])) / 255,
      g: Math.min(255, parseInt(rgbMatch[2])) / 255,
      b: Math.min(255, parseInt(rgbMatch[3])) / 255,
      a: rgbMatch[4] ? Math.min(1, parseFloat(rgbMatch[4])) : 1
    };
  }
  
  return { r: 0, g: 0, b: 0, a: 1 };
}

// Hilfsfunktion: Farbobjekt zu String konvertieren
function colorToString(rgba, format = 'hex') {
  const r = Math.round(rgba.r * 255);
  const g = Math.round(rgba.g * 255);
  const b = Math.round(rgba.b * 255);
  const a = rgba.a;
  
  if (format === 'hex') {
    return '#' + [r, g, b].map(c => c.toString(16).padStart(2, '0')).join('');
  }
  if (format === 'rgb') {
    return `rgb(${r}, ${g}, ${b})`;
  }
  if (format === 'rgba') {
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return '#' + [r, g, b].map(c => c.toString(16).padStart(2, '0')).join('');
}

// Erstelle einen erweiterten Farbenpicker
function createColorPicker(get, set) {
  const container = el('div', 'ed-color-picker');
  
  const currentColor = get() || '#38bdf8';
  const rgba = parseColor(currentColor);
  
  // Farbvorschau
  const swatch = el('div', 'ed-color-swatch');
  swatch.style.backgroundColor = currentColor;
  container.appendChild(swatch);
  
  // Standard HTML5 Farbenpicker
  const input = el('input');
  input.type = 'color';
  input.value = currentColor.startsWith('#') ? currentColor : colorToString(rgba, 'hex');
  input.addEventListener('input', () => {
    const hex = input.value;
    set(hex);
    swatch.style.backgroundColor = hex;
    markDirty();
  });
  container.appendChild(input);
  
  // Farbformat-Auswahl
  const formatSelect = el('select', 'ed-color-format');
  ['hex', 'rgb', 'rgba'].forEach(format => {
    const option = el('option');
    option.value = format;
    option.textContent = format.toUpperCase();
    formatSelect.appendChild(option);
  });
  formatSelect.value = currentColor.startsWith('rgb') ? 
    (currentColor.includes('a') ? 'rgba' : 'rgb') : 'hex';
  formatSelect.addEventListener('change', () => {
    const hex = input.value;
    const rgba = parseColor(hex);
    const newColor = colorToString(rgba, formatSelect.value);
    set(newColor);
    markDirty();
  });
  container.appendChild(formatSelect);
  
  // Farbpalette
  const palette = el('div', 'ed-color-palette');
  COLOR_PALETTE.forEach(color => {
    const colorBtn = el('button', 'ed-color-btn');
    colorBtn.style.backgroundColor = color;
    colorBtn.title = color;
    colorBtn.addEventListener('click', () => {
      input.value = color;
      set(color);
      swatch.style.backgroundColor = color;
      markDirty();
    });
    palette.appendChild(colorBtn);
  });
  container.appendChild(palette);
  
  return container;
}

// ============================================================================
// Chart-Daten-Overlay (Aufgabe 19)
// ============================================================================

// Chart-Daten-Editor
function chartDataEditor(chart) {
  const container = el('div', 'ed-chart-data-editor');
  
  // Initialisiere Chart-Daten
  if (!chart.cfg) chart.cfg = {};
  if (!chart.cfg.data) chart.cfg.data = {};
  
  const data = chart.cfg.data;
  const kind = chart.kind || 'lineMulti';
  
  // Chart-Typ-Auswahl
  const typeGroup = el('div', 'ed-group');
  typeGroup.appendChild(el('span', 'ed-lbl', 'Chart-Typ'));
  
  const typeSelect = el('select', 'ed-chart-type-select');
  ['lineMulti', 'gauge', 'bar', 'pie', 'doughnut', 'radar'].forEach(type => {
    const option = el('option');
    option.value = type;
    option.textContent = type;
    typeSelect.appendChild(option);
  });
  typeSelect.value = kind;
  typeSelect.addEventListener('change', () => {
    chart.kind = typeSelect.value;
    markDirty();
    renderInspector();
  });
  typeGroup.appendChild(typeSelect);
  container.appendChild(typeGroup);
  
  // Chart-Titel
  if (chart.cfg.title === undefined) chart.cfg.title = '';
  container.appendChild(field('Titel', 'text', () => chart.cfg.title, (v) => { chart.cfg.title = v; }));
  
  // Chart-spezifische Daten-Editoren
  switch (kind) {
    case 'gauge':
      renderGaugeDataEditor(container, data);
      break;
    case 'lineMulti':
    case 'bar':
      renderSeriesDataEditor(container, data, kind);
      break;
    case 'pie':
    case 'doughnut':
      renderPieDataEditor(container, data);
      break;
    default:
      // Generischer Daten-Editor für unbekannte Chart-Typen
      renderModuleProperties(container, data, 'Daten');
  }
  
  return container;
}

// Gauge-spezifischer Daten-Editor
function renderGaugeDataEditor(container, data) {
  const group = el('div', 'ed-group');
  group.appendChild(el('span', 'ed-lbl', 'Gauge-Daten'));
  
  if (data.value === undefined) data.value = 0;
  if (data.min === undefined) data.min = 0;
  if (data.max === undefined) data.max = 100;
  if (data.label === undefined) data.label = '';
  if (data.unit === undefined) data.unit = '';
  
  group.appendChild(field('Wert', 'number', () => data.value, (v) => { data.value = v; }));
  group.appendChild(field('Minimum', 'number', () => data.min, (v) => { data.min = v; }));
  group.appendChild(field('Maximum', 'number', () => data.max, (v) => { data.max = v; }));
  group.appendChild(field('Label', 'text', () => data.label, (v) => { data.label = v; }));
  group.appendChild(field('Einheit', 'text', () => data.unit, (v) => { data.unit = v; }));
  
  container.appendChild(group);
}

// Serien-Daten-Editor (für lineMulti, bar)
function renderSeriesDataEditor(container, data, chartType) {
  const group = el('div', 'ed-group');
  group.appendChild(el('span', 'ed-lbl', 'Serien-Daten'));
  
  if (!data.series) data.series = [];
  if (!data.labels) data.labels = [];
  
  // Labels
  group.appendChild(el('span', 'ed-lbl', 'Kategorien (X-Achse)'));
  group.appendChild(strListEditor(data.labels, 'Labels', 'Kategorie'));
  
  // Serien
  data.series.forEach((series, si) => {
    const seriesGroup = el('div', 'ed-series-group');
    
    if (!series.name) series.name = 'Serie ' + (si + 1);
    if (!series.data) series.data = [];
    if (!series.color) series.color = '#38bdf8';
    
    seriesGroup.appendChild(field('Serienname', 'text', () => series.name, (v) => { series.name = v; }));
    seriesGroup.appendChild(field('Farbe', 'color', () => series.color, (v) => { series.color = v; }));
    seriesGroup.appendChild(el('span', 'ed-lbl', 'Werte (Y-Achse)'));
    seriesGroup.appendChild(strListEditor(series.data, 'Werte', 'Wert', true));
    
    const delSeries = el('button', 'ed-btn ed-danger', 'Serie löschen');
    delSeries.addEventListener('click', () => {
      data.series.splice(si, 1);
      markDirty();
      renderInspector();
    });
    seriesGroup.appendChild(delSeries);
    group.appendChild(seriesGroup);
  });
  
  const addSeries = el('button', 'ed-btn ed-add', '+ Serie hinzufügen');
  addSeries.addEventListener('click', () => {
    data.series.push({ name: 'Serie ' + (data.series.length + 1), data: [], color: '#38bdf8' });
    markDirty();
    renderInspector();
  });
  group.appendChild(addSeries);
  
  container.appendChild(group);
}

// Pie/Doughnut-spezifischer Daten-Editor
function renderPieDataEditor(container, data) {
  const group = el('div', 'ed-group');
  group.appendChild(el('span', 'ed-lbl', 'Kuchen-Daten'));
  
  if (!data.labels) data.labels = [];
  if (!data.values) data.values = [];
  if (!data.colors) data.colors = [];
  
  // Labels und Values zusammen bearbeiten
  data.labels.forEach((label, i) => {
    const itemGroup = el('div', 'ed-pie-item');
    
    const labelInput = el('input');
    labelInput.type = 'text';
    labelInput.value = label || '';
    labelInput.placeholder = 'Label';
    labelInput.addEventListener('input', () => { data.labels[i] = labelInput.value; markDirty(); });
    itemGroup.appendChild(labelInput);
    
    const valueInput = el('input');
    valueInput.type = 'number';
    valueInput.value = data.values[i] || 0;
    valueInput.placeholder = 'Wert';
    valueInput.addEventListener('input', () => { 
      data.values[i] = valueInput.value === '' ? 0 : Number(valueInput.value); 
      markDirty(); 
    });
    itemGroup.appendChild(valueInput);
    
    const colorInput = el('input');
    colorInput.type = 'color';
    colorInput.value = data.colors[i] || '#38bdf8';
    colorInput.addEventListener('input', () => { data.colors[i] = colorInput.value; markDirty(); });
    itemGroup.appendChild(colorInput);
    
    const del = el('button', 'ed-btn ed-danger ed-small', '×');
    del.addEventListener('click', () => {
      data.labels.splice(i, 1);
      data.values.splice(i, 1);
      data.colors.splice(i, 1);
      markDirty();
      renderInspector();
    });
    itemGroup.appendChild(del);
    group.appendChild(itemGroup);
  });
  
  const addItem = el('button', 'ed-btn ed-add', '+ Segment hinzufügen');
  addItem.addEventListener('click', () => {
    data.labels.push('Segment ' + (data.labels.length + 1));
    data.values.push(0);
    data.colors.push('#38bdf8');
    markDirty();
    renderInspector();
  });
  group.appendChild(addItem);
  
  container.appendChild(group);
}

// Clipboard für Copy/Paste
let clipboard = null;

function copySelected() {
  if (!SEL) return;
  clipboard = JSON.parse(JSON.stringify(SEL));
}

function pasteModule() {
  if (!clipboard) return;
  
  const node = JSON.parse(JSON.stringify(clipboard));
  // Position leicht versetzen, damit das eingefügte Modul sichtbar ist
  if (node.x !== undefined) node.x += 20;
  if (node.y !== undefined) node.y += 20;
  
  let list = slideSpec().modules = slideSpec().modules || [];
  list.push(node);
  SEL = node;
  markDirty();
  rerenderSlide();
  
  setTimeout(() => {
    const index = list.length - 1;
    const fabricObj = createFabricObject(node, index, null);
    if (fabricObj) {
      canvas.add(fabricObj);
      fabricMap.set(fabricObj, { spec: node, index: index, parentSpec: null });
      canvas.renderAll();
      canvas.setActiveObject(fabricObj);
    }
  }, 100);
}

function duplicateSelected() {
  if (!SEL) return;
  const loc = locateModule(SEL);
  if (!loc) return;
  
  const copy = JSON.parse(JSON.stringify(SEL));
  // Position leicht versetzen
  if (copy.x !== undefined) copy.x += 20;
  if (copy.y !== undefined) copy.y += 20;
  
  loc.list.splice(loc.idx + 1, 0, copy);
  SEL = copy;
  markDirty();
  rerenderSlide();
  renderInspector();
}

function deleteSelected() {
  if (!SEL) return;
  const loc = locateModule(SEL);
  if (!loc) return;
  
  loc.list.splice(loc.idx, 1);
  SEL = null;
  markDirty();
  rerenderSlide();
  renderInspector();
}

function renderInspector() {
  const box = document.getElementById('ed-inspector');
  if (!box) return;
  
  box.innerHTML = '';
  
  if (SEL) {
    const loc = locateModule(SEL);
    const crumb = el('div', 'ed-crumb');
    crumb.textContent = loc ? 'Modul: ' + SEL.type : '?';
    box.appendChild(crumb);
    
    // Generischer Modul-Eigenschaften-Editor
    renderModuleProperties(box, SEL, 'Modul');
    
    // Operationen
    const ops = el('div', 'ed-row ed-ops');
    const dup = el('button', 'ed-btn', 'Duplizieren');
    dup.addEventListener('click', duplicateSelected);
    const del = el('button', 'ed-btn ed-danger', 'Löschen');
    del.addEventListener('click', deleteSelected);
    ops.appendChild(dup);
    ops.appendChild(del);
    box.appendChild(ops);
    return;
  }
  
  // Folieneigenschaften
  const s = slideSpec();
  box.appendChild(el('span', 'ed-lbl ed-type', 'Folie: ' + s.title));
  box.appendChild(field('Titel', 'text', () => s.title, (v) => { s.title = v; }));
  box.appendChild(field('Menü-Titel', 'text', () => s.menuTitle, (v) => { s.menuTitle = v; }));
  box.appendChild(field('Titelfolie', 'bool', () => s.centered, (v) => { s.centered = v; }));
  box.appendChild(field('CountUp', 'bool', () => s.countUp, (v) => { s.countUp = v; }));
  box.appendChild(el('div', 'ed-hint', 'Module auf der Folie anklicken, um sie zu bearbeiten.'));
}

// ============================================================================
// Generischer Modul-Eigenschaften-Editor (Aufgabe 15)
// ============================================================================

// Typ-Erkennung für bessere Editor-Auswahl
function getValueType(value) {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'object') return 'object';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string') {
    // Prüfe ob es eine Farbe ist
    if (/^#[0-9A-Fa-f]{3,6}$/.test(value) || /^rgba?\(/.test(value)) {
      return 'color';
    }
    // Prüfe ob es HTML ist
    if (value.includes('<') && value.includes('>')) {
      return 'html';
    }
    return 'string';
  }
  return 'string';
}

// Sortierung der Properties für bessere UX
const PROPERTY_ORDER = {
  'type': 0,
  'kind': 1,
  'title': 2,
  'text': 3,
  'html': 4,
  'name': 5,
  'x': 10,
  'y': 11,
  'width': 12,
  'height': 13,
  'color': 15,
  'level': 16,
  'fontSize': 17,
  'items': 20,
  'columns': 21,
  'rows': 22,
  'data': 25,
  'total': 30,
  'ordered': 31,
  'centered': 32,
  'menuTitle': 33,
  'brand': 34
};

function getPropertyOrder(key) {
  return PROPERTY_ORDER[key] !== undefined ? PROPERTY_ORDER[key] : 50;
}

// Render Properties eines Objekts
function renderModuleProperties(box, obj, prefix) {
  if (!obj || typeof obj !== 'object') return;
  
  // Ignorierte Properties (interne Felder)
  const IGNORE_PROPS = ['_edSpec', '_edId', '_edType'];
  
  // Sammle alle Properties
  const props = [];
  for (const key in obj) {
    if (IGNORE_PROPS.includes(key)) continue;
    if (key.startsWith('_')) continue; // Ignoriere private Felder
    props.push(key);
  }
  
  // Sortiere Properties
  props.sort((a, b) => {
    const orderA = getPropertyOrder(a);
    const orderB = getPropertyOrder(b);
    if (orderA !== orderB) return orderA - orderB;
    return a.localeCompare(b);
  });
  
  // Render jede Property
  for (const key of props) {
    const value = obj[key];
    const type = getValueType(value);
    
    // Übersetzungen für deutsche Labels
    const labels = {
      'type': 'Typ',
      'kind': 'Art',
      'title': 'Titel',
      'text': 'Text',
      'html': 'HTML/Text',
      'name': 'Name',
      'x': 'X-Position',
      'y': 'Y-Position',
      'width': 'Breite',
      'height': 'Höhe',
      'color': 'Farbe',
      'level': 'Ebene',
      'fontSize': 'Schriftgröße',
      'items': 'Elemente',
      'columns': 'Spalten',
      'rows': 'Zeilen',
      'data': 'Daten',
      'total': 'Gesamt',
      'ordered': 'Nummeriert',
      'centered': 'Zentriert',
      'menuTitle': 'Menü-Titel',
      'brand': 'Brand',
      'from': 'Von',
      'to': 'Bis',
      'step': 'Schritt',
      'unit': 'Einheit',
      'prefix': 'Präfix',
      'suffix': 'Suffix',
      'decimals': 'Nachkommastellen'
    };
    
    const label = labels[key] || key;
    
    switch (type) {
      case 'array':
        renderArrayProperty(box, obj, key, label);
        break;
      case 'object':
        renderObjectProperty(box, obj, key, label);
        break;
      case 'boolean':
        box.appendChild(field(label, 'bool', () => obj[key], (v) => { obj[key] = v; }));
        break;
      case 'number':
        box.appendChild(field(label, 'number', () => obj[key], (v) => { obj[key] = v; }));
        break;
      case 'color':
        box.appendChild(field(label, 'color', () => obj[key], (v) => { obj[key] = v; }));
        break;
      case 'html':
      case 'string':
        box.appendChild(field(label, 'text', () => obj[key], (v) => { obj[key] = v; }));
        break;
      case 'null':
        // Ignorieren
        break;
    }
  }
}

// ============================================================================
// Daten-Tabellen-Editor (Aufgabe 21)
// ============================================================================

// Spezialbehandlung für Tabellen
function isTableModule(obj) {
  return obj.type === 'table' && (obj.rows || obj.columns || obj.header);
}

// Spezialbehandlung für Charts
function isChartModule(obj) {
  return obj.type === 'chart' && obj.kind;
}

// Tabellen-Editor
function tableEditor(table) {
  const container = el('div', 'ed-table-editor');
  
  // Initialisiere Tabellenstruktur
  if (!table.rows) table.rows = [];
  if (!table.header) table.header = [];
  if (!table.columns) table.columns = [];
  
  // Tabellen-Titel
  if (table.title) {
    container.appendChild(el('div', 'ed-table-title', table.title));
  }
  
  // Tabellen-Controls
  const controls = el('div', 'ed-table-controls');
  
  const addRowBtn = el('button', 'ed-btn ed-add', '+ Zeile');
  addRowBtn.addEventListener('click', () => {
    const numCols = table.header.length || table.columns.length || 1;
    const newRow = Array(numCols).fill('');
    table.rows.push(newRow);
    markDirty();
    renderInspector();
  });
  controls.appendChild(addRowBtn);
  
  const addColBtn = el('button', 'ed-btn ed-add', '+ Spalte');
  addColBtn.addEventListener('click', () => {
    table.header.push('Spalte ' + (table.header.length + 1));
    table.rows.forEach(row => {
      if (row.length < table.header.length) {
        row.push('');
      }
    });
    markDirty();
    renderInspector();
  });
  controls.appendChild(addColBtn);
  
  container.appendChild(controls);
  
  // Tabellen-Header
  const thead = el('div', 'ed-table-head');
  const headerRow = el('div', 'ed-table-row');
  
  table.header.forEach((col, ci) => {
    const th = el('div', 'ed-table-cell ed-table-header-cell');
    const input = el('input');
    input.type = 'text';
    input.value = col || 'Spalte ' + (ci + 1);
    input.addEventListener('input', () => {
      table.header[ci] = input.value;
      markDirty();
    });
    th.appendChild(input);
    
    const delCol = el('button', 'ed-btn ed-danger ed-small', '×');
    delCol.title = 'Spalte löschen';
    delCol.addEventListener('click', () => {
      table.header.splice(ci, 1);
      table.rows.forEach(row => row.splice(ci, 1));
      markDirty();
      renderInspector();
    });
    th.appendChild(delCol);
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  container.appendChild(thead);
  
  // Tabellen-Body
  const tbody = el('div', 'ed-table-body');
  
  table.rows.forEach((row, ri) => {
    const tr = el('div', 'ed-table-row');
    
    row.forEach((cell, ci) => {
      const td = el('div', 'ed-table-cell');
      const input = el('input');
      input.type = 'text';
      input.value = cell || '';
      input.addEventListener('input', () => {
        table.rows[ri][ci] = input.value;
        markDirty();
      });
      td.appendChild(input);
      tr.appendChild(td);
    });
    
    const delRow = el('button', 'ed-btn ed-danger ed-small', '×');
    delRow.title = 'Zeile löschen';
    delRow.addEventListener('click', () => {
      table.rows.splice(ri, 1);
      markDirty();
      renderInspector();
    });
    tr.appendChild(delRow);
    tbody.appendChild(tr);
  });
  
  container.appendChild(tbody);
  
  return container;
}

// Render Array-Property
function renderArrayProperty(box, obj, key, label) {
  const arr = obj[key];
  if (!Array.isArray(arr)) {
    obj[key] = [];
  }
  
  // Spezialbehandlung für Tabellen
  if (key === 'rows' && isTableModule(obj)) {
    box.appendChild(tableEditor(obj));
    return;
  }
  
  // Spezialbehandlung für Chart-Daten
  if (key === 'data' && isChartModule(obj)) {
    box.appendChild(chartDataEditor(obj));
    return;
  }
  
  // Spezialbehandlung für einfache String-Arrays (z.B. list.items)
  const isSimpleArray = arr.length > 0 && arr.every(item => 
    typeof item === 'string' || typeof item === 'number' || item === null
  );
  
  if (isSimpleArray) {
    box.appendChild(strListEditor(arr, label, label.slice(0, -1)));
    return;
  }
  
  // Komplexe Arrays (z.B. kpiCards.items, table.rows)
  const group = el('div', 'ed-group');
  group.appendChild(el('span', 'ed-lbl', label + ' (' + arr.length + ' Elemente)'));
  
  arr.forEach((item, index) => {
    const itemGroup = el('div', 'ed-array-item');
    const itemLabel = el('span', 'ed-array-label', 'Element ' + (index + 1) + ':');
    itemGroup.appendChild(itemLabel);
    
    // Für Objekte: Properties anzeigen
    if (item && typeof item === 'object') {
      renderModuleProperties(itemGroup, item, label + '[' + index + ']');
    } else {
      // Für primitive Werte
      const input = el('input');
      input.type = 'text';
      input.value = item == null ? '' : String(item);
      input.addEventListener('input', () => {
        arr[index] = input.value;
        markDirty();
      });
      itemGroup.appendChild(input);
    }
    
    const del = el('button', 'ed-btn ed-danger', 'x');
    del.title = 'Element entfernen';
    del.addEventListener('click', () => {
      arr.splice(index, 1);
      markDirty();
      renderInspector();
    });
    itemGroup.appendChild(del);
    group.appendChild(itemGroup);
  });
  
  const add = el('button', 'ed-btn ed-add', '+ ' + label.slice(0, -1));
  add.title = 'Neues Element hinzufügen';
  add.addEventListener('click', () => {
    // Versuche, den Typ des neuen Elements zu erraten
    if (arr.length > 0 && typeof arr[0] === 'object') {
      arr.push({});
    } else {
      arr.push('');
    }
    markDirty();
    renderInspector();
  });
  group.appendChild(add);
  box.appendChild(group);
}

// Render Object-Property
function renderObjectProperty(box, obj, key, label) {
  const nestedObj = obj[key];
  if (!nestedObj || typeof nestedObj !== 'object') {
    obj[key] = {};
  }
  
  const group = el('div', 'ed-group ed-nested');
  group.appendChild(el('span', 'ed-lbl', label));
  
  renderModuleProperties(group, nestedObj, label);
  box.appendChild(group);
}

// ============================================================================
// Speichern & Status
// ============================================================================

function markDirty() {
  dirty = true;
  saveToHistory();
  const b = document.getElementById('ed-save');
  if (b) b.textContent = 'Speichern (ungespeichert)';
  const status = document.getElementById('ed-status');
  if (status) status.textContent = 'Geändert';
}

function saveSpec() {
  const status = document.getElementById('ed-status');
  
  fetch('/__save', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(SPEC)
  }).then((r) => r.json()).then((r) => {
    if (r.ok) {
      dirty = false;
      document.getElementById('ed-save').textContent = 'Speichern';
      if (status) status.textContent = 'Gespeichert (' + r.bytes + ' B)';
    } else if (status) {
      status.textContent = 'Fehler: ' + r.error;
    }
  }).catch((e) => {
    if (status) status.textContent = 'Fehler: ' + e.message;
  });
}

// ============================================================================
// UI-Gerüst & CSS
// ============================================================================

const EDITOR_CSS = `
.ed-panel {
  position: fixed;
  background: #0f172a;
  border: 1px solid #22304d;
  border-radius: 10px;
  z-index: 100;
  overflow: auto;
  font: 13px/1.4 system-ui, -apple-system, sans-serif;
  color: #e6edf7;
  box-shadow: 0 10px 40px rgba(0,0,0,.45);
}
#ed-left { left: 8px; top: 8px; bottom: 130px; width: 250px; padding: 10px }
#ed-right { right: 8px; top: 8px; bottom: 130px; width: 340px; padding: 12px }
#ed-palette { left: 8px; right: 8px; bottom: 8px; padding: 8px 12px; display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap }
#ed-top { right: 8px; top: 8px; padding: 6px 8px; display: flex; gap: 8px; align-items: center; z-index: 120 }

.ed-lbl { display: block; font-weight: 600; font-size: 11.5px; text-transform: uppercase; letter-spacing: .06em; color: #93a4bf; margin: 8px 0 4px }
.ed-type { color: #38bdf8; font-size: 13px; margin-bottom: 4px }
.ed-crumb { color: #64748b; font-size: 11px; margin-bottom: 6px }
.ed-hint { color: #93a4bf; font-size: 12px; margin-top: 10px; line-height: 1.45 }
.ed-status { color: #a3e635; font-size: 12px }

.ed-field { display: block; margin: 6px 0 }
.ed-field > span { display: block; font-size: 11.5px; color: #93a4bf; margin-bottom: 2px }
.ed-panel input[type=text], .ed-panel input[type=number], .ed-panel select, .ed-panel textarea {
  width: 100%; box-sizing: border-box;
  background: #141f36; color: #e6edf7;
  border: 1px solid #22304d; border-radius: 6px;
  padding: 5px 8px; font: inherit;
}
.ed-panel textarea { resize: vertical }
.ed-panel input[type=color] { width: 34px; height: 28px; padding: 1px; border: 1px solid #22304d; border-radius: 6px; background: #141f36 }
.ed-row { display: flex; gap: 6px; align-items: center }
.ed-check { display: flex; align-items: center; gap: 8px; margin: 6px 0 }
.ed-check input { width: auto }

.ed-btn {
  background: #141f36; color: #e6edf7;
  border: 1px solid #22304d; border-radius: 6px;
  padding: 4px 9px; font: inherit; font-size: 12px; cursor: pointer;
  white-space: nowrap;
}
.ed-btn:hover { border-color: #38bdf8 }
.ed-btn.ed-primary { background: #38bdf8; color: #04121f; border-color: #38bdf8; font-weight: 600 }
.ed-btn.ed-danger { color: #f87171 }
.ed-btn.ed-add { color: #a3e635 }
.ed-btn.ed-pal { font-size: 12.5px }

.ed-row.ed-topic, .ed-row.ed-slide { flex-wrap: wrap; margin: 2px 0 }
.ed-topic .ed-tname { font-weight: 650; flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ed-slide { padding-left: 14px }
.ed-slidebtn {
  flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  background: none; color: #e6edf7; border: none; font: inherit; font-size: 12.5px;
  cursor: pointer; text-align: left; padding: 3px 4px; border-radius: 5px;
}
.ed-slidebtn:hover { background: #141f36 }
.ed-row.ed-active .ed-slidebtn { background: #1d3a5f }

.ed-listbox { border: 1px solid #22304d; border-radius: 8px; padding: 6px 8px; margin: 6px 0 }
.ed-listbox > .ed-lbl { margin-top: 2px }
.ed-group { border: 1px solid #22304d; border-radius: 8px; padding: 4px 10px 10px; margin: 8px 0 }
#ed-palette .ed-group { margin: 0; padding: 2px 8px 8px }

#wysiwyg-canvas {
  pointer-events: auto;
}
`;

function buildUI() {
  const css = el('style');
  css.textContent = EDITOR_CSS;
  document.head.appendChild(css);

  // Linkes Panel: Gliederung
  const left = el('div', 'ed-panel');
  left.id = 'ed-left';
  const outlineInner = el('div');
  outlineInner.id = 'ed-outline';
  left.appendChild(outlineInner);
  document.body.appendChild(left);

  // Rechtes Panel: Inspector
  const right = el('div', 'ed-panel');
  right.id = 'ed-right';
  const inspector = el('div');
  inspector.id = 'ed-inspector';
  right.appendChild(inspector);
  document.body.appendChild(right);

  // Palette (unten)
  const pal = el('div', 'ed-panel');
  pal.id = 'ed-palette';
  document.body.appendChild(pal);

  // Top-Bar
  const top = el('div', 'ed-panel');
  top.id = 'ed-top';
  
  const save = el('button', 'ed-btn ed-primary', 'Speichern');
  save.id = 'ed-save';
  save.addEventListener('click', saveSpec);
  
  const status = el('span', 'ed-status');
  status.id = 'ed-status';
  
  const pres = el('button', 'ed-btn', 'Präsentieren');
  pres.title = 'Editor aus, normale Ansicht';
  pres.addEventListener('click', () => { 
    location.href = location.pathname + location.search.replace('edit=2', '').replace('?&', '?').replace('&&', '&'); 
  });
  
  const undoBtn = el('button', 'ed-btn', '↩ Undo');
  undoBtn.addEventListener('click', undo);
  
  const redoBtn = el('button', 'ed-btn', '↪ Redo');
  redoBtn.addEventListener('click', redo);
  
  top.appendChild(save);
  top.appendChild(status);
  top.appendChild(undoBtn);
  top.appendChild(redoBtn);
  top.appendChild(pres);
  document.body.appendChild(top);
}

// ============================================================================
// Haupt-Initialisierung
// ============================================================================

async function startEditor(fabricLib) {
  fabric = fabricLib;
  
  buildUI();
  buildPalette();
  
  // Show initialisieren
  show = renderSpec(SPEC);
  show.mount(rootEl);
  show.go(0, 0, 'R');
  
  // WYSIWYG-Editor starten
  setTimeout(() => {
    initCanvasForSlide();
    renderOutline();
    renderInspector();
  }, 100);
  
  // Automatisch speichern bei Änderungen
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      saveSpec();
    }
  });
}

// Starte den Editor, sobald Fabric.js geladen ist
fabricReady.then(startEditor).catch((error) => {
  console.error('Fehler beim Laden des WYSIWYG-Editors:', error);
  // Zeige Fehlermeldung
  const errorEl = document.createElement('div');
  errorEl.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: #f87171;
    color: white;
    padding: 20px;
    border-radius: 8px;
    z-index: 10000;
    text-align: center;
    font-family: system-ui, -apple-system, sans-serif;
  `;
  errorEl.innerHTML = '<strong>Fehler:</strong> Fabric.js konnte nicht geladen werden.<br>' +
    'Der WYSIWYG-Editor ist deaktiviert.<br>' +
    'Verwenden Sie stattdessen <code>?edit=1</code> für den DOM-Editor.';
  document.body.appendChild(errorEl);
});
