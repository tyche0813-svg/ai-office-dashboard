/* drive.js — Google Drive 연동(drive.file 스코프) 준비 코드.
   Client ID 를 넣지 않으면 아무 것도 하지 않고 앱은 로컬 체험 모드로 100% 동작한다.
   넣으면 앱이 만든 폴더 'TripVault' 안에만 접근한다(drive.file 스코프의 제약). */
(function (global) {
  'use strict';

  var SCOPE = 'https://www.googleapis.com/auth/drive.file';
  var API = 'https://www.googleapis.com/drive/v3';
  var UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  var FOLDER_NAME = 'TripVault';
  var GIS_SRC = 'https://accounts.google.com/gsi/client';

  var Drive = {
    clientId: '',
    token: null,
    expiresAt: 0,
    folderId: null,
    tokenClient: null,
    _gisPromise: null
  };

  Drive.isConfigured = function () {
    return /\.apps\.googleusercontent\.com$/i.test(Drive.clientId || '');
  };

  Drive.isConnected = function () {
    return !!Drive.token && Date.now() < Drive.expiresAt - 60000;
  };

  Drive.setClientId = function (id) {
    var next = (id || '').trim();
    if (next !== Drive.clientId) {
      Drive.token = null;
      Drive.expiresAt = 0;
      Drive.folderId = null;
      Drive.tokenClient = null;
    }
    Drive.clientId = next;
  };

  Drive.mode = function () {
    if (!Drive.isConfigured()) return 'local';
    if (Drive.isConnected()) return 'connected';
    return 'ready';
  };

  Drive.modeLabel = function () {
    var m = Drive.mode();
    if (m === 'connected') return '드라이브 연결됨';
    if (m === 'ready') return '드라이브 대기';
    return '로컬 체험 모드';
  };

  /* GIS 스크립트는 Client ID 가 있을 때만, 그것도 사용자가 연결을 누를 때 불러온다. */
  function loadGis() {
    if (Drive._gisPromise) return Drive._gisPromise;
    Drive._gisPromise = new Promise(function (resolve, reject) {
      if (global.google && google.accounts && google.accounts.oauth2) {
        resolve();
        return;
      }
      var s = document.createElement('script');
      s.src = GIS_SRC;
      s.async = true;
      s.defer = true;
      s.onload = function () {
        if (global.google && google.accounts && google.accounts.oauth2) resolve();
        else reject(new Error('구글 로그인 스크립트를 불러오지 못했습니다.'));
      };
      s.onerror = function () {
        Drive._gisPromise = null;
        reject(new Error('구글 로그인 스크립트를 불러오지 못했습니다. (오프라인이거나 차단됨)'));
      };
      document.head.appendChild(s);
    });
    return Drive._gisPromise;
  }

  Drive.connect = async function () {
    if (!Drive.isConfigured()) throw new Error('Client ID 가 없습니다. 설정에서 먼저 넣어 주세요.');
    await loadGis();
    return new Promise(function (resolve, reject) {
      try {
        Drive.tokenClient = google.accounts.oauth2.initTokenClient({
          client_id: Drive.clientId,
          scope: SCOPE,
          callback: function (resp) {
            if (resp && resp.error) {
              reject(new Error('구글 인증이 취소되었거나 거부되었습니다: ' + resp.error));
              return;
            }
            Drive.token = resp.access_token;
            Drive.expiresAt = Date.now() + (resp.expires_in ? resp.expires_in * 1000 : 3500 * 1000);
            resolve(true);
          },
          error_callback: function (err) {
            reject(new Error((err && (err.message || err.type)) || '구글 인증 창이 닫혔습니다.'));
          }
        });
        Drive.tokenClient.requestAccessToken({ prompt: '' });
      } catch (err) {
        reject(err);
      }
    });
  };

  Drive.disconnect = function () {
    Drive.token = null;
    Drive.expiresAt = 0;
    Drive.folderId = null;
  };

  function authHeader() {
    return { Authorization: 'Bearer ' + Drive.token };
  }

  async function apiFetch(url, options) {
    var res = await fetch(url, options);
    if (res.status === 401) {
      Drive.disconnect();
      throw new Error('구글 인증이 만료되었습니다. 다시 연결해 주세요.');
    }
    if (!res.ok) {
      var text = '';
      try { text = await res.text(); } catch (e) { text = ''; }
      throw new Error('드라이브 요청 실패 (' + res.status + ')' + (text ? ': ' + text.slice(0, 160) : ''));
    }
    return res;
  }

  /* TripVault 폴더를 찾고, 없으면 만든다. */
  Drive.ensureFolder = async function () {
    if (!Drive.isConnected()) throw new Error('드라이브에 연결되어 있지 않습니다.');
    if (Drive.folderId) return Drive.folderId;
    var q = "name = '" + FOLDER_NAME + "' and mimeType = 'application/vnd.google-apps.folder' and trashed = false";
    var listRes = await apiFetch(API + '/files?spaces=drive&pageSize=10&fields=files(id,name)&q=' + encodeURIComponent(q), { headers: authHeader() });
    var data = await listRes.json();
    if (data.files && data.files.length) {
      Drive.folderId = data.files[0].id;
      return Drive.folderId;
    }
    var createRes = await apiFetch(API + '/files?fields=id,name', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, authHeader()),
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' })
    });
    var created = await createRes.json();
    Drive.folderId = created.id;
    return Drive.folderId;
  };

  /* 사진 한 장(Blob)을 폴더에 올린다. 반환: {id, webViewLink} */
  Drive.uploadItem = async function (item, blob, tripName) {
    var folderId = await Drive.ensureFolder();
    var boundary = '-------tripvault' + Date.now().toString(36);
    var ext = (item.name || '').split('.').pop() || (item.kind === 'video' ? 'mp4' : 'jpg');
    var safeName = (item.takenAt || '').slice(0, 10) + '_' + (tripName || '여행') + '_' + item.id.slice(-6) + '.' + ext;
    var meta = {
      name: safeName,
      parents: [folderId],
      appProperties: {
        tripvaultId: item.id,
        trip: tripName || '',
        takenAt: item.takenAt || '',
        kind: item.kind || 'photo'
      }
    };
    var body = new Blob([
      '--' + boundary + '\r\n',
      'Content-Type: application/json; charset=UTF-8\r\n\r\n',
      JSON.stringify(meta),
      '\r\n--' + boundary + '\r\n',
      'Content-Type: ' + (item.mime || 'application/octet-stream') + '\r\n\r\n',
      blob,
      '\r\n--' + boundary + '--'
    ], { type: 'multipart/related; boundary=' + boundary });

    var res = await apiFetch(UPLOAD + '?uploadType=multipart&fields=id,name,webViewLink', {
      method: 'POST',
      headers: authHeader(),
      body: body
    });
    return res.json();
  };

  /* 갖고 있는 추억 중 아직 안 올린 것만 차례로 올린다. */
  Drive.syncItems = async function (items, getBlob, tripNameOf, onProgress) {
    await Drive.ensureFolder();
    var done = 0, failed = 0, total = items.length, lastError = null;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      try {
        var blob = item.blob || (await getBlob(item.id));
        if (!blob) throw new Error('파일 데이터를 찾지 못했습니다.');
        var uploaded = await Drive.uploadItem(item, blob, tripNameOf(item));
        item.driveFileId = uploaded.id;
        item.driveLink = uploaded.webViewLink || '';
        item.driveSyncedAt = new Date().toISOString();
        done++;
      } catch (err) {
        failed++;
        lastError = err;
        if (/인증이 만료|not connected|연결되어 있지/.test(err.message || '')) break;
      }
      if (onProgress) onProgress(done + failed, total, item);
    }
    return { done: done, failed: failed, total: total, error: lastError };
  };

  Drive.status = async function () {
    if (!Drive.isConnected()) return { connected: false };
    var folderId = await Drive.ensureFolder();
    var q = "'" + folderId + "' in parents and trashed = false";
    var res = await apiFetch(API + '/files?pageSize=1&fields=files(id)&q=' + encodeURIComponent(q), { headers: authHeader() });
    var data = await res.json();
    return { connected: true, folderId: folderId, hasFiles: !!(data.files && data.files.length) };
  };

  global.TripDrive = Drive;
})(window);
