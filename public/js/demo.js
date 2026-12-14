import { api, setSession } from './api.js';
import { createSpaceCredentials, deriveContentKey, encryptText, encryptBytes, randomCode, b64 } from './crypto.js';
import { todayStr } from './ui.js';

const pad = (n) => String(n).padStart(2, '0');

function daysAgo(n) {
  const date = new Date();
  date.setDate(date.getDate() - n);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function yearsAgo(n) {
  const date = new Date();
  date.setFullYear(date.getFullYear() - n);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function togetherSinceDemo() {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 3);
  date.setDate(date.getDate() + 12);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function monthDay(day) {
  const now = new Date();
  const safe = Math.min(day, now.getDate());
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(safe)}`;
}

/* ---------------------------------------------------------------- 示例图片 */
function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function hill(ctx, w, h, baseY, amp, color) {
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, baseY);
  ctx.bezierCurveTo(w * 0.22, baseY - amp, w * 0.46, baseY + amp * 0.5, w * 0.62, baseY - amp * 0.2);
  ctx.bezierCurveTo(w * 0.78, baseY - amp * 0.7, w * 0.9, baseY + amp * 0.3, w, baseY - amp * 0.1);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function stars(ctx, w, h, random, count = 90) {
  for (let i = 0; i < count; i += 1) {
    const x = random() * w;
    const y = random() * h * 0.55;
    const r = random() * 1.6 + 0.4;
    ctx.globalAlpha = 0.25 + random() * 0.7;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fff8e6';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintScene(variant) {
  const w = 1200;
  const h = 900;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const random = rng(variant * 977 + 13);

  if (variant === 0) {
    // 日落山丘
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#f8d7bd');
    sky.addColorStop(0.55, '#f2ae8f');
    sky.addColorStop(1, '#d98a75');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.68, h * 0.34, 10, w * 0.68, h * 0.34, 260);
    glow.addColorStop(0, 'rgba(255,246,222,.95)');
    glow.addColorStop(0.35, 'rgba(255,231,190,.55)');
    glow.addColorStop(1, 'rgba(255,231,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(w * 0.68, h * 0.34, 84, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3d4';
    ctx.fill();
    hill(ctx, w, h, h * 0.62, 90, '#c98d74');
    hill(ctx, w, h, h * 0.72, 70, '#a76a58');
    hill(ctx, w, h, h * 0.84, 50, '#6d4840');
    for (let i = 0; i < 3; i += 1) {
      const bx = w * (0.18 + i * 0.06);
      const by = h * 0.2 + i * 16;
      ctx.strokeStyle = 'rgba(90,60,50,.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx - 8, by, 8, Math.PI * 0.15, Math.PI * 0.85);
      ctx.arc(bx + 8, by, 8, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  } else if (variant === 1) {
    // 夜晚山谷
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1d2a45');
    sky.addColorStop(0.6, '#33425f');
    sky.addColorStop(1, '#5b5a6e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    stars(ctx, w, h, random);
    ctx.beginPath();
    ctx.arc(w * 0.24, h * 0.24, 56, 0, Math.PI * 2);
    ctx.fillStyle = '#f6eed9';
    ctx.fill();
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.arc(w * 0.24, h * 0.24, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    hill(ctx, w, h, h * 0.7, 120, '#2a3348');
    hill(ctx, w, h, h * 0.82, 80, '#1c2333');
    ctx.fillStyle = '#141a26';
    for (let i = 0; i < 12; i += 1) {
      const x = random() * w;
      const th = 90 + random() * 130;
      ctx.beginPath();
      ctx.moveTo(x, h * 0.82);
      ctx.lineTo(x + 16, h * 0.82);
      ctx.lineTo(x + 8, h * 0.82 - th);
      ctx.closePath();
      ctx.fill();
    }
  } else if (variant === 2) {
    // 海边的下午
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, '#b8dfe8');
    sky.addColorStop(1, '#f7e8d4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.6);
    ctx.beginPath();
    ctx.arc(w * 0.3, h * 0.26, 62, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,250,232,.95)';
    ctx.fill();
    ctx.fillStyle = '#8dbfc7';
    ctx.fillRect(0, h * 0.6, w, h * 0.4);
    const sea = ctx.createLinearGradient(0, h * 0.6, 0, h);
    sea.addColorStop(0, '#9ecbd1');
    sea.addColorStop(1, '#5f97a3');
    ctx.fillStyle = sea;
    ctx.fillRect(0, h * 0.6, w, h * 0.4);
    for (let i = 0; i < 26; i += 1) {
      const y = h * 0.62 + random() * h * 0.34;
      const x = random() * w;
      ctx.fillStyle = `rgba(255,255,255,${0.1 + random() * 0.28})`;
      ctx.fillRect(x, y, 30 + random() * 90, 2);
    }
    ctx.fillStyle = 'rgba(255,246,225,.75)';
    for (let i = 0; i < 7; i += 1) {
      ctx.fillRect(w * 0.26 + i * 4, h * 0.62 + i * 16, 118 - i * 12, 3);
    }
    ctx.fillStyle = '#6b5a4c';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.86);
    ctx.bezierCurveTo(w * 0.3, h * 0.82, w * 0.6, h * 0.92, w, h * 0.88);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 3) {
    // 清晨的树林
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#eef3df');
    sky.addColorStop(1, '#c3d5ab');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const ray = ctx.createLinearGradient(w * 0.7, 0, w * 0.2, h);
    ray.addColorStop(0, 'rgba(255,250,220,.7)');
    ray.addColorStop(1, 'rgba(255,250,220,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(w * 0.55, 0);
    ctx.lineTo(w * 0.95, 0);
    ctx.lineTo(w * 0.45, h);
    ctx.lineTo(w * 0.05, h);
    ctx.closePath();
    ctx.fill();
    for (let layer = 0; layer < 3; layer += 1) {
      const alpha = 0.25 + layer * 0.3;
      ctx.fillStyle = `rgba(${58 + layer * 6},${84 + layer * 4},${58 + layer * 4},${alpha})`;
      for (let i = 0; i < 9 - layer * 2; i += 1) {
        const x = (i + random() * 0.6) * (w / 8);
        const base = h * (0.7 + layer * 0.12);
        const th = h * (0.34 + random() * 0.2);
        ctx.beginPath();
        ctx.moveTo(x - 22, base);
        ctx.lineTo(x + 22, base);
        ctx.lineTo(x + 6, base - th);
        ctx.lineTo(x - 6, base - th);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = '#5d7050';
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
  } else if (variant === 4) {
    // 城市黄昏
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#f6d2b4');
    sky.addColorStop(0.5, '#e6a9a6');
    sky.addColorStop(1, '#a8809a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(w * 0.2, h * 0.3, 52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,240,214,.8)';
    ctx.fill();
    for (let i = 0; i < 18; i += 1) {
      const bw = 40 + random() * 90;
      const bh = 120 + random() * 300;
      const x = i * 70 - 20;
      const y = h - bh;
      ctx.fillStyle = `rgba(${52 + random() * 14},${44 + random() * 12},${58 + random() * 16},.85)`;
      ctx.fillRect(x, y, bw, bh);
      for (let wy = y + 18; wy < h - 20; wy += 26) {
        for (let wx = x + 10; wx < x + bw - 10; wx += 20) {
          if (random() > 0.55) {
            ctx.fillStyle = 'rgba(255,214,150,.55)';
            ctx.fillRect(wx, wy, 7, 9);
          }
        }
      }
    }
    ctx.fillStyle = '#2b2530';
    ctx.fillRect(0, h * 0.92, w, h * 0.08);
  } else if (variant === 5) {
    // 春天的花田
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#f9e7c4');
    sky.addColorStop(1, '#f3d79f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(w * 0.76, h * 0.2, 70, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6df';
    ctx.fill();
    ctx.fillStyle = '#d9c184';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.bezierCurveTo(w * 0.3, h * 0.64, w * 0.7, h * 0.8, w, h * 0.7);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    const colors = ['#e8a0a0', '#f3c9a6', '#ffffff', '#d9a3c7', '#f7d98a'];
    for (let i = 0; i < 90; i += 1) {
      const x = random() * w;
      const y = h * 0.72 + random() * h * 0.28;
      const r = 4 + random() * 8;
      ctx.strokeStyle = 'rgba(120,130,80,.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y + r * 2.4);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = colors[Math.floor(random() * colors.length)];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (variant === 6) {
    // 雨天的窗
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#22303c');
    bg.addColorStop(1, '#3b4d51');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i += 1) {
      const x = w * 0.06 + random() * w * 0.88;
      const y = h * 0.08 + random() * h * 0.8;
      const r = 20 + random() * 52;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, `rgba(255,214,160,${0.1 + random() * 0.2})`);
      glow.addColorStop(1, 'rgba(255,214,160,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(16,21,25,.85)';
    ctx.lineWidth = 16;
    ctx.strokeRect(40, 40, w - 80, h - 80);
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(w / 2, 40);
    ctx.lineTo(w / 2, h - 40);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(40, h * 0.44);
    ctx.lineTo(w - 40, h * 0.44);
    ctx.stroke();
    for (let i = 0; i < 170; i += 1) {
      const x = random() * w;
      const y = random() * h;
      ctx.strokeStyle = `rgba(210,232,240,${0.06 + random() * 0.18})`;
      ctx.lineWidth = 1 + random() * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 18 + random() * 26);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(16,21,24,.92)';
    ctx.fillRect(0, h * 0.88, w, h * 0.12);
  } else if (variant === 7) {
    // 银河
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0d1730');
    sky.addColorStop(1, '#2b3354');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    stars(ctx, w, h, random, 110);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.45);
    ctx.rotate(-0.45);
    for (let i = 0; i < 1000; i += 1) {
      const x = (random() - 0.5) * w * 1.7;
      const y = (random() - 0.5) * 250 + Math.sin(x / 210) * 36;
      const r = random() * 2.1;
      ctx.globalAlpha = 0.12 + random() * 0.6;
      ctx.fillStyle = random() > 0.82 ? '#ffe9c8' : '#d3e2ff';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    hill(ctx, w, h, h * 0.78, 90, '#151d32');
    hill(ctx, w, h, h * 0.87, 60, '#0a101d');
  } else {
    // 屋里的暖灯
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2b221d');
    bg.addColorStop(1, '#4b3a30');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#16202f';
    ctx.fillRect(w * 0.6, h * 0.1, w * 0.3, h * 0.54);
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.25, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#f6ecd4';
    ctx.fill();
    const glow = ctx.createRadialGradient(w * 0.3, h * 0.42, 8, w * 0.3, h * 0.42, 330);
    glow.addColorStop(0, 'rgba(255,208,142,.92)');
    glow.addColorStop(0.35, 'rgba(255,192,120,.34)');
    glow.addColorStop(1, 'rgba(255,192,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(w * 0.3, h * 0.42, 330, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.21, h * 0.32);
    ctx.lineTo(w * 0.39, h * 0.32);
    ctx.lineTo(w * 0.34, h * 0.19);
    ctx.lineTo(w * 0.26, h * 0.19);
    ctx.closePath();
    ctx.fillStyle = '#e9bf7f';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w * 0.3, h * 0.345, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6dd';
    ctx.fill();
    ctx.fillStyle = '#1d241f';
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath();
      ctx.ellipse(w * 0.67 + i * 16, h * 0.62, 15, 46, -0.5 + i * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#3a2c24';
    ctx.fillRect(0, h * 0.8, w, h * 0.2);
  }

  // 统一的柔和暗角
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, h * 0.85);
  vignette.addColorStop(0, 'rgba(255,255,255,0)');
  vignette.addColorStop(1, 'rgba(60,40,30,.16)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return reject(new Error('paint_failed'));
      resolve({ buffer: await blob.arrayBuffer(), width: w, height: h });
    }, 'image/jpeg', 0.86);
  });
}

/* ---------------------------------------------------------------- 播种 */
export async function seedDemo() {
  const code = randomCode();
  const credentials = await createSpaceCredentials(code);
  const created = await api('/space/create', {
    method: 'POST',
    body: {
      nickname: '小满',
      emoji: '🐰',
      spaceName: '我们的小屋',
      togetherSince: togetherSinceDemo(),
      codeHash: credentials.codeHash,
      keyWrap: credentials.keyWrap
    }
  });
  setSession({
    token: created.token,
    memberId: created.memberId,
    spaceId: created.space.id,
    name: '小满',
    emoji: '🐰',
    code,
    secret: b64(credentials.secret)
  });

  const joined = await api('/space/join', {
    method: 'POST',
    body: { code, nickname: '阿林', emoji: '🐻' }
  });
  const key = await deriveContentKey(credentials.secret);

  const me = created.memberId;
  const ta = joined.memberId;
  const tokens = { me: created.token, ta: joined.token };

  const uploadArt = async (token, variant) => {
    const art = await paintScene(variant);
    const encrypted = await encryptBytes(key, art.buffer);
    const result = await api('/media', {
      method: 'POST',
      token,
      body: { data: b64(encrypted), w: art.width, h: art.height }
    });
    return result.id;
  };

  const addEntry = async (token, data) => {
    const payload = await encryptText(key, JSON.stringify({
      title: data.title || '',
      body: data.body || '',
      location: data.location || ''
    }));
    const media = [];
    for (const variant of data.art || []) media.push(await uploadArt(token, variant));
    await api('/entries', {
      method: 'POST',
      token,
      body: { payload, date: data.date, mood: data.mood || 'calm', weather: data.weather || '', media }
    });
  };

  const addTodo = async (token, title, { assignee = 'both', due = null, done = false } = {}) => {
    const payload = await encryptText(key, JSON.stringify({ title }));
    const result = await api('/todos', {
      method: 'POST',
      token,
      body: { payload, assignee, due }
    });
    if (done) await api(`/todos/${result.todo.id}`, { method: 'PATCH', token, body: { done: true } });
  };

  const addWish = async (token, title, note, emoji, done = false) => {
    const payload = await encryptText(key, JSON.stringify({ title, note }));
    const result = await api('/wishes', { method: 'POST', token, body: { payload, emoji } });
    if (done) await api(`/wishes/${result.wish.id}`, { method: 'PATCH', token, body: { status: 'done' } });
  };

  const addLedger = async (token, amount, category, note, payerId, date) => {
    const payload = await encryptText(key, JSON.stringify({ note }));
    await api('/ledger', { method: 'POST', token, body: { amount, category, payload, payerId, date } });
  };

  await addEntry(tokens.me, {
    date: daysAgo(0),
    title: '把阳台的灯换成暖黄的了',
    body: '你说晚上回家的时候，抬头看到这盏灯，就知道有人在等你。\n今天终于换好了。暖黄色的，像一小块月亮。',
    mood: 'calm',
    weather: 'wind',
    location: '家',
    art: [8]
  });
  await addEntry(tokens.ta, {
    date: daysAgo(0),
    body: '路过楼下那家面包店，买了你上次说想吃的咸蛋黄可颂。\n放桌上了，记得趁热。',
    mood: 'love',
    weather: 'sunny',
    art: []
  });
  await addEntry(tokens.ta, {
    date: daysAgo(1),
    title: '周末的小计划',
    body: '周六上午去看那个摄影展，下午去江边骑车。\n晚上回家煮火锅，我负责洗菜。',
    mood: 'excited',
    weather: 'cloudy',
    art: [2, 3]
  });
  await addEntry(tokens.me, {
    date: daysAgo(3),
    title: '下雨天',
    body: '外面下了一整天的雨，哪儿也没去。\n窝在沙发上把《海街日记》又看了一遍，看到一半你睡着了。',
    mood: 'love',
    weather: 'rain',
    location: '家',
    art: [6]
  });
  await addEntry(tokens.me, {
    date: daysAgo(9),
    title: '第一次一起做提拉米苏',
    body: '奶油打过头了，但味道居然还行。下次少放一点咖啡酒。',
    mood: 'happy',
    weather: 'sunny',
    art: [5]
  });
  await addEntry(tokens.ta, {
    date: daysAgo(16),
    title: '搬进来第 30 天',
    body: '今天突然发现，家里已经到处都是你的东西了。\n冰箱上贴着便利贴，鞋柜里多了一双粉色的拖鞋。\n挺好的。',
    mood: 'calm',
    weather: 'overcast',
    art: [4]
  });
  await addEntry(tokens.me, {
    date: daysAgo(34),
    title: '江边的傍晚',
    body: '骑车到江边刚好赶上日落。你说以后老了也要这样，慢慢骑，慢慢看。',
    mood: 'happy',
    weather: 'sunny',
    location: '江边',
    art: [0, 7]
  });

  await addTodo(tokens.me, '买周末火锅的食材', { assignee: 'both', due: daysAgo(-1) });
  await addTodo(tokens.ta, '取干洗的衣服', { assignee: ta, due: daysAgo(0) });
  await addTodo(tokens.me, '预约下个月的洗牙', { assignee: me, due: daysAgo(-12) });
  await addTodo(tokens.ta, '给阳台的绿萝换个大点的盆', { assignee: 'both' });
  await addTodo(tokens.me, '把去年的照片整理成一本相册', { assignee: me });
  await addTodo(tokens.me, '交上个月的水电费', { assignee: ta, done: true });
  await addTodo(tokens.ta, '订周末摄影展的门票', { assignee: 'both', done: true });

  await addWish(tokens.me, '一起去看一次极光', '存钱，然后挑一个最冷的冬天出发', '🌌');
  await addWish(tokens.ta, '养一只橘猫', '名字都想好了，叫「年糕」', '🐱');
  await addWish(tokens.me, '学会做提拉米苏', '要能拿得出手的那种', '🍰', true);
  await addWish(tokens.ta, '在海边住一晚，什么都不做', '只看海，只睡觉', '🌊');
  await addWish(tokens.me, '一起存钱买一台投影仪', '以后周末的家庭影院', '📽️');

  await addLedger(tokens.me, 128.5, 'food', '超市采购', me, monthDay(3));
  await addLedger(tokens.ta, 98, 'fun', '电影票两张', ta, monthDay(5));
  await addLedger(tokens.me, 50, 'transport', '地铁卡充值', me, monthDay(6));
  await addLedger(tokens.me, 168, 'gift', '给妈妈的花', me, monthDay(8));
  await addLedger(tokens.ta, 32, 'food', '两杯冰美式', ta, monthDay(10));
  await addLedger(tokens.ta, 460, 'travel', '周末民宿订金', ta, monthDay(12));

  await api('/anniversaries', {
    method: 'POST',
    body: {
      date: '1999-06-18',
      repeat: 'yearly',
      emoji: '🎂',
      payload: await encryptText(key, JSON.stringify({ title: '小满的生日', note: '记得提前订蛋糕' }))
    }
  });
  await api('/anniversaries', {
    method: 'POST',
    body: {
      date: '2023-03-02',
      repeat: 'yearly',
      emoji: '☕',
      payload: await encryptText(key, JSON.stringify({ title: '第一次见面', note: '那家咖啡馆已经关门了' }))
    }
  });
  await api('/anniversaries', {
    method: 'POST',
    body: {
      date: '2023-10-02',
      repeat: 'yearly',
      emoji: '🏖️',
      payload: await encryptText(key, JSON.stringify({ title: '第一次一起旅行', note: '海边，风很大' }))
    }
  });

  const moodText = await encryptText(key, JSON.stringify({ text: '今天也还行，晚上想吃你做的番茄牛腩' }));
  await api('/mood', { method: 'PUT', body: { date: todayStr(), emoji: '😌', payload: moodText } });
  const moodText2 = await encryptText(key, JSON.stringify({ text: '看到你发的消息就笑了' }));
  await api('/mood', { method: 'PUT', token: joined.token, body: { date: todayStr(), emoji: '🥰', payload: moodText2 } });
}
