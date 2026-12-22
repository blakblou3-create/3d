import * as THREE from 'three';

export interface MaterialLibrary {
  extWall: THREE.MeshStandardMaterial;
  intWall: THREE.MeshStandardMaterial;
  wallTrim: THREE.MeshStandardMaterial;
  tileFloor: THREE.MeshStandardMaterial;
  parquetFloor: THREE.MeshStandardMaterial;
  mosaicFloor: THREE.MeshStandardMaterial;
  concreteFloor: THREE.MeshStandardMaterial;
  deckWood: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  gravel: THREE.MeshStandardMaterial;
  roofTile: THREE.MeshStandardMaterial;
  roofSoffit: THREE.MeshStandardMaterial;
  windowFrame: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  doorWood: THREE.MeshStandardMaterial;
  doorFront: THREE.MeshStandardMaterial;
  garageDoor: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  matteBlack: THREE.MeshStandardMaterial;
  oakWood: THREE.MeshStandardMaterial;
  walnutWood: THREE.MeshStandardMaterial;
  ceramicWhite: THREE.MeshStandardMaterial;
  sofaFabric: THREE.MeshStandardMaterial;
  cushionFabric: THREE.MeshStandardMaterial;
  bedLinen: THREE.MeshStandardMaterial;
  duvetFabric: THREE.MeshStandardMaterial;
  kitchenFront: THREE.MeshStandardMaterial;
  countertop: THREE.MeshStandardMaterial;
  rugFabric: THREE.MeshStandardMaterial;
  lampEmissive: THREE.MeshStandardMaterial;
  fireEmissive: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function createParquetTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#c89d6c';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  const plankW = 256;
  const tones = ['#c99e6e', '#be9261', '#d1a778', '#b78a59', '#c49766'];

  for (let row = 0; row < 512 / plankH; row++) {
    const offset = (row % 2) * (plankW / 2);
    for (let col = -1; col <= 512 / plankW; col++) {
      const x = col * plankW + offset;
      const y = row * plankH;
      const tone = tones[(row * 3 + col + 4) % tones.length];
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, plankW, plankH);

      // Subtle wood grain lines
      ctx.strokeStyle = 'rgba(90, 55, 25, 0.12)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 6; g++) {
        const gy = y + 6 + g * 9 + ((row + g) % 3);
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + 80, gy + 2, x + 170, gy - 2, x + plankW, gy);
        ctx.stroke();
      }

      // Plank bevel seam
      ctx.strokeStyle = 'rgba(72, 46, 22, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, plankW, plankH);
    }
  }
  return configureTexture(canvas, 3.5, 3.5, maxAniso, true);
}

function createTileTexture(maxAniso: number, baseHex: string, groutHex: string, grid = 4, repeat = 4): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const step = 512 / grid;
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const shade = ((r * 7 + c * 13) % 9) - 4;
      ctx.fillStyle = `rgba(${shade > 0 ? 255 : 0}, ${shade > 0 ? 255 : 0}, ${shade > 0 ? 255 : 0}, ${Math.abs(shade) * 0.012})`;
      ctx.fillRect(c * step, r * step, step, step);
    }
  }

  // Subtle mineral speckles
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,55,48,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = groutHex;
  ctx.lineWidth = 3;
  for (let i = 0; i <= grid; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  return configureTexture(canvas, repeat, repeat, maxAniso, true);
}

function createStuccoTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#ede8de';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(140,130,115,0.10)';
    ctx.fillRect(x, y, 2, 2);
  }
  return configureTexture(canvas, 4, 2, maxAniso, true);
}

function createConcreteTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#bab7b0';
  ctx.fillRect(0, 0, 512, 512);

  // Soft troweled mineral clouds
  for (let i = 0; i < 48; i++) {
    const x = (i * 97) % 512;
    const y = (i * 173) % 512;
    const rad = 36 + ((i * 29) % 58);
    const g = ctx.createRadialGradient(x, y, 4, x, y, rad);
    const light = i % 2 === 0;
    g.addColorStop(0, light ? 'rgba(232,229,222,0.16)' : 'rgba(130,127,120,0.14)');
    g.addColorStop(1, 'rgba(186,183,176,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Fine mineral aggregate speckles
  for (let i = 0; i < 3200; i++) {
    const x = (i * 61) % 512;
    const y = (i * 113) % 512;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(72,70,66,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle architectural expansion joints (large-format raw concrete slabs)
  ctx.strokeStyle = 'rgba(115,112,106,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  return configureTexture(canvas, 3.2, 3.2, maxAniso, true);
}

function createLightPineTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#dec299';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 64; i++) {
    const y = i * 8;
    const alpha = 0.04 + ((i * 17) % 10) * 0.008;
    ctx.fillStyle = i % 2 === 0 ? `rgba(178,142,95,${alpha})` : `rgba(248,236,216,${alpha})`;
    ctx.fillRect(0, y, 512, 4 + (i % 3));
  }

  ctx.strokeStyle = 'rgba(162,126,82,0.18)';
  ctx.lineWidth = 1.2;
  for (let g = 0; g < 26; g++) {
    const gy = g * 20 + 6;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.bezierCurveTo(150, gy + ((g % 3) - 1) * 4, 340, gy - ((g % 3) - 1) * 3, 512, gy);
    ctx.stroke();
  }
  return configureTexture(canvas, 1.5, 1.5, maxAniso, true);
}

function createLinenTexture(maxAniso: number, baseHex: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(180,173,160,0.09)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, y, 256, 1.5);
  }
  for (let x = 0; x < 256; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(175,168,155,0.07)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, 0, 1.5, 256);
  }
  return configureTexture(canvas, 4, 4, maxAniso, true);
}

function createRoofTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#4e5256';
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = 72 + ((r * 7 + c * 5) % 14);
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 4})`;
      ctx.fillRect(c * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
    }
  }
  return configureTexture(canvas, 8, 5, maxAniso, true);
}

function createDeckTexture(maxAniso: number): THREE.CanvasTexture {
  // Architectural raw concrete terrace slabs
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#c4c1b9';
  ctx.fillRect(0, 0, 512, 512);
  const grid = 4;
  const step = 512 / grid;
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const v = 190 + ((r * 7 + c * 11) % 14);
      ctx.fillStyle = `rgb(${v}, ${v - 2}, ${v - 8})`;
      ctx.fillRect(c * step + 2, r * step + 2, step - 4, step - 4);
    }
  }
  for (let i = 0; i < 1800; i++) {
    const x = (i * 83) % 512;
    const y = (i * 131) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(90,88,82,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = 'rgba(110,108,102,0.38)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= grid; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  return configureTexture(canvas, 2, 2, maxAniso, true);
}

function createGrassTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#607c49';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3500; i++) {
    const x = (i * 79) % 256;
    const y = (i * 149) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 165, 88, 0.22)' : 'rgba(58, 82, 42, 0.22)';
    ctx.fillRect(x, y, 2, 3);
  }
  return configureTexture(canvas, 14, 14, maxAniso, true);
}

export function createMaterialLibrary(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean): MaterialLibrary {
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const parquetTex = track(createParquetTexture(maxAniso));
  const tileTex = track(createTileTexture(maxAniso, '#dddad3', '#bab6ae', 4, 6));
  const mosaicTex = track(createTileTexture(maxAniso, '#9e9c96', '#7d7b76', 8, 3));
  const stuccoTex = track(createStuccoTexture(maxAniso));
  const concreteTex = track(createConcreteTexture(maxAniso));
  const pineTex = track(createLightPineTexture(maxAniso));
  const linenWhiteTex = track(createLinenTexture(maxAniso, '#f4f1eb'));
  const linenSoftTex = track(createLinenTexture(maxAniso, '#e8e3da'));
  const roofTex = track(createRoofTexture(maxAniso));
  const deckTex = track(createDeckTexture(maxAniso));
  const grassTex = track(createGrassTexture(maxAniso));

  const materials: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const extWall = reg(
    new THREE.MeshStandardMaterial({
      map: stuccoTex,
      color: 0xf1efe9,
      roughness: 0.9,
      metalness: 0.01,
    })
  );

  const intWall = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf6f4ef,
      roughness: 0.88,
      metalness: 0.0,
    })
  );

  const wallTrim = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe7e3db,
      roughness: 0.72,
      metalness: 0.02,
    })
  );

  const tileFloor = reg(
    new THREE.MeshStandardMaterial({
      map: tileTex,
      roughness: 0.42,
      metalness: 0.05,
    })
  );

  const parquetFloor = reg(
    new THREE.MeshStandardMaterial({
      map: parquetTex,
      roughness: 0.55,
      metalness: 0.04,
    })
  );

  const mosaicFloor = reg(
    new THREE.MeshStandardMaterial({
      map: mosaicTex,
      roughness: 0.5,
      metalness: 0.06,
    })
  );

  const concreteFloor = reg(
    new THREE.MeshStandardMaterial({
      map: concreteTex,
      roughness: 0.84,
      metalness: 0.03,
    })
  );

  const deckWood = reg(
    new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.88,
      metalness: 0.02,
    })
  );

  const grass = reg(
    new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.94,
      metalness: 0.0,
    })
  );

  const gravel = reg(
    new THREE.MeshStandardMaterial({
      color: 0xb7b1a6,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const roofTile = reg(
    new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.72,
      metalness: 0.08,
    })
  );

  const roofSoffit = reg(
    new THREE.MeshStandardMaterial({
      color: 0xeae5dc,
      roughness: 0.8,
      metalness: 0.02,
    })
  );

  const windowFrame = reg(
    new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.36,
      metalness: 0.65,
    })
  );

  const glass = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0xd9eef7,
      roughness: 0.06,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: isSoftwareGl ? 0.32 : 0.95,
      ior: 1.5,
      thickness: 0.08,
      depthWrite: false,
    })
  );

  const doorWood = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf3f0ea,
      roughness: 0.56,
      metalness: 0.02,
    })
  );

  const doorFront = reg(
    new THREE.MeshStandardMaterial({
      map: pineTex,
      color: 0xdcc096,
      roughness: 0.58,
      metalness: 0.02,
    })
  );

  const garageDoor = reg(
    new THREE.MeshStandardMaterial({
      color: 0x626569,
      roughness: 0.52,
      metalness: 0.25,
    })
  );

  const chrome = reg(
    new THREE.MeshStandardMaterial({
      color: 0xd5d8db,
      roughness: 0.22,
      metalness: 0.88,
    })
  );

  const matteBlack = reg(
    new THREE.MeshStandardMaterial({
      color: 0x3b3d40,
      roughness: 0.55,
      metalness: 0.28,
    })
  );

  // Light Nordic pine (primary wood)
  const oakWood = reg(
    new THREE.MeshStandardMaterial({
      map: pineTex,
      color: 0xe3cba6,
      roughness: 0.62,
      metalness: 0.02,
    })
  );

  // Warm pale pine trim (secondary wood accent)
  const walnutWood = reg(
    new THREE.MeshStandardMaterial({
      map: pineTex,
      color: 0xcfb288,
      roughness: 0.6,
      metalness: 0.02,
    })
  );

  const ceramicWhite = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf8f6f2,
      roughness: 0.2,
      metalness: 0.04,
    })
  );

  // White linen upholstery (sofa, dining chairs, desk chairs, outdoor cushions)
  const sofaFabric = reg(
    new THREE.MeshStandardMaterial({
      map: linenWhiteTex,
      color: 0xf5f2ec,
      roughness: 0.92,
      metalness: 0.0,
    })
  );

  // Soft flax / warm white linen accents (throws, cushions, armchair)
  const cushionFabric = reg(
    new THREE.MeshStandardMaterial({
      map: linenSoftTex,
      color: 0xe9e4da,
      roughness: 0.9,
      metalness: 0.0,
    })
  );

  // Crisp white bed linen
  const bedLinen = reg(
    new THREE.MeshStandardMaterial({
      map: linenWhiteTex,
      color: 0xf9f7f3,
      roughness: 0.88,
      metalness: 0.0,
    })
  );

  // Soft natural ivory-oat linen duvet
  const duvetFabric = reg(
    new THREE.MeshStandardMaterial({
      map: linenSoftTex,
      color: 0xede8df,
      roughness: 0.92,
      metalness: 0.0,
    })
  );

  // Matte chalk-white linen kitchen cabinet fronts
  const kitchenFront = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf2efe8,
      roughness: 0.52,
      metalness: 0.02,
    })
  );

  // Honed raw concrete countertop & island base
  const countertop = reg(
    new THREE.MeshStandardMaterial({
      map: concreteTex,
      color: 0xaaa79f,
      roughness: 0.72,
      metalness: 0.04,
    })
  );

  // Textured white/ecru woven linen rug
  const rugFabric = reg(
    new THREE.MeshStandardMaterial({
      map: linenSoftTex,
      color: 0xebe6dd,
      roughness: 0.96,
      metalness: 0.0,
    })
  );

  const lampEmissive = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf9f5ed,
      emissive: 0xffe6bd,
      emissiveIntensity: 0.3,
      roughness: 0.55,
    })
  );

  const fireEmissive = reg(
    new THREE.MeshStandardMaterial({
      color: 0xff8a2b,
      emissive: 0xff5500,
      emissiveIntensity: 0.85,
      roughness: 0.4,
    })
  );

  const foliage = reg(
    new THREE.MeshStandardMaterial({
      color: 0x6f8464,
      roughness: 0.88,
      metalness: 0.0,
    })
  );

  const bark = reg(
    new THREE.MeshStandardMaterial({
      color: 0x5c4433,
      roughness: 0.92,
      metalness: 0.0,
    })
  );

  return {
    extWall,
    intWall,
    wallTrim,
    tileFloor,
    parquetFloor,
    mosaicFloor,
    concreteFloor,
    deckWood,
    grass,
    gravel,
    roofTile,
    roofSoffit,
    windowFrame,
    glass,
    doorWood,
    doorFront,
    garageDoor,
    chrome,
    matteBlack,
    oakWood,
    walnutWood,
    ceramicWhite,
    sofaFabric,
    cushionFabric,
    bedLinen,
    duvetFabric,
    kitchenFront,
    countertop,
    rugFabric,
    lampEmissive,
    fireEmissive,
    foliage,
    bark,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
