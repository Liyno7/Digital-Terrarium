let plants = [];
let nutrients = [];
let mist = [];
let rain = [];
let atmosphere = {
  wind: 0.3,
  humidity: 0.2,
  cloud: 0.3,
  rain: 0,
  temp: 0.5,
};

let weather = {
  ready: false,
  temp: 20,
  precipitation: 0,
  cloud: 30,
  code: 0,
  wind: 5,
  lat: null,
  lon: null,
};

let palette = {
  stem: [120, 180, 140],
  leaf: [110, 200, 140],
  glow: [180, 220, 200],
  sky: [12, 26, 18],
};

const MAX_PLANTS = 28;
const MAX_NUTRIENTS = 26;
const AXIOM = "F";
const SPECIES = [
  {
    name: "fern",
    rule: "FF-[-F+F+F]+[+F-F-F]",
    angle: [16, 26],
    step: [4.3, 6.0],
    leaf: "soft",
  },
  {
    name: "spruce",
    rule: "F[+F]F[-F]F",
    angle: [10, 18],
    step: [4.0, 5.6],
    leaf: "needle",
  },
  {
    name: "vine",
    rule: "F-[[F]+F]+F[+FF]-F",
    angle: [20, 30],
    step: [3.8, 5.2],
    leaf: "round",
  },
];

function setup() {
  createCanvas(windowWidth, windowHeight);
  angleMode(RADIANS);
  background(7, 16, 12);

  for (let i = 0; i < 8; i += 1) {
    plants.push(spawnPlant(random(width), random(height * 0.55, height * 0.95)));
  }

  requestLocation();
}

function draw() {
  drawBackdrop();
  updateNutrients();
  updateAtmosphere();

  for (const plant of plants) {
    plant.update();
    plant.render();
  }

  maybeSpread();
  renderNutrients();
  renderAtmosphere();
  renderGroundGlow();
}

function mousePressed() {
  sprinkleNutrient(mouseX, mouseY, 1.0, random(140, 240));
}

function mouseDragged() {
  if (mouseButton !== LEFT) return;
  sprinkleNutrient(mouseX, mouseY, 0.35, random(90, 150));
}

function doubleClicked() {
  plants.push(spawnPlant(mouseX, mouseY));
  return false;
}

function touchMoved() {
  if (touches.length > 0) {
    sprinkleNutrient(touches[0].x, touches[0].y, 0.35, random(90, 150));
  }
  return false;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  background(7, 16, 12);
}

function requestLocation() {
  const statusEl = document.getElementById("status");
  if (!navigator.geolocation) {
    statusEl.textContent = "浏览器不支持定位，将使用默认配色。";
    applyWeatherToPalette();
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      weather.lat = pos.coords.latitude;
      weather.lon = pos.coords.longitude;
      statusEl.textContent = "定位成功，正在获取天气…";
      fetchWeather(weather.lat, weather.lon);
    },
    () => {
      statusEl.textContent = "定位被拒绝，将使用默认配色。";
      applyWeatherToPalette();
    },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
  );
}

function fetchWeather(lat, lon) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat.toFixed(3));
  url.searchParams.set("longitude", lon.toFixed(3));
  url.searchParams.set(
    "current",
    "temperature_2m,precipitation,cloud_cover,weather_code,wind_speed_10m"
  );
  url.searchParams.set("timezone", "auto");

  fetch(url)
    .then((res) => res.json())
    .then((data) => {
      if (!data.current) {
        throw new Error("Missing current data");
      }
      weather.ready = true;
      weather.temp = data.current.temperature_2m ?? 20;
      weather.precipitation = data.current.precipitation ?? 0;
      weather.cloud = data.current.cloud_cover ?? 30;
      weather.code = data.current.weather_code ?? 0;
      weather.wind = data.current.wind_speed_10m ?? 5;

      applyWeatherToPalette();

      const statusEl = document.getElementById("status");
      statusEl.textContent = `实时天气已加载：${weather.temp.toFixed(1)}°C · 云量 ${Math.round(
        weather.cloud
      )}% · 降水 ${weather.precipitation.toFixed(1)}mm`;
    })
    .catch(() => {
      const statusEl = document.getElementById("status");
      statusEl.textContent = "天气获取失败，将使用默认配色。";
      applyWeatherToPalette();
    });
}

function applyWeatherToPalette() {
  const t = clamp(mapValue(weather.temp, -5, 35, 0, 1), 0, 1);
  const c = clamp(weather.cloud / 100, 0, 1);
  const p = clamp(mapValue(weather.precipitation, 0, 8, 0, 1), 0, 1);
  const w = clamp(mapValue(weather.wind, 0, 12, 0, 1), 0, 1);

  const hue = lerp(90, 150, 1 - t);
  const sat = lerp(120, 200, 0.3 + 0.7 * (1 - c));
  const lum = lerp(90, 200, 0.2 + 0.8 * (1 - p));

  palette.stem = [hue * 0.9, sat * 0.6, lum * 0.7];
  palette.leaf = [hue, sat, lum];
  palette.glow = [
    lerp(140, 210, 1 - c),
    lerp(160, 220, t),
    lerp(160, 240, 1 - p),
  ];
  palette.sky = [lerp(6, 22, 1 - c), lerp(16, 32, 1 - p), lerp(10, 26, t)];

  atmosphere.wind = 0.25 + w * 0.9;
  atmosphere.humidity = p;
  atmosphere.cloud = c;
  atmosphere.rain = p;
  atmosphere.temp = t;
}

function spawnPlant(x, y) {
  const species = random(SPECIES);
  const iterations = floor(random(3, 5));
  const angle = radians(random(species.angle[0], species.angle[1]));
  const step = random(species.step[0], species.step[1]);
  const sentence = generateLSystem(iterations, species.rule);
  const segments = buildSegments(sentence, angle, step);
  return new Plant(x, y, segments, species);
}

function generateLSystem(iterations, rule) {
  let sentence = AXIOM;
  for (let i = 0; i < iterations; i += 1) {
    let next = "";
    for (const ch of sentence) {
      next += ch === "F" ? rule : ch;
    }
    sentence = next;
  }
  return sentence;
}

function buildSegments(sentence, angle, step) {
  const stack = [];
  let x = 0;
  let y = 0;
  let heading = -HALF_PI;
  const segments = [];

  for (const ch of sentence) {
    if (ch === "F") {
      const x2 = x + cos(heading) * step;
      const y2 = y + sin(heading) * step;
      segments.push({ x1: x, y1: y, x2, y2, depth: stack.length, tip: false });
      x = x2;
      y = y2;
    } else if (ch === "+") {
      heading += angle;
    } else if (ch === "-") {
      heading -= angle;
    } else if (ch === "[") {
      stack.push({ x, y, heading });
    } else if (ch === "]") {
      const state = stack.pop();
      if (state) {
        x = state.x;
        y = state.y;
        heading = state.heading;
      }
    }
  }

  const startKeys = new Set();
  for (const seg of segments) {
    startKeys.add(pointKey(seg.x1, seg.y1));
  }
  for (const seg of segments) {
    seg.tip = !startKeys.has(pointKey(seg.x2, seg.y2));
  }

  return segments;
}

class Plant {
  constructor(x, y, segments, species) {
    this.x = x;
    this.y = y;
    this.segments = segments;
    this.species = species;
    this.progress = 0;
    this.baseGrowth = random(0.12, 0.32);
    this.jitter = random(0.3, 1);
    this.tint = random(0.85, 1.1);
    this.phase = random(TWO_PI);
    this.seed = random(1000);
  }

  update() {
    let boost = 0;
    for (const n of nutrients) {
      const d = dist(this.x, this.y, n.x, n.y);
      if (d < n.radius) {
        boost += (1 - d / n.radius) * n.strength;
      }
    }

    const growthFactor = getGrowthFactor();
    const ease = 0.35 + 0.65 * (1 - this.progress / this.segments.length);
    this.progress += (this.baseGrowth + boost * 0.8) * growthFactor * ease;
    this.progress = min(this.progress, this.segments.length);
  }

  render() {
    push();
    translate(this.x, this.y);

    const maxIndex = floor(this.progress);
    for (let i = 0; i < maxIndex; i += 1) {
      const seg = this.segments[i];
      const depthFactor = clamp(1 - seg.depth * 0.12, 0.2, 1);
      const sway =
        sin(frameCount * 0.01 + i * 0.02 + this.phase) * this.jitter +
        noise(this.seed + i * 0.03, frameCount * 0.003) * 2.2 * atmosphere.wind;

      const stem = palette.stem;
      const leaf = palette.leaf;
      const mix = 0.2 + seg.depth * 0.08;
      const r = lerp(stem[0], leaf[0], mix) * this.tint;
      const g = lerp(stem[1], leaf[1], 0.3 + seg.depth * 0.1) * this.tint;
      const b = lerp(stem[2], leaf[2], 0.4 + seg.depth * 0.12) * this.tint;

      const widthBase = this.species.leaf === "needle" ? 1.6 : 2.2;
      const width = clamp(widthBase - seg.depth * 0.35, 0.45, widthBase);
      strokeWeight(width);
      stroke(r, g, b, 210 * depthFactor);
      line(seg.x1 + sway, seg.y1, seg.x2 + sway, seg.y2);

      if (seg.tip && i % 3 === 0) {
        const leafSize = 3.2 + seg.depth * 1.1;
        noStroke();
        fill(palette.leaf[0], palette.leaf[1], palette.leaf[2], 130);
        if (this.species.leaf === "needle") {
          ellipse(seg.x2 + sway, seg.y2, leafSize * 0.6, leafSize * 1.8);
        } else if (this.species.leaf === "round") {
          ellipse(seg.x2 + sway, seg.y2, leafSize * 1.4, leafSize * 1.1);
        } else {
          ellipse(seg.x2 + sway, seg.y2, leafSize * 1.2, leafSize);
        }
      }

      if (i % 8 === 0 && seg.depth > 1) {
        noStroke();
        fill(palette.glow[0], palette.glow[1], palette.glow[2], 90);
        ellipse(seg.x2 + sway, seg.y2, 4 + seg.depth * 0.9);
      }
    }
    pop();
  }

  getActiveTip() {
    const idx = max(0, floor(this.progress) - 1);
    const seg = this.segments[idx];
    if (!seg) return { x: this.x, y: this.y };
    return { x: this.x + seg.x2, y: this.y + seg.y2 };
  }
}

function updateNutrients() {
  for (const n of nutrients) {
    n.strength *= 0.985;
    n.radius *= 0.997;
  }
  nutrients = nutrients.filter((n) => n.strength > 0.08 && n.radius > 40);
}

function renderNutrients() {
  noStroke();
  for (const n of nutrients) {
    const alpha = 140 * n.strength;
    fill(palette.glow[0], palette.glow[1], palette.glow[2], alpha);
    ellipse(n.x, n.y, n.radius * 0.35);
  }
}

function maybeSpread() {
  if (plants.length >= MAX_PLANTS) return;
  if (frameCount % 160 !== 0) return;

  let target = null;
  let best = 0;
  for (const n of nutrients) {
    if (n.strength > best) {
      best = n.strength;
      target = n;
    }
  }

  if (target && best > 0.25) {
    const offset = p5.Vector.random2D().mult(random(40, 120));
    plants.push(spawnPlant(target.x + offset.x, target.y + offset.y));
    return;
  }

  if (random() < 0.35 && plants.length > 0) {
    const anchor = random(plants);
    const tip = anchor.getActiveTip();
    const offset = p5.Vector.random2D().mult(random(40, 110));
    plants.push(spawnPlant(tip.x + offset.x, tip.y + offset.y));
  } else if (random() < 0.2) {
    plants.push(spawnPlant(random(width), random(height * 0.6, height * 0.95)));
  }
}

function sprinkleNutrient(x, y, strength, radius) {
  nutrients.push({ x, y, strength, radius });
  if (nutrients.length > MAX_NUTRIENTS) {
    nutrients.shift();
  }
}

function updateAtmosphere() {
  const targetMist = floor(8 + atmosphere.cloud * 18);
  if (mist.length < targetMist) {
    mist.push(createMistBlob());
  } else if (mist.length > targetMist && random() < 0.03) {
    mist.shift();
  }

  for (const m of mist) {
    m.x += m.vx;
    m.y += m.vy;
    m.alpha *= 0.999;
    if (m.x - m.r > width) m.x = -m.r;
    if (m.x + m.r < 0) m.x = width + m.r;
  }

  if (atmosphere.rain > 0.15 && random() < atmosphere.rain * 0.6) {
    rain.push(createRaindrop());
  }

  for (const r of rain) {
    r.x += r.vx;
    r.y += r.vy;
    r.alpha *= 0.98;
  }
  rain = rain.filter((r) => r.y < height + 50 && r.alpha > 0.1);
}

function renderAtmosphere() {
  noStroke();
  for (const m of mist) {
    fill(
      palette.sky[0] + 12,
      palette.sky[1] + 16,
      palette.sky[2] + 12,
      m.alpha
    );
    ellipse(m.x, m.y, m.r * 2.4, m.r * 1.5);
  }

  if (rain.length > 0) {
    stroke(180, 210, 220, 80 + atmosphere.rain * 80);
    for (const r of rain) {
      strokeWeight(r.w);
      line(r.x, r.y, r.x + r.vx * 2, r.y + r.len);
    }
  }
}

function renderGroundGlow() {
  const glowStrength = 0.08 + atmosphere.humidity * 0.2;
  noStroke();
  for (let i = 0; i < 4; i += 1) {
    const y = height - i * 40;
    fill(palette.glow[0], palette.glow[1], palette.glow[2], 80 * glowStrength);
    rect(0, y, width, 40);
  }
}

function drawBackdrop() {
  const fade = lerp(22, 48, atmosphere.cloud);
  background(palette.sky[0], palette.sky[1], palette.sky[2], fade);

  if (frameCount % 30 === 0) {
    const blobCount = 3 + floor(atmosphere.cloud * 3);
    for (let i = 0; i < blobCount; i += 1) {
      fill(
        palette.sky[0],
        palette.sky[1],
        palette.sky[2],
        10 + atmosphere.cloud * 18
      );
      const size = random(180, 360);
      ellipse(random(width), random(height * 0.4), size * 1.2, size);
    }
  }
}

function createMistBlob() {
  return {
    x: random(width),
    y: random(height * 0.1, height * 0.6),
    r: random(90, 200),
    alpha: random(12, 30),
    vx: random(0.05, 0.15) + atmosphere.wind * 0.4,
    vy: random(-0.02, 0.05),
  };
}

function createRaindrop() {
  return {
    x: random(width),
    y: random(-100, -20),
    len: random(12, 22),
    vx: -1.2 * atmosphere.wind,
    vy: random(6, 10) + atmosphere.rain * 6,
    w: random(0.6, 1.2),
    alpha: 1,
  };
}

function getGrowthFactor() {
  const tempFactor = 0.6 + atmosphere.temp * 0.7;
  const humidityBoost = 0.7 + atmosphere.humidity * 0.8;
  return tempFactor * humidityBoost;
}

function pointKey(x, y) {
  return `${x.toFixed(1)},${y.toFixed(1)}`;
}

function mapValue(v, inMin, inMax, outMin, outMax) {
  return outMin + ((v - inMin) / (inMax - inMin)) * (outMax - outMin);
}

function clamp(v, minV, maxV) {
  return Math.min(Math.max(v, minV), maxV);
}
