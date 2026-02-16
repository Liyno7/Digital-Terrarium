let plants = [];
let nutrients = [];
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
};

const MAX_PLANTS = 26;
const L_SYSTEM_RULE = "FF-[-F+F+F]+[+F-F-F]";
const AXIOM = "F";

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
  noStroke();
  fill(6, 14, 10, 26);
  rect(0, 0, width, height);

  updateNutrients();

  for (const plant of plants) {
    plant.update();
    plant.render();
  }

  maybeSpread();
  renderNutrients();
}

function mousePressed() {
  nutrients.push({
    x: mouseX,
    y: mouseY,
    strength: 1.0,
    radius: random(120, 220),
  });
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
      statusEl.textContent = `定位成功，正在获取天气…`;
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
}

function spawnPlant(x, y) {
  const iterations = floor(random(3, 5));
  const angle = radians(random(18, 28));
  const step = random(4.5, 6.5);
  const sentence = generateLSystem(iterations);
  const segments = buildSegments(sentence, angle, step);
  return new Plant(x, y, segments, angle, step);
}

function generateLSystem(iterations) {
  let sentence = AXIOM;
  for (let i = 0; i < iterations; i += 1) {
    let next = "";
    for (const ch of sentence) {
      next += ch === "F" ? L_SYSTEM_RULE : ch;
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
      segments.push({ x1: x, y1: y, x2, y2, depth: stack.length });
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
  return segments;
}

class Plant {
  constructor(x, y, segments) {
    this.x = x;
    this.y = y;
    this.segments = segments;
    this.progress = 0;
    this.baseGrowth = random(0.15, 0.35);
    this.jitter = random(0.3, 1);
    this.tint = random(0.85, 1.1);
  }

  update() {
    let boost = 0;
    for (const n of nutrients) {
      const d = dist(this.x, this.y, n.x, n.y);
      if (d < n.radius) {
        boost += (1 - d / n.radius) * n.strength;
      }
    }
    this.progress += this.baseGrowth + boost * 0.6;
    this.progress = min(this.progress, this.segments.length);
  }

  render() {
    push();
    translate(this.x, this.y);
    strokeWeight(1.1);

    const maxIndex = floor(this.progress);
    for (let i = 0; i < maxIndex; i += 1) {
      const seg = this.segments[i];
      const depthFactor = 1 - seg.depth * 0.12;
      const sway = sin(frameCount * 0.01 + i * 0.02) * this.jitter;

      const stem = palette.stem;
      const leaf = palette.leaf;
      const r = lerp(stem[0], leaf[0], 0.2 + seg.depth * 0.08) * this.tint;
      const g = lerp(stem[1], leaf[1], 0.3 + seg.depth * 0.1) * this.tint;
      const b = lerp(stem[2], leaf[2], 0.4 + seg.depth * 0.12) * this.tint;

      stroke(r, g, b, 200 * depthFactor);
      line(seg.x1 + sway, seg.y1, seg.x2 + sway, seg.y2);

      if (i % 7 === 0 && seg.depth > 1) {
        noStroke();
        fill(palette.glow[0], palette.glow[1], palette.glow[2], 80);
        ellipse(seg.x2 + sway, seg.y2, 4 + seg.depth * 0.8);
      }
    }
    pop();
  }
}

function updateNutrients() {
  for (const n of nutrients) {
    n.strength *= 0.985;
  }
  nutrients = nutrients.filter((n) => n.strength > 0.08);
}

function renderNutrients() {
  noStroke();
  for (const n of nutrients) {
    const alpha = 120 * n.strength;
    fill(palette.glow[0], palette.glow[1], palette.glow[2], alpha);
    ellipse(n.x, n.y, n.radius * 0.35);
  }
}

function maybeSpread() {
  if (plants.length >= MAX_PLANTS) return;
  if (frameCount % 180 !== 0) return;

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
  } else if (random() < 0.35) {
    plants.push(spawnPlant(random(width), random(height * 0.6, height * 0.95)));
  }
}

function mapValue(v, inMin, inMax, outMin, outMax) {
  return outMin + ((v - inMin) / (inMax - inMin)) * (outMax - outMin);
}

function clamp(v, minV, maxV) {
  return Math.min(Math.max(v, minV), maxV);
}
