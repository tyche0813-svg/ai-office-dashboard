/* db.js — IndexedDB 저장소. 사진·동영상 Blob 을 localStorage(5MB) 대신 여기에 둔다.
   저장소: items(추억 한 건) / trips(여행 장소) / meta(설정·상태) */
(function (global) {
  'use strict';

  var NAME = 'tripvault';
  var VERSION = 1;
  var _db = null;

  function open() {
    if (_db) return Promise.resolve(_db);
    return new Promise(function (resolve, reject) {
      if (!('indexedDB' in global)) {
        reject(new Error('이 브라우저에는 IndexedDB 가 없습니다.'));
        return;
      }
      var req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = function (ev) {
        var db = req.result;
        if (!db.objectStoreNames.contains('items')) {
          var items = db.createObjectStore('items', { keyPath: 'id' });
          items.createIndex('tripId', 'tripId', { unique: false });
          items.createIndex('takenAt', 'takenAt', { unique: false });
          items.createIndex('kind', 'kind', { unique: false });
        }
        if (!db.objectStoreNames.contains('blobs')) {
          db.createObjectStore('blobs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('trips')) {
          db.createObjectStore('trips', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };
      req.onsuccess = function () {
        _db = req.result;
        _db.onversionchange = function () { _db.close(); _db = null; };
        resolve(_db);
      };
      req.onerror = function () { reject(req.error || new Error('IndexedDB 를 열지 못했습니다.')); };
      req.onblocked = function () { reject(new Error('다른 탭이 저장소를 쓰고 있습니다. 그 탭을 닫고 다시 시도해 주세요.')); };
    });
  }

  function store(name, mode) {
    return open().then(function (db) { return db.transaction(name, mode); });
  }

  function wrap(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  function done(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(true); };
      tx.onerror = function () { reject(tx.error); };
      tx.onabort = function () { reject(tx.error || new Error('저장이 취소되었습니다.')); };
    });
  }

  var DB = {
    open: open,

    all: function (name) {
      return store(name, 'readonly').then(function (tx) { return wrap(tx.objectStore(name).getAll()); });
    },

    get: function (name, key) {
      return store(name, 'readonly').then(function (tx) { return wrap(tx.objectStore(name).get(key)); });
    },

    put: function (name, value) {
      return store(name, 'readwrite').then(function (tx) {
        tx.objectStore(name).put(value);
        return done(tx);
      });
    },

    putMany: function (name, values) {
      if (!values || !values.length) return Promise.resolve(true);
      return store(name, 'readwrite').then(function (tx) {
        var os = tx.objectStore(name);
        for (var i = 0; i < values.length; i++) os.put(values[i]);
        return done(tx);
      });
    },

    remove: function (name, key) {
      return store(name, 'readwrite').then(function (tx) {
        tx.objectStore(name).delete(key);
        return done(tx);
      });
    },

    removeMany: function (name, keys) {
      if (!keys || !keys.length) return Promise.resolve(true);
      return store(name, 'readwrite').then(function (tx) {
        var os = tx.objectStore(name);
        for (var i = 0; i < keys.length; i++) os.delete(keys[i]);
        return done(tx);
      });
    },

    clear: function (name) {
      return store(name, 'readwrite').then(function (tx) {
        tx.objectStore(name).clear();
        return done(tx);
      });
    },

    /* meta 헬퍼 */
    getMeta: function (key, fallback) {
      return DB.get('meta', key).then(function (row) {
        return row && Object.prototype.hasOwnProperty.call(row, 'value') ? row.value : fallback;
      });
    },

    setMeta: function (key, value) {
      return DB.put('meta', { key: key, value: value });
    },

    usage: function () {
      if (!global.navigator || !navigator.storage || !navigator.storage.estimate) return Promise.resolve(null);
      return navigator.storage.estimate().then(function (est) {
        return { usage: est.usage || 0, quota: est.quota || 0 };
      }).catch(function () { return null; });
    }
  };

  global.TripDB = DB;
})(window);
