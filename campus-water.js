import * as THREE from './campus-three.js';
import { Reflector } from './campus-three-addons.js';

export function orientCampusWater(app) {
  let corrected = 0;
  for (const mesh of app.areaBits.water.children) {
    if (!mesh.isMesh || mesh.material !== app.areaBits.waterMat) continue;
    const geometry = mesh.geometry, positions = geometry.attributes.position;
    if (!geometry.index) geometry.setIndex(Array.from({ length: positions.count }, (_, i) => i));
    const index = geometry.index;
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      const winding = (positions.getZ(b) - positions.getZ(a)) * (positions.getX(c) - positions.getX(a)) -
        (positions.getX(b) - positions.getX(a)) * (positions.getZ(c) - positions.getZ(a));
      if (winding < 0) {
        index.setX(i + 1, c); index.setX(i + 2, b);
        corrected++;
      }
    }
    // The original batch supplies upward normals but downward triangle winding.
    index.needsUpdate = true;
  }
  return corrected;
}

function inside(x, z, ring) {
  let result = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], zi = ring[i + 1], xj = ring[j], zj = ring[j + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) result = !result;
  }
  return result;
}

const waterShader = {
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    tNormal: { value: null }, uWaterOffset: { value: new THREE.Vector2() }, uStrength: { value: 0 },
    fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 },
  },
  vertexShader: `
    #include <common>
    #include <fog_pars_vertex>
    uniform mat4 textureMatrix;
    varying vec4 vProjected;
    varying vec3 vWaterWorld;
    void main() {
      vProjected = textureMatrix * vec4(position, 1.0);
      vWaterWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    #include <common>
    #include <fog_pars_fragment>
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormal;
    uniform vec2 uWaterOffset;
    uniform float uStrength;
    varying vec4 vProjected;
    varying vec3 vWaterWorld;
    void main() {
      vec2 ripple = texture2D(tNormal, vWaterWorld.xz * (8.0 / 12.0) + uWaterOffset).xy * 2.0 - 1.0;
      vec4 projected = vProjected;
      projected.xy += ripple * 0.0015 * projected.w;
      vec3 reflected = texture2DProj(tDiffuse, projected).rgb;
      vec3 viewDir = normalize(cameraPosition - vWaterWorld);
      vec3 waterNormal = normalize(vec3(ripple.x * 0.15, 1.0, ripple.y * 0.15));
      float fresnel = 0.025 + 0.8 * pow(1.0 - max(dot(viewDir, waterNormal), 0.0), 5.0);
      gl_FragColor = vec4(reflected * vec3(0.76, 0.86, 0.8), fresnel * uStrength);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
};

export function createPlanarWater(app) {
  const water = app.areaBits.water;
  const source = water.children.find(mesh => mesh.material === app.areaBits.waterMat);
  if (!source) return null;
  const positions = source.geometry.attributes.position;
  const indices = source.geometry.index;
  const surfaces = [];
  const projected = new THREE.Vector3(), direction = new THREE.Vector3();
  let lastUpdate = -Infinity, active = null, updates = 0;

  for (const area of app.data.areas.filter(area => area.k === 'water')) {
    let twiceArea = 0, cx = 0, cz = 0;
    for (let i = 0; i < area.r.length; i += 2) {
      const j = (i + 2) % area.r.length;
      twiceArea += area.r[i] * area.r[j + 1] - area.r[j] * area.r[i + 1];
      cx += area.r[i]; cz += area.r[i + 1];
    }
    if (Math.abs(twiceArea) < 360) continue;
    cx /= area.r.length / 2; cz /= area.r.length / 2;
    const vertices = [];
    let height = 0;
    for (let i = 0; i < (indices ? indices.count : positions.count); i += 3) {
      const triangle = [0, 1, 2].map(k => indices ? indices.getX(i + k) : i + k);
      const x = triangle.reduce((sum, k) => sum + positions.getX(k), 0) / 3;
      const z = triangle.reduce((sum, k) => sum + positions.getZ(k), 0) / 3;
      if (!inside(x, z, area.r)) continue;
      for (const k of triangle) {
        vertices.push(positions.getX(k) - cx, cz - positions.getZ(k), 0);
        height = positions.getY(k);
      }
    }
    if (!vertices.length) continue;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeBoundingSphere();
    const reflector = new Reflector(geometry, {
      textureWidth: 768, textureHeight: 768, clipBias: 0.003,
      multisample: 0, shader: waterShader,
    });
    reflector.name = area.n || 'Campus pond';
    reflector.position.set(cx, height + 0.015, cz);
    reflector.rotation.x = -Math.PI / 2;
    reflector.renderOrder = 2;
    Object.assign(reflector.material, {
      transparent: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -1, fog: true,
    });
    const uniforms = reflector.material.uniforms;
    uniforms.tNormal.value = app.areaBits.waterNormal;
    const renderReflection = reflector.onBeforeRender.bind(reflector);
    // Reflection capture is explicitly scheduled once, never recursively per pond.
    reflector.onBeforeRender = () => {};
    water.add(reflector);
    reflector.updateMatrixWorld();
    surfaces.push({ reflector, renderReflection, center: new THREE.Vector3(cx, height, cz), radius: geometry.boundingSphere.radius });
  }

  return {
    surfaces,
    invalidate() { lastUpdate = -Infinity; },
    update() {
      for (const surface of surfaces) {
        surface.reflector.material.uniforms.uWaterOffset.value.copy(app.areaBits.waterNormal.offset);
      }
      if (!water.visible || app.prScale < 0.7) {
        for (const surface of surfaces) surface.reflector.material.uniforms.uStrength.value = 0;
        return;
      }
      app.camera.getWorldDirection(direction);
      let candidate = null, score = Infinity;
      for (const surface of surfaces) {
        const distance = surface.center.distanceTo(app.camera.position);
        if (app.camera.position.y <= surface.center.y + 0.1) continue;
        projected.copy(surface.center).sub(app.camera.position);
        if (projected.dot(direction) <= 0 || distance > 1300) continue;
        projected.copy(surface.center).project(app.camera);
        const radius = surface.radius * app.camera.projectionMatrix.elements[5] / distance;
        if (radius < 0.008 || Math.abs(projected.x) > 1 + radius || Math.abs(projected.y) > 1 + radius) continue;
        if (distance < score) { candidate = surface; score = distance; }
      }
      for (const surface of surfaces) {
        surface.reflector.material.uniforms.uStrength.value = surface === candidate && surface === active ? 1 : 0;
      }
      if (!candidate) return;
      const now = performance.now();
      if (candidate === active && now - lastUpdate < 80) return;
      const visible = water.visible;
      const needsUpdate = app.renderer.shadowMap.needsUpdate;
      water.visible = false;
      app.renderer.shadowMap.needsUpdate = false;
      try {
        candidate.renderReflection(app.renderer, app.scene, app.camera);
        candidate.reflector.material.uniforms.uStrength.value = 1;
        lastUpdate = now;
        active = candidate;
        updates++;
      } finally {
        water.visible = visible;
        app.renderer.shadowMap.needsUpdate = needsUpdate;
      }
    },
    diagnostics() {
      return { surfaces: surfaces.length, active: active?.reflector.name || null, updates, resolution: 768 };
    },
    dispose() {
      for (const { reflector } of surfaces) {
        reflector.removeFromParent();
        reflector.geometry.dispose();
        reflector.dispose();
      }
    },
  };
}