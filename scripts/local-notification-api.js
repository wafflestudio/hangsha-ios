#!/usr/bin/env node

/**
 * 알림 API만 로컬에서 응답하고 나머지 요청은 개발 서버로 그대로 넘기는 개발용 서버.
 * 알림 API가 개발 서버에 없어도 앱의 알림 설정 화면을 실제 로그인·행사 데이터와 함께 확인할 수 있다.
 * 요청·응답 형식의 정본은 hangsha-server의 UserNotificationController다.
 *
 * 실행:   node scripts/local-notification-api.js
 * 앱 연결: EXPO_PUBLIC_API_URL=http://localhost:8787/api/v1/ npx expo start --dev-client
 *
 * 127.0.0.1에서만 받으므로 iOS 시뮬레이터에서만 닿는다. 실제 기기로 확인하려면 개발 서버에
 * 알림 API가 올라간 뒤에 해야 한다.
 *
 * 기기 등록(push-devices) 경로는 앱이 아직 부르지 않는다. 서버 계약과 같은 응답을 주도록 맞춰 두어
 * curl로 확인하거나 앱에 등록을 붙일 때 바로 쓸 수 있게 한 것이다.
 *
 * 저장하는 알림 설정·기기 목록은 사용자 구분 없이 하나뿐이다. Authorization 헤더가 있는지만 보고
 * 누구인지는 보지 않으므로, 여러 계정으로 번갈아 로그인하면 같은 값을 함께 쓴다.
 *
 * 응답 데이터는 .expo/local-notification-api.json에 저장되며, 서버를 켠 채로 파일을 고쳐도 다음 요청부터 반영된다.
 * 같은 파일의 failPreferences로 알림 설정 조회·저장 실패를 흉내 낼 수 있다.
 */

const fs = require('fs');
const http = require('http');
const path = require('path');

const PORT = Number(process.env.PORT ?? 8787);
const API_PREFIX = '/api/v1/';
const projectRoot = path.resolve(__dirname, '..');
const dataFile = path.join(projectRoot, '.expo', 'local-notification-api.json');
const dataFileLabel = path.relative(projectRoot, dataFile);
const upstreamApiUrl = process.env.UPSTREAM_API_URL ?? readEnvLocal('EXPO_PUBLIC_API_URL');

if (!upstreamApiUrl) {
  console.error('개발 서버 주소를 찾지 못했습니다. .env.local의 EXPO_PUBLIC_API_URL 또는 UPSTREAM_API_URL을 설정하세요.');
  process.exit(1);
}
const upstreamBaseUrl = new URL(upstreamApiUrl.endsWith('/') ? upstreamApiUrl : `${upstreamApiUrl}/`);

// 서버에 저장된 설정이 없는 사용자에게 서버가 돌려주는 기본값과 같다.
const DEFAULT_DATA = {
  preferences: {
    pushEnabled: true,
    bookmarkEventEnabled: true,
    interestRecommendationEnabled: true,
    weeklyAiRecommendationEnabled: true,
  },
  failPreferences: { get: false, put: false },
  pushDevices: [],
};

const PREFERENCE_KEYS = Object.keys(DEFAULT_DATA.preferences);
// hangsha-server의 PushTargetKind·PushPlatform과 같은 값만 받는다.
const PUSH_TARGET_KINDS = ['FID', 'FCM_REGISTRATION_TOKEN'];
const PUSH_PLATFORMS = ['ANDROID', 'IOS'];

/** 개발 서버가 아니라 로컬 데이터 파일 때문에 실패했음을 응답에서 구분하기 위한 오류. */
class LocalDataFileError extends Error {}

function readEnvLocal(name) {
  const envFile = path.join(projectRoot, '.env.local');
  if (!fs.existsSync(envFile)) return undefined;
  const line = fs
    .readFileSync(envFile, 'utf8')
    .split('\n')
    .find((entry) => entry.startsWith(`${name}=`));
  // .env 값은 따옴표로 감싸 적을 수 있다.
  const value = line?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
  return value || undefined;
}

/** 저장 파일을 기본값과 합쳐 돌려준다. 돌려준 값을 고쳐도 기본값은 그대로 남는다. */
function readData() {
  if (!fs.existsSync(dataFile)) writeData(DEFAULT_DATA);

  let text;
  try {
    text = fs.readFileSync(dataFile, 'utf8');
  } catch (error) {
    throw new LocalDataFileError(`${dataFileLabel}을 열지 못했습니다: ${error.message}`);
  }

  let saved;
  try {
    saved = JSON.parse(text);
  } catch (error) {
    throw new LocalDataFileError(
      `${dataFileLabel}의 JSON 형식이 올바르지 않습니다: ${error.message}`,
    );
  }
  if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) {
    throw new LocalDataFileError(`${dataFileLabel}의 가장 바깥은 객체여야 합니다.`);
  }

  return {
    preferences: { ...DEFAULT_DATA.preferences, ...saved.preferences },
    failPreferences: { ...DEFAULT_DATA.failPreferences, ...saved.failPreferences },
    pushDevices: Array.isArray(saved.pushDevices) ? saved.pushDevices.map((device) => ({ ...device })) : [],
  };
}

function writeData(data) {
  try {
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    fs.writeFileSync(dataFile, `${JSON.stringify(data, null, 2)}\n`);
  } catch (error) {
    throw new LocalDataFileError(`${dataFileLabel}에 쓰지 못했습니다: ${error.message}`);
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseJson(buffer) {
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    return undefined;
  }
}

/** 알림 API면 응답하고 true를 돌려준다. 그 밖의 요청은 false를 돌려주어 개발 서버로 넘긴다. */
function handleNotificationApi(req, res, apiPath, body) {
  const isPreferences = apiPath === 'users/me/notification-preferences';
  const isDeviceUpsert = apiPath === 'users/me/push-devices';
  const deviceDeleteMatch = apiPath.match(/^users\/me\/push-devices\/(\d+)$/);
  if (!isPreferences && !isDeviceUpsert && !deviceDeleteMatch) return false;

  if (!req.headers.authorization) {
    sendJson(res, 401, { message: '로그인이 필요합니다.' });
    return true;
  }

  const data = readData();

  if (isPreferences && req.method === 'GET') {
    if (data.failPreferences.get) sendJson(res, 500, { message: '로컬 서버: 조회 실패 흉내' });
    else sendJson(res, 200, data.preferences);
    return true;
  }

  if (isPreferences && req.method === 'PUT') {
    if (data.failPreferences.put) {
      sendJson(res, 500, { message: '로컬 서버: 저장 실패 흉내' });
      return true;
    }
    const next = parseJson(body);
    const isValid = next && PREFERENCE_KEYS.every((key) => typeof next[key] === 'boolean');
    if (!isValid) {
      sendJson(res, 400, { message: `${PREFERENCE_KEYS.join(', ')}를 모두 boolean으로 보내야 합니다.` });
      return true;
    }
    data.preferences = Object.fromEntries(PREFERENCE_KEYS.map((key) => [key, next[key]]));
    writeData(data);
    sendJson(res, 200, data.preferences);
    return true;
  }

  if (isDeviceUpsert && req.method === 'PUT') {
    const device = parseJson(body);
    // 서버와 같이 pushTarget은 앞뒤 공백을 지운 뒤 비어 있으면 받지 않는다.
    const pushTarget = typeof device?.pushTarget === 'string' ? device.pushTarget.trim() : '';
    if (!device?.targetKind || !pushTarget || !device?.platform) {
      sendJson(res, 400, { message: 'targetKind, pushTarget, platform이 필요합니다.' });
      return true;
    }
    if (!PUSH_TARGET_KINDS.includes(device.targetKind)) {
      sendJson(res, 400, { message: `targetKind는 ${PUSH_TARGET_KINDS.join(', ')} 중 하나여야 합니다.` });
      return true;
    }
    if (!PUSH_PLATFORMS.includes(device.platform)) {
      sendJson(res, 400, { message: `platform은 ${PUSH_PLATFORMS.join(', ')} 중 하나여야 합니다.` });
      return true;
    }
    // 서버와 같이 같은 대상(targetKind + pushTarget)은 새로 만들지 않고 갱신한다.
    const existing = data.pushDevices.find(
      (saved) => saved.targetKind === device.targetKind && saved.pushTarget === pushTarget,
    );
    const saved = existing ?? {
      id: Math.max(0, ...data.pushDevices.map((item) => item.id)) + 1,
      targetKind: device.targetKind,
      pushTarget,
    };
    Object.assign(saved, { platform: device.platform, appVersion: device.appVersion ?? null, isActive: true });
    if (!existing) data.pushDevices.push(saved);
    writeData(data);
    sendJson(res, 200, {
      id: saved.id,
      targetKind: saved.targetKind,
      platform: saved.platform,
      isActive: saved.isActive,
    });
    return true;
  }

  if (deviceDeleteMatch && req.method === 'DELETE') {
    // 서버와 같이 없는 기기를 지워도 204로 응답한다.
    const deviceId = Number(deviceDeleteMatch[1]);
    data.pushDevices = data.pushDevices.filter((item) => item.id !== deviceId);
    writeData(data);
    sendJson(res, 204);
    return true;
  }

  sendJson(res, 405, { message: `${req.method}는 지원하지 않습니다.` });
  return true;
}

// 이 서버와 개발 서버 사이의 연결에만 해당하는 헤더라서 넘기지 않는다. fetch가 자기 값으로 다시 채운다.
const REQUEST_HEADERS_NOT_FORWARDED = ['host', 'connection', 'content-length', 'accept-encoding'];
// fetch가 압축을 풀어서 받으므로 원래의 압축·길이 헤더를 그대로 넘기면 앱이 본문을 잘못 읽는다.
const RESPONSE_HEADERS_NOT_FORWARDED = ['content-encoding', 'content-length', 'transfer-encoding', 'connection'];

/**
 * 넘길 주소를 정한다. 요청 경로가 절대 URL이거나 상위로 거슬러 올라가면 개발 서버 주소 밖을 가리키게 되고,
 * 그대로 넘기면 앱의 Authorization 헤더가 엉뚱한 서버로 나간다. 그런 주소는 null을 돌려준다.
 */
function resolveUpstreamUrl(apiPath) {
  const resolved = new URL(apiPath, upstreamBaseUrl);
  const isInsideUpstream =
    resolved.origin === upstreamBaseUrl.origin &&
    resolved.pathname.startsWith(upstreamBaseUrl.pathname);
  return isInsideUpstream ? resolved : null;
}

async function proxyToUpstream(req, res, upstreamUrl, body) {
  const headers = Object.fromEntries(
    Object.entries(req.headers).filter(([name]) => !REQUEST_HEADERS_NOT_FORWARDED.includes(name)),
  );
  const hasBody = !['GET', 'HEAD'].includes(req.method) && body.length > 0;
  const upstreamResponse = await fetch(upstreamUrl, {
    method: req.method,
    headers,
    body: hasBody ? body : undefined,
    redirect: 'manual',
  });

  const responseHeaders = {};
  upstreamResponse.headers.forEach((value, name) => {
    if (!RESPONSE_HEADERS_NOT_FORWARDED.includes(name) && name !== 'set-cookie') responseHeaders[name] = value;
  });
  const setCookies = upstreamResponse.headers.getSetCookie();
  if (setCookies.length > 0) responseHeaders['set-cookie'] = setCookies;

  res.writeHead(upstreamResponse.status, responseHeaders);
  res.end(Buffer.from(await upstreamResponse.arrayBuffer()));
}

const server = http.createServer(async (req, res) => {
  const startedAt = Date.now();
  const requestPath = req.url ?? '/';

  if (!requestPath.startsWith(API_PREFIX)) {
    sendJson(res, 404, { message: `${API_PREFIX} 아래 경로만 처리합니다.` });
    return;
  }

  const apiPath = requestPath.slice(API_PREFIX.length);
  let handledBy = 'local';
  try {
    const body = await readBody(req);
    if (!handleNotificationApi(req, res, apiPath, body)) {
      handledBy = 'proxy';
      const upstreamUrl = resolveUpstreamUrl(apiPath);
      if (upstreamUrl) await proxyToUpstream(req, res, upstreamUrl, body);
      else sendJson(res, 400, { message: `${API_PREFIX} 아래를 벗어나는 경로는 넘기지 않습니다.` });
    }
  } catch (error) {
    console.error(error);
    if (res.headersSent) res.end();
    else if (error instanceof LocalDataFileError) sendJson(res, 500, { message: error.message });
    else sendJson(res, 502, { message: '개발 서버로 요청을 넘기지 못했습니다.' });
  } finally {
    console.log(`[${handledBy}] ${req.method} /${apiPath} → ${res.statusCode} (${Date.now() - startedAt}ms)`);
  }
});

// 같은 네트워크의 다른 기기가 개발 서버 토큰을 실어 보내지 못하게 이 컴퓨터에서만 받는다.
server.listen(PORT, '127.0.0.1', () => {
  console.log(`로컬 알림 API: http://127.0.0.1:${PORT}${API_PREFIX}`);
  console.log(`그 밖의 요청은 ${upstreamBaseUrl.origin}로 넘깁니다.`);
  console.log(`응답 데이터 파일: ${dataFileLabel}`);
});
