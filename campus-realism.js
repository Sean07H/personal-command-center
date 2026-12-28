import * as THREE from './campus-three.js';
import { EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, ShaderPass, FXAAShader, CSM } from './campus-three-addons.js';
import { createPlanarWater, orientCampusWater } from './campus-water.js';

class CampusBloom extends UnrealBloomPass {
  constructor(app) {
    super(new THREE.Vector2(1, 1), 0.26, 0.28, 1.8);
    this.resolutionScale = app.quality === 'high' ? 0.7 : 0.5;
  }

  setSize(width, height) {
    super.setSize(Math.max(1, Math.round(width * (this.resolutionScale || 0.5))),
      Math.max(1, Math.round(height * (this.resolutionScale || 0.5))));
  }
}

function createColorGrade() {
  const pass = new ShaderPass({
    name: 'CampusSubtleGrade',
    uniforms: { tDiffuse: { value: null } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      void main() {
        vec4 sampleColor = texture2D(tDiffuse, vUv);
        vec3 balanced = sampleColor.rgb * vec3(1.012, 1.0, 0.99);
        float luminance = dot(balanced, vec3(0.2126, 0.7152, 0.0722));
        gl_FragColor = vec4(mix(vec3(luminance), balanced, 0.982), sampleColor.a);
      }`,
  });
  pass.material.depthTest = false;
  pass.material.depthWrite = false;
  return pass;
}

class CampusAO extends GTAOPass {
  constructor(app, depthTexture) {
    super(app.scene, app.camera, 1, 1, { depthTexture }, {
      radius: 2.2, thickness: 1.4, distanceFallOff: 1.3, scale: 0.9,
      samples: app.quality === 'high' ? 12 : 8, screenSpaceRadius: false,
    }, { radius: 4, lumaPhi: 8, depthPhi: 2, normalPhi: 3 });
    this.resolutionScale = app.quality === 'high' ? 0.55 : 0.45;
    this.blendIntensity = 0.55;
  }

  setSize(width, height) {
    super.setSize(Math.max(1, Math.round(width * (this.resolutionScale || 0.5))),
      Math.max(1, Math.round(height * (this.resolutionScale || 0.5))));
  }

  render(renderer, writeBuffer, readBuffer, ...args) {
    // Read the alpha-tested scene depth. No second geometry/normal render is needed.
    this.depthTexture = readBuffer.depthTexture;
    this.gtaoMaterial.uniforms.tDepth.value = this.depthTexture;
    this.pdMaterial.uniforms.tDepth.value = this.depthTexture;
    this.depthRenderMaterial.uniforms.tDepth.value = this.depthTexture;
    super.render(renderer, writeBuffer, readBuffer, ...args);
  }
}

function surfaceTexture(source, isFacade = false) {
  const image = source.image;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const height = (pixels.data[i] + pixels.data[i + 1] + pixels.data[i + 2]) / 3;
    // The existing facade bump atlas already encodes recessed window panes at 32.
    const pane = isFacade && height < 40;
    pixels.data[i] = height;
    pixels.data[i + 1] = pane ? 34 : Math.round(218 + height * 0.12);
    pixels.data[i + 2] = 255;
    pixels.data[i + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = source.wrapS;
  texture.wrapT = source.wrapT;
  texture.repeat.copy(source.repeat);
  texture.offset.copy(source.offset);
  texture.anisotropy = Math.min(source.anisotropy || 1, 4);
  return texture;
}

function improveMaterials(app, materials) {
  const textures = new Set();
  const optionalBumps = [];
  const detail = { value: app.quality === 'low' ? 0 : 1 };
  for (const { name, material: mat } of materials.values()) {
    let source = null, scale = 0;
    if (name.startsWith('w:')) {
      const glass = name === 'w:glass', metal = name === 'w:metal';
      mat.roughness = glass ? 0.16 : metal ? 0.53 : 0.94;
      if (glass) mat.metalness = 0.03;
      mat.bumpScale = glass ? 0.008 : /Brick|masonry/.test(name) ? 0.065 : 0.035;
      if (mat.bumpMap) {
        mat.roughnessMap = surfaceTexture(mat.bumpMap, true);
        textures.add(mat.roughnessMap);
      }
    } else if (name.startsWith('r:')) {
      const metal = name === 'r:metal';
      mat.roughness = metal ? 0.43 : name === 'r:flat' ? 0.98 : name === 'r:shingle' ? 0.91 : 0.84;
      source = mat.map;
      scale = metal ? 0.045 : 0.025;
    } else if (['plain', 'marked', 'sidewalk', 'paths', 'plaza'].includes(name)) {
      mat.roughness = /plain|marked/.test(name) ? 0.97 : name === 'plaza' ? 0.81 : 0.9;
      source = mat.map;
      scale = /plain|marked/.test(name) ? 0.012 : 0.022;
    }
    if (source) {
      const texture = surfaceTexture(source);
      textures.add(texture);
      mat.roughnessMap = texture;
      mat.bumpScale = scale;
      optionalBumps.push({ material: mat, texture });
    }
    if (mat === app.areaBits.waterMat) {
      mat.roughness = 0.11;
      mat.metalness = 0.02;
      mat.normalScale.set(0.24, 0.24);
    }
    mat.needsUpdate = true;
  }
  const ground = app.terrainBits.mat;
  const previousCompile = ground.onBeforeCompile;
  ground.onBeforeCompile = function (shader, renderer) {
    previousCompile.call(this, shader, renderer);
    shader.uniforms.uCampusDetail = detail;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCampusDetail;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (0.93 + texture2D(detailMap, vWXZ * 0.65).r * 0.07), 0.88, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uCampusDetail > 0.5 && uMix > 0.72) {
          float height = texture2D(detailMap, vWXZ * 1.9).r * 0.035;
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 rx = cross(dy, normal), ry = cross(normal, dx);
          float determinant = dot(dx, rx);
          normal = normalize(abs(determinant) * normal - sign(determinant) * (dFdx(height) * rx + dFdy(height) * ry));
        }`);
  };
  ground.customProgramCacheKey = () => 'campus-ground-detail-r187-v1';
  ground.needsUpdate = true;
  return {
    configure() {
      detail.value = app.quality === 'low' ? 0 : 1;
      for (const { material, texture } of optionalBumps) {
        const bump = app.quality === 'low' ? null : texture;
        if (material.bumpMap !== bump) {
          material.bumpMap = bump;
          material.needsUpdate = true;
        }
      }
    },
    dispose() { for (const texture of textures) texture.dispose(); },
    textureCount: textures.size,
  };
}

function varyTrees(app) {
  const transform = new THREE.Object3D(), matrix = new THREE.Matrix4(), color = new THREE.Color();
  const palette = [[0.65, 0.8, 0.51], [0.76, 0.86, 0.61], [0.53, 0.72, 0.48], [0.79, 0.84, 0.65]];
  const hash = value => { const n = Math.sin(value) * 43758.5453; return n - Math.floor(n); };
  let count = 0, minHeight = Infinity, maxHeight = 0;
  for (const mesh of app.treeBits.group.children) {
    if (!mesh.isInstancedMesh) continue;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      matrix.decompose(transform.position, transform.quaternion, transform.scale);
      const seed = transform.position.x * 12.9898 + transform.position.z * 78.233;
      const a = hash(seed), b = hash(seed + 43.17), c = hash(seed + 91.2);
      const young = a < 0.17;
      const width = young ? 0.75 + b * 0.13 : 0.91 + b * 0.23;
      const height = young ? 0.77 + c * 0.15 : 0.91 + c * 0.31;
      transform.scale.x *= width;
      transform.scale.z *= width * (0.95 + a * 0.1);
      transform.scale.y *= height;
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      const tone = palette[Math.min(3, Math.floor(b * 4))];
      const brightness = 0.92 + c * 0.14;
      color.setRGB(tone[0] * brightness, tone[1] * brightness, tone[2] * brightness);
      mesh.setColorAt(i, color);
      minHeight = Math.min(minHeight, height);
      maxHeight = Math.max(maxHeight, height);
      count++;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }
  return { count, palettes: palette.length, minHeight, maxHeight };
}

export function attachCampusRealism(app) {
  if (THREE.REVISION !== '187') throw new Error('Campus realism requires the bundled three.js r187.');
  const waterTrianglesCorrected = orientCampusWater(app);
  const materials = new Map();
  app.scene.traverse(object => {
    if (!object.material) return;
    for (const material of [].concat(object.material)) {
      if (material.isMeshStandardMaterial && !materials.has(material)) {
        materials.set(material, { name: object.name, material });
      }
    }
  });

  const surfaces = improveMaterials(app, materials);
  const treeVariation = varyTrees(app);
  const originalShadowType = app.renderer.shadowMap.type;
  const originalChunks = {
    lights_fragment_begin: THREE.ShaderChunk.lights_fragment_begin,
    lights_pars_begin: THREE.ShaderChunk.lights_pars_begin,
  };
  const shaderHooks = new Map();
  const state = {
    revision: THREE.REVISION,
    completedStep: 8,
    materials,
    composer: null,
    ao: null,
    configure() {
      state.disposePipeline();
      state.disposeCascades();
      state.water?.dispose();
      state.water = null;
      surfaces.configure();
      if (app.quality === 'low') return;
      state.configureCascades();
      const size = app.renderer.getSize(new THREE.Vector2());
      const gl = app.renderer.getContext();
      const supported = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || [];
      const budget = app.quality === 'high' ? 4 : 2;
      const samples = [...supported].filter(n => n <= budget).sort((a, b) => b - a)[0] || 0;
      const target = new THREE.WebGLRenderTarget(size.x, size.y, {
        type: THREE.HalfFloatType,
        depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType),
        samples,
      });
      state.composer = new EffectComposer(app.renderer, target);
      state.composer.addPass(new RenderPass(app.scene, app.camera));
      state.ao = new CampusAO(app, target.depthTexture);
      state.composer.addPass(state.ao);
      state.bloom = new CampusBloom(app);
      state.composer.addPass(state.bloom);
      state.grade = createColorGrade();
      state.composer.addPass(state.grade);
      // OutputPass applies the existing ACES mapping and sRGB conversion once.
      state.composer.addPass(new OutputPass());
      if (!samples) {
        state.fxaa = new ShaderPass(FXAAShader);
        state.composer.addPass(state.fxaa);
      }
      state.resize();
      if (app.quality === 'high') state.water = createPlanarWater(app);
    },
    resize() {
      if (state.csm) {
        state.csm.updateFrustums();
        state.shadowSignature = null;
      }
      if (!state.composer) return;
      const size = app.renderer.getSize(new THREE.Vector2());
      const ratio = app.renderer.getPixelRatio();
      state.composer.setPixelRatio(ratio);
      state.composer.setSize(size.x, size.y);
      state.fxaa?.uniforms.resolution.value.set(1 / (size.x * ratio), 1 / (size.y * ratio));
    },
    updateReflections() {
      const day = app.env.dayF;
      for (const { name, material } of materials.values()) {
        const water = material === app.areaBits.waterMat || name === 'stream';
        const glass = name === 'w:glass';
        if (!water && !glass) continue;
        // r187 ignores material.envMapIntensity for scene.environment. An explicit
        // map allows selective highlights without increasing diffuse ambient light.
        const needsCompile = material.envMap === null;
        material.envMap = app.scene.environment;
        material.envMapIntensity = water ? 0.012 + day * 0.05 : 0.012 + day * 0.034;
        if (needsCompile) material.needsUpdate = true;
      }
    },
    render() {
      state.updateReflections();
      state.updateNightLighting();
      state.updateHaze();
      state.updateCascades();
      const visible = app.env.sun.visible;
      // Each CSM cascade replaces the sun in its own depth range, not adds to it.
      if (state.csm) app.env.sun.visible = false;
      try {
        state.water?.update();
        if (state.composer) state.composer.render(0.016);
        else app.renderer.render(app.scene, app.camera);
      } finally {
        app.env.sun.visible = visible;
      }
    },
    configureCascades() {
      const high = app.quality === 'high';
      const csm = state.csm = new CSM({
        camera: app.camera, parent: app.scene, cascades: high ? 3 : 2,
        maxFar: high ? 1800 : 1200, mode: 'practical',
        shadowMapSize: high ? 2048 : 1024, shadowBias: -0.000035,
        lightDirection: app.env.sunDir.clone().negate(),
        lightIntensity: app.env.sun.intensity, lightNear: 1, lightFar: 3500,
        lightMargin: 600,
      });
      csm.fade = true;
      csm.updateFrustums();
      csm.lights.forEach((light, i) => {
        light.name = `campus-sun-cascade-${i + 1}`;
        light.shadow.normalBias = 0.035 + i * 0.025;
        light.shadow.radius = 1;
      });
      for (const { material } of materials.values()) {
        const compile = material.onBeforeCompile;
        const cacheKey = material.customProgramCacheKey;
        const key = cacheKey.call(material);
        shaderHooks.set(material, { compile, cacheKey });
        csm.setupMaterial(material);
        const cascadeCompile = material.onBeforeCompile;
        material.onBeforeCompile = function (shader, renderer) {
          compile.call(this, shader, renderer);
          cascadeCompile.call(this, shader, renderer);
        };
        material.customProgramCacheKey = () => `${key}:campus-csm-${csm.cascades}`;
        material.needsUpdate = true;
      }
      app.renderer.shadowMap.type = THREE.PCFShadowMap;
      state.shadowSignature = null;
    },
    updateCascades() {
      const csm = state.csm;
      if (!csm) return;
      const projection = [app.camera.fov, app.camera.aspect, app.camera.near, app.camera.far, app.camera.zoom].join(':');
      if (projection !== state.projectionSignature) {
        state.projectionSignature = projection;
        csm.updateFrustums();
        state.shadowSignature = null;
      }
      csm.lightDirection.copy(app.env.sunDir).negate().normalize();
      const enabled = app.shadowsOn;
      for (const light of csm.lights) {
        light.color.copy(app.env.sun.color);
        light.intensity = app.env.sun.intensity;
        // Keep one logical sun even with shadows disabled. Removing castShadow
        // would make the stock CSM shader add every cascade as a separate light.
        light.castShadow = true;
        light.shadow.intensity = enabled ? 1 : 0;
      }
      app.camera.updateMatrixWorld();
      csm.update();
      const camera = app.camera;
      const signature = [camera.position.x, camera.position.y, camera.position.z,
        camera.quaternion.x * 100, camera.quaternion.y * 100, camera.quaternion.z * 100,
        ...app.env.sunDir.toArray().map(v => v * 1000), enabled,
        ...Object.values(app.layers).map(layer => layer.visible)].map(v => typeof v === 'number' ? v.toFixed(2) : v).join(':');
      if (enabled && app.env.sun.visible && signature !== state.shadowSignature) {
        state.shadowSignature = signature;
        app.renderer.shadowMap.needsUpdate = true;
      }
      if (!enabled) app.renderer.shadowMap.needsUpdate = false;
    },
    updateNightLighting() {
      const night = app.env.night;
      const enabled = app.quality !== 'low';
      for (const material of app.kitMats) material.emissiveIntensity = night * (enabled ? 4.8 : 1.35);
      app.lampBits.headMat.emissiveIntensity = night * (enabled ? 5.5 : 4);
      if (state.bloom) {
        state.bloom.enabled = night > 0.05;
        state.bloom.strength = (app.quality === 'high' ? 0.26 : 0.19) * night;
      }
    },
    updateHaze() {
      const densities = { clear: 0.0004, cloudy: 0.00055, rain: 0.0008, fog: 0.0032 };
      // Retain the existing weather/time-dependent fog color and cheap FogExp2 path.
      app.env.fog.density = (densities[app.env.weather] || densities.clear) * (0.85 + app.env.dayF * 0.15);
    },
    diagnostics() {
      return {
        composer: !!state.composer,
        ao: !!state.ao,
        aoResolution: state.ao ? [state.ao.width, state.ao.height] : null,
        depthReused: state.ao ? !state.ao._renderGBuffer : false,
        samples: state.composer?.renderTarget1.samples || 0,
        aa: state.composer ? state.fxaa ? 'FXAA' : 'MSAA' : 'original renderer',
        surfaceTextures: surfaces.textureCount,
        microDetail: app.quality !== 'low',
        bloom: !!state.bloom?.enabled,
        bloomThreshold: state.bloom?.threshold || null,
        cascades: state.csm?.cascades || 0,
        cascadeMaps: state.csm?.lights.map(light => light.shadow.map?.width || 0) || [],
        terrainShaderPreserved: !state.csm || !!state.csm.shaders.get(app.terrainBits.mat)?.uniforms.detailMap,
        treeWindPreserved: !state.csm || !!state.csm.shaders.get(app.treeBits.mat)?.uniforms.uTime,
        planar: state.water?.diagnostics() || null,
        hazeDensity: app.env.fog.density,
        treeVariation,
        colorGrade: !!state.grade?.enabled,
        outputPasses: state.composer?.passes.filter(pass => pass instanceof OutputPass).length || 0,
        waterTrianglesCorrected,
      };
    },
    disposePipeline() {
      if (state.composer) {
        for (const pass of state.composer.passes) pass.dispose?.();
        state.composer.dispose();
      }
      state.composer = state.ao = state.fxaa = state.bloom = state.grade = null;
    },
    disposeCascades() {
      if (state.csm) {
        state.csm.remove();
        for (const light of state.csm.lights) light.shadow.dispose();
        state.csm.dispose();
        for (const [material, { compile, cacheKey }] of shaderHooks) {
          material.onBeforeCompile = compile;
          material.customProgramCacheKey = cacheKey;
          material.needsUpdate = true;
        }
        shaderHooks.clear();
        Object.assign(THREE.ShaderChunk, originalChunks);
        state.csm = null;
      }
      app.renderer.shadowMap.type = originalShadowType;
    },
    dispose() {
      state.disposePipeline();
      state.disposeCascades();
      state.water?.dispose();
      surfaces.dispose();
    },
  };
  for (const method of ['applyQuality', 'resize']) {
    const previous = app[method];
    app[method] = function (...args) {
      const result = previous.apply(this, args);
      if (method === 'applyQuality') state.configure();
      else state.resize();
      return result;
    };
  }
  const previousDispose = app.dispose;
  app.dispose = function (...args) {
    state.dispose();
    return previousDispose.apply(this, args);
  };
  state.updateReflections();
  state.configure();
  state.updateHaze();
  state.updateNightLighting();
  return state;
}