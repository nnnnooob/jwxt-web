import * as cheerio from 'cheerio';

export function getJwxtOrigin(): string {
  const origin = (process.env.JWXT_ORIGIN || '').trim().replace(/\/+$/, '');
  if (!origin) {
    throw new Error(
      '未配置教务系统地址，请先设置环境变量 JWXT_ORIGIN（例如 https://jwxt.example.edu.cn）'
    );
  }
  return origin;
}

export function getJwxtBase(): string {
  return `${getJwxtOrigin()}/jsxsd`;
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export type CookieJar = Record<string, string>;

export function mergeSetCookies(jar: CookieJar, headers: Headers): void {
  const setCookies =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : headers.get('set-cookie')
      ? [headers.get('set-cookie') as string]
      : [];

  for (const line of setCookies) {
    const firstPart = line.split(';')[0];
    if (!firstPart) continue;
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx === -1) continue;
    const key = firstPart.slice(0, eqIdx).trim();
    const val = firstPart.slice(eqIdx + 1).trim();
    if (key) {
      jar[key] = val;
    }
  }
}

export function serializeCookies(jar: CookieJar): string {
  return Object.entries(jar)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

/**
 * Matches Qiangzhi's /jsxsd/js/conwork.js `encodeInp(input)` (standard Base64).
 */
export function encodeInp(input: string): string {
  return Buffer.from(input, 'utf-8').toString('base64');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: 'manual',
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function initJwxtSession(): Promise<{
  cookies: CookieJar;
  captchaDataUrl: string;
}> {
  const jwxtBase = getJwxtBase();
  const cookies: CookieJar = {};

  // 1. Load login page to obtain JSESSIONID + SERVERID sticky cookie
  const loginRes = await fetchWithTimeout(`${jwxtBase}/`, {
    method: 'GET',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9',
    },
  });
  mergeSetCookies(cookies, loginRes.headers);
  await loginRes.arrayBuffer();

  // 2. Fetch CAPTCHA image using the exact same CookieJar
  const captchaRes = await fetchWithTimeout(
    `${jwxtBase}/verifycode.servlet?t=${Math.random()}`,
    {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Referer: `${jwxtBase}/`,
        Cookie: serializeCookies(cookies),
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
    }
  );
  mergeSetCookies(cookies, captchaRes.headers);

  if (!captchaRes.ok) {
    throw new Error(`获取验证码失败 (HTTP ${captchaRes.status})`);
  }

  const contentType = captchaRes.headers.get('content-type') || 'image/jpeg';
  const buf = Buffer.from(await captchaRes.arrayBuffer());
  if (buf.length < 100) {
    throw new Error('验证码图片为空，请稍后重试');
  }

  const captchaDataUrl = `data:${contentType.split(';')[0]};base64,${buf.toString('base64')}`;
  return { cookies, captchaDataUrl };
}

export async function loginJwxt(
  cookies: CookieJar,
  studentId: string,
  password: string,
  captcha: string
): Promise<{ ok: boolean; error?: string; mainHtml?: string }> {
  const jwxtOrigin = getJwxtOrigin();
  const jwxtBase = `${jwxtOrigin}/jsxsd`;
  const encoded = `${encodeInp(studentId)}%%%${encodeInp(password)}`;
  const form = new URLSearchParams();
  form.set('userAccount', studentId);
  form.set('userPassword', '');
  form.set('RANDOMCODE', captcha.trim());
  form.set('encoded', encoded);

  let currentRes = await fetchWithTimeout(`${jwxtBase}/xk/LoginToXk`, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      Referer: `${jwxtBase}/`,
      Origin: jwxtOrigin,
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: serializeCookies(cookies),
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    body: form.toString(),
  });
  mergeSetCookies(cookies, currentRes.headers);

  let hops = 0;
  let lastUrl = `${jwxtBase}/xk/LoginToXk`;

  while (
    currentRes.status >= 300 &&
    currentRes.status < 400 &&
    hops < 5
  ) {
    const loc = currentRes.headers.get('location');
    await currentRes.arrayBuffer();
    if (!loc) break;
    const nextUrl = loc.startsWith('http')
      ? loc
      : loc.startsWith('/')
      ? `${jwxtOrigin}${loc}`
      : new URL(loc, lastUrl).toString();
    lastUrl = nextUrl;

    currentRes = await fetchWithTimeout(nextUrl, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Referer: `${jwxtBase}/`,
        Cookie: serializeCookies(cookies),
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
    mergeSetCookies(cookies, currentRes.headers);
    hops += 1;
  }

  const html = await currentRes.text();

  // Success detection: redirected to xsMain.jsp or main portal content present
  if (
    lastUrl.includes('xsMain') ||
    html.includes('个人中心') ||
    html.includes('教学一体化服务平台') ||
    html.includes('退出')
  ) {
    // Ensure we have xsMain.jsp content if not already on it
    if (lastUrl.includes('xsMain')) {
      return { ok: true, mainHtml: html };
    }
    const mainHtml = await fetchJwxtPage(cookies, '/framework/xsMain.jsp');
    return { ok: true, mainHtml };
  }

  // Extract error message from login page HTML
  const $ = cheerio.load(html);
  const msg =
    $('#showMsg').text().trim() ||
    $('font[color="red"]').first().text().trim();

  if (msg && !msg.includes('推荐使用IE9') && !msg.includes('非涉密平台')) {
    return { ok: false, error: msg };
  }

  return { ok: false, error: '学号、密码或验证码错误，请重试' };
}

export async function fetchJwxtPage(
  cookies: CookieJar,
  subPath: string,
  formParams?: Record<string, string>
): Promise<string> {
  const jwxtOrigin = getJwxtOrigin();
  const jwxtBase = `${jwxtOrigin}/jsxsd`;
  const url = subPath.startsWith('http') ? subPath : `${jwxtBase}${subPath}`;
  const isPost = formParams !== undefined;

  const res = await fetchWithTimeout(url, {
    method: isPost ? 'POST' : 'GET',
    headers: {
      'User-Agent': USER_AGENT,
      Referer: `${jwxtBase}/framework/xsMain.jsp`,
      Cookie: serializeCookies(cookies),
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      ...(isPost
        ? {
            'Content-Type': 'application/x-www-form-urlencoded',
            Origin: jwxtOrigin,
          }
        : {}),
    },
    ...(isPost ? { body: new URLSearchParams(formParams).toString() } : {}),
  });
  mergeSetCookies(cookies, res.headers);

  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get('location') || '';
    if (loc.includes('LoginToXk') || loc.endsWith('/jsxsd/')) {
      throw new Error('教务系统登录态已失效');
    }
  }

  if (!res.ok) {
    throw new Error(`请求 ${subPath} 失败 (HTTP ${res.status})`);
  }

  return res.text();
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
