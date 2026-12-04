/* exif.js — 순수 자바스크립트 JPEG EXIF 파서 (외부 라이브러리·CDN 없음)
   읽는 값: 촬영일(DateTimeOriginal → DateTimeDigitized → DateTime), 카메라(제조사+모델), GPS 위·경도, 방향.
   JPEG 이 아니거나 EXIF 가 없으면 null 을 돌려준다. */
(function (global) {
  'use strict';

  var TAG = {
    MAKE: 0x010f,
    MODEL: 0x0110,
    ORIENTATION: 0x0112,
    DATETIME: 0x0132,
    EXIF_IFD: 0x8769,
    GPS_IFD: 0x8825,
    DATETIME_ORIGINAL: 0x9003,
    DATETIME_DIGITIZED: 0x9004,
    PIXEL_X: 0xa002,
    PIXEL_Y: 0xa003
  };
  var GPS_TAG = {
    LAT_REF: 0x0001,
    LAT: 0x0002,
    LON_REF: 0x0003,
    LON: 0x0004,
    ALT_REF: 0x0005,
    ALT: 0x0006,
    DATE: 0x001d
  };
  var TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };

  function ascii(view, offset, count) {
    var s = '';
    for (var i = 0; i < count; i++) {
      var c = view.getUint8(offset + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s.replace(/\0/g, '').trim();
  }

  /* 한 IFD 를 {태그: 값} 으로 읽는다. 값이 4바이트를 넘으면 TIFF 시작점 기준 오프셋을 따라간다. */
  function readIfd(view, tiffStart, ifdOffset, little) {
    var out = {};
    if (ifdOffset <= 0 || tiffStart + ifdOffset + 2 > view.byteLength) return out;
    var count = view.getUint16(tiffStart + ifdOffset, little);
    if (count > 512) return out;
    for (var i = 0; i < count; i++) {
      var entry = tiffStart + ifdOffset + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      var tag = view.getUint16(entry, little);
      var type = view.getUint16(entry + 2, little);
      var n = view.getUint32(entry + 4, little);
      var unit = TYPE_SIZE[type];
      if (!unit || n > 100000) continue;
      var size = unit * n;
      var dataOffset = size <= 4 ? entry + 8 : tiffStart + view.getUint32(entry + 8, little);
      if (dataOffset < 0 || dataOffset + size > view.byteLength) continue;
      var value;
      if (type === 2) {
        value = ascii(view, dataOffset, n);
      } else if (type === 1 || type === 7 || type === 6) {
        value = [];
        for (var b = 0; b < n; b++) value.push(view.getUint8(dataOffset + b));
        if (value.length === 1) value = value[0];
      } else if (type === 3) {
        value = [];
        for (var s = 0; s < n; s++) value.push(view.getUint16(dataOffset + s * 2, little));
        if (value.length === 1) value = value[0];
      } else if (type === 4) {
        value = [];
        for (var l = 0; l < n; l++) value.push(view.getUint32(dataOffset + l * 4, little));
        if (value.length === 1) value = value[0];
      } else if (type === 5 || type === 10) {
        value = [];
        for (var r = 0; r < n; r++) {
          var p = dataOffset + r * 8;
          var num = type === 5 ? view.getUint32(p, little) : view.getInt32(p, little);
          var den = type === 5 ? view.getUint32(p + 4, little) : view.getInt32(p + 4, little);
          if (den === 0) den = 1;
          value.push(num / den);
        }
        if (value.length === 1) value = value[0];
      } else if (type === 9) {
        value = view.getInt32(dataOffset, little);
      }
      out[tag] = value;
    }
    return out;
  }

  /* "2025:07:18 14:32:11" → 로컬 시간대 Date */
  function parseExifDate(text) {
    if (!text || typeof text !== 'string') return null;
    var m = text.match(/^(\d{4})[:\-\/](\d{2})[:\-\/](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if (!m) {
      m = text.match(/^(\d{4})[:\-\/](\d{2})[:\-\/](\d{2})/);
      if (!m) return null;
      return new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0, 0);
    }
    var dt = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], 0);
    return isNaN(dt.getTime()) ? null : dt;
  }

  function parseTiff(view, start) {
    if (start + 8 > view.byteLength) return null;
    var bom = view.getUint16(start, false);
    var little;
    if (bom === 0x4949) little = true;
    else if (bom === 0x4d4d) little = false;
    else return null;
    if (view.getUint16(start + 2, little) !== 0x002a) return null;
    var ifd0Offset = view.getUint32(start + 4, little);
    var ifd0 = readIfd(view, start, ifd0Offset, little);
    var exif = {};
    if (ifd0[TAG.EXIF_IFD] && typeof ifd0[TAG.EXIF_IFD] === 'number') {
      exif = readIfd(view, start, ifd0[TAG.EXIF_IFD], little);
    }
    var gpsTech = {};
    if (ifd0[TAG.GPS_IFD] && typeof ifd0[TAG.GPS_IFD] === 'number') {
      gpsTech = readIfd(view, start, ifd0[TAG.GPS_IFD], little);
    }

    var dt = parseExifDate(exif[TAG.DATETIME_ORIGINAL]) ||
             parseExifDate(exif[TAG.DATETIME_DIGITIZED]) ||
             parseExifDate(ifd0[TAG.DATETIME]);

    var make = ifd0[TAG.MAKE] || '';
    var model = ifd0[TAG.MODEL] || '';
    var camera = (make + ' ' + model).replace(/\s+/g, ' ').trim() || null;
    if (camera && model && make && model.indexOf(make) === 0) camera = model.trim();

    var gps = null;
    var latArr = gpsTech[GPS_TAG.LAT];
    var lonArr = gpsTech[GPS_TAG.LON];
    if (Array.isArray(latArr) && latArr.length >= 3 && Array.isArray(lonArr) && lonArr.length >= 3) {
      var lat = latArr[0] + latArr[1] / 60 + latArr[2] / 3600;
      var lon = lonArr[0] + lonArr[1] / 60 + lonArr[2] / 3600;
      if (String(gpsTech[GPS_TAG.LAT_REF]).toUpperCase().indexOf('S') === 0) lat = -lat;
      if (String(gpsTech[GPS_TAG.LON_REF]).toUpperCase().indexOf('W') === 0) lon = -lon;
      if (isFinite(lat) && isFinite(lon) && (lat !== 0 || lon !== 0)) {
        gps = { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 };
      }
    }

    return {
      takenAt: dt ? dt.toISOString() : null,
      camera: camera,
      gps: gps,
      orientation: ifd0[TAG.ORIENTATION] || null,
      width: typeof exif[TAG.PIXEL_X] === 'number' ? exif[TAG.PIXEL_X] : null,
      height: typeof exif[TAG.PIXEL_Y] === 'number' ? exif[TAG.PIXEL_Y] : null
    };
  }

  function findExifSegment(view) {
    if (view.byteLength < 4) return null;
    if (view.getUint16(0, false) !== 0xffd8) return null; // SOI 아님
    var offset = 2;
    var guard = 0;
    while (offset + 4 <= view.byteLength && guard++ < 512) {
      if (view.getUint8(offset) !== 0xff) { offset++; continue; }
      var marker = view.getUint16(offset, false);
      if (marker === 0xffd9 || marker === 0xffda) break; // EOI / SOS
      var size = view.getUint16(offset + 2, false);
      if (size < 2) break;
      if (marker === 0xffe1) {
        var p = offset + 4;
        if (p + 6 <= view.byteLength &&
            view.getUint8(p) === 0x45 && view.getUint8(p + 1) === 0x78 &&
            view.getUint8(p + 2) === 0x69 && view.getUint8(p + 3) === 0x66 &&
            view.getUint8(p + 4) === 0x00 && view.getUint8(p + 5) === 0x00) {
          return p + 6;
        }
      }
      offset += 2 + size;
    }
    return null;
  }

  /* ArrayBuffer → EXIF 정보 (JPEG 이 아니거나 EXIF 가 없으면 null) */
  function parse(buffer) {
    try {
      var view = new DataView(buffer);
      var tiffStart = findExifSegment(view);
      if (tiffStart == null) return null;
      return parseTiff(view, tiffStart);
    } catch (err) {
      return null;
    }
  }

  /* File/Blob → EXIF 정보 (없으면 null). 앞 512KB 만 읽는다. */
  async function read(file) {
    if (!file) return null;
    var isJpeg = /image\/jpe?g/i.test(file.type || '') || /\.jpe?g$/i.test(file.name || '');
    if (!isJpeg) return null;
    try {
      var head = await file.slice(0, Math.min(file.size, 512 * 1024)).arrayBuffer();
      return parse(head);
    } catch (err) {
      return null;
    }
  }

  global.ExifReader = { read: read, parse: parse, parseExifDate: parseExifDate };
})(window);
