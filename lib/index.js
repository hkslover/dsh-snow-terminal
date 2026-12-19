import { createRequire as __snowCreateRequire } from 'node:module';
const require = __snowCreateRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "node_modules/ws/lib/constants.js"(exports, module) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module.exports = {
      BINARY_TYPES,
      CLOSE_TIMEOUT: 3e4,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: /* @__PURE__ */ Symbol("kIsForOnEventAttribute"),
      kListener: /* @__PURE__ */ Symbol("kListener"),
      kStatusCode: /* @__PURE__ */ Symbol("status-code"),
      kWebSocket: /* @__PURE__ */ Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "node_modules/ws/lib/buffer-util.js"(exports, module) {
    "use strict";
    var { websocketMask, websocketUnmask } = __require("http");
    var {
      types: { isAnyArrayBuffer }
    } = __require("util");
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function concatSlow(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) {
        const buf = list[0];
        if (buf.length === buf.buffer.byteLength) return buf;
        const target2 = Buffer.allocUnsafeSlow(buf.length);
        target2.set(buf);
        return target2;
      }
      const target = Buffer.allocUnsafeSlow(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (isAnyArrayBuffer(data)) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module.exports = {
      concat,
      concatSlow,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (websocketMask) {
      module.exports.mask = function(source, mask, output, offset, length) {
        if (length < 24) _mask(source, mask, output, offset, length);
        else websocketMask(source, mask, output, offset, length);
      };
      module.exports.unmask = function(buffer, mask) {
        if (buffer.length < 24) _unmask(buffer, mask);
        else websocketUnmask(buffer, mask);
      };
    } else if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = __require("bufferutil");
        module.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "node_modules/ws/lib/limiter.js"(exports, module) {
    "use strict";
    var kDone = /* @__PURE__ */ Symbol("kDone");
    var kRun = /* @__PURE__ */ Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module.exports = Limiter;
  }
});

// node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "node_modules/ws/lib/permessage-deflate.js"(exports, module) {
    "use strict";
    var zlib = __require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode, NOOP } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = /* @__PURE__ */ Symbol("permessage-deflate");
    var kTotalLength = /* @__PURE__ */ Symbol("total-length");
    var kCallback = /* @__PURE__ */ Symbol("callback");
    var kBuffers = /* @__PURE__ */ Symbol("buffers");
    var windowBitsRegex = /^(?:[89]|1[0-5])$/;
    var zlibLimiter;
    var PerMessageDeflate2 = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {Boolean} [options.isServer=false] Create the instance in either
       *     server or client mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       */
      constructor(options) {
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._maxPayload = this._options.maxPayload | 0;
        this._isServer = !!this._options.isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && (typeof params.client_max_window_bits === "number" ? opts.clientMaxWindowBits > params.client_max_window_bits : !params.client_max_window_bits)) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        if (response.length > 1) {
          throw new Error("Multiple extension negotiation responses");
        }
        const params = response[0];
        if (!params.client_no_context_takeover) {
          if (this._options.clientNoContextTakeover) {
            params.client_no_context_takeover = true;
          }
        } else if (this._options.clientNoContextTakeover === false) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (this._options.serverNoContextTakeover && !params.server_no_context_takeover) {
          throw new Error('Missing parameter "server_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        if (typeof this._options.serverMaxWindowBits === "number" && (!params.server_max_window_bits || params.server_max_window_bits > this._options.serverMaxWindowBits)) {
          throw new Error('Missing or invalid parameter "server_max_window_bits"');
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key) => {
            let value = params[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                if (!windowBitsRegex.test(value)) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = +value;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              if (!windowBitsRegex.test(value)) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = +value;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          if (!this._inflate) {
            return;
          }
          const concat = fin ? bufferUtil.concat : bufferUtil.concatSlow;
          const data2 = concat(this._inflate[kBuffers], this._inflate[kTotalLength]);
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module.exports = PerMessageDeflate2;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this.removeListener("data", inflateOnData);
      this.removeListener("error", inflateOnError);
      this.on("error", NOOP);
      this.close();
      this[kPerMessageDeflate]._inflate = null;
      const err = new RangeError("Max payload size exceeded");
      err.code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      err[kStatusCode] = 1009;
      this[kCallback](err);
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "node_modules/ws/lib/validation.js"(exports, module) {
    "use strict";
    var { isUtf8 } = __require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = __require("utf-8-validate");
        module.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "node_modules/ws/lib/receiver.js"(exports, module) {
    "use strict";
    var { Writable } = __require("stream");
    var PerMessageDeflate2 = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxBufferedChunks = options.maxBufferedChunks | 0;
        this._maxFragments = options.maxFragments | 0;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._headIndex = 0;
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._numFragments = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._errored || this._opcode === 8 && this._state === GET_INFO) {
          cb();
          return;
        }
        if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
          cb(
            this.createError(
              RangeError,
              "Too many buffered chunks",
              false,
              1008,
              "WS_ERR_TOO_MANY_BUFFERED_PARTS"
            )
          );
          return;
        }
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        const head = this._buffers[this._headIndex];
        if (n === head.length) {
          this._headIndex++;
          if (!this._fin && !this._compressed && this._state === GET_DATA && head.length !== head.buffer.byteLength) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(head);
            return dst2;
          }
          return head;
        }
        if (n < head.length) {
          this._buffers[this._headIndex] = new FastBuffer(
            head.buffer,
            head.byteOffset + n,
            head.length - n
          );
          if (!this._fin && !this._compressed && this._state === GET_DATA) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(new Uint8Array(head.buffer, head.byteOffset, n));
            return dst2;
          }
          return new FastBuffer(head.buffer, head.byteOffset, n);
        }
        let dst;
        if (!this._fin && !this._compressed && this._state === GET_DATA) {
          dst = Buffer.allocUnsafeSlow(n);
        } else {
          dst = Buffer.allocUnsafe(n);
        }
        do {
          const buf = this._buffers[this._headIndex];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(buf, offset);
            this._headIndex++;
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[this._headIndex] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Flushes already consumed buffers.
       *
       * @private
       */
      flushConsumedBuffers() {
        if (this._headIndex === 0) return;
        this._buffers.splice(0, this._headIndex);
        this._headIndex = 0;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this.flushConsumedBuffers();
              this._loop = false;
              return;
          }
        } while (this._loop);
        this.flushConsumedBuffers();
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        let buf = this._buffers[this._headIndex];
        if (buf.length > 2) {
          this._bufferedBytes -= 2;
          this._buffers[this._headIndex] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + 2,
            buf.length - 2
          );
        } else {
          buf = this.consume(2);
        }
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate2.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        this._mask = void 0;
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
          const error = this.createError(
            RangeError,
            "Too many message fragments",
            false,
            1008,
            "WS_ERR_TOO_MANY_BUFFERED_PARTS"
          );
          cb(error);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._numFragments = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module.exports = Receiver2;
  }
});

// node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "node_modules/ws/lib/sender.js"(exports, module) {
    "use strict";
    var { Duplex } = __require("stream");
    var { randomFillSync } = __require("crypto");
    var {
      types: { isUint8Array }
    } = __require("util");
    var PerMessageDeflate2 = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = /* @__PURE__ */ Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) {
          return dataLength ? [target, data] : [target];
        }
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (!dataLength) return [target];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else if (isUint8Array(data)) {
            buf.set(data, 2);
          } else {
            throw new TypeError("Second argument must be a string or a Uint8Array");
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "node_modules/ws/lib/event-target.js"(exports, module) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = /* @__PURE__ */ Symbol("kCode");
    var kData = /* @__PURE__ */ Symbol("kData");
    var kError = /* @__PURE__ */ Symbol("kError");
    var kMessage = /* @__PURE__ */ Symbol("kMessage");
    var kReason = /* @__PURE__ */ Symbol("kReason");
    var kTarget = /* @__PURE__ */ Symbol("kTarget");
    var kType = /* @__PURE__ */ Symbol("kType");
    var kWasClean = /* @__PURE__ */ Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "node_modules/ws/lib/extension.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function push(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start, end);
            if (code === 44) {
              push(offers, name, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push(params, header.slice(start, end), true);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push(params, paramName, value);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start, end);
      if (extensionName === void 0) {
        push(offers, token, params);
      } else {
        if (paramName === void 0) {
          push(params, token, true);
        } else if (mustUnescape) {
          push(params, paramName, token.replace(/\\/g, ""));
        } else {
          push(params, paramName, token);
        }
        push(offers, extensionName, params);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension2) => {
        let configurations = extensions[extension2];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension2].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module.exports = { format, parse };
  }
});

// node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "node_modules/ws/lib/websocket.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var https = __require("https");
    var http = __require("http");
    var net = __require("net");
    var querystring = __require("querystring");
    var tls = __require("tls");
    var { randomBytes, createHash } = __require("crypto");
    var { Duplex, Readable } = __require("stream");
    var { URL } = __require("url");
    var PerMessageDeflate2 = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      CLOSE_TIMEOUT,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var kAborted = /* @__PURE__ */ Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            if (!options || options.protocols === void 0) {
              protocols = [];
            } else if (Array.isArray(options.protocols)) {
              protocols = options.protocols;
            } else {
              protocols = [options.protocols];
            }
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              if (options.protocols === void 0) {
                protocols = [];
              } else if (Array.isArray(options.protocols)) {
                protocols = options.protocols;
              } else {
                protocols = [options.protocols];
              }
            } else {
              protocols = [protocols];
            }
          }
          options = initAsClient(this, address, protocols, options);
        } else {
          this._isServer = true;
        }
        if (options.autoPong) {
          this._autoPong = true;
          this._autoPongComplete = () => autoPongComplete(this);
          this._pendingAutoPongs = 0;
          this._maxPendingAutoPongs = options.maxPendingAutoPongs | 0;
        }
        this._closeTimeout = options.closeTimeout;
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxBufferedChunks: options.maxBufferedChunks,
          maxFragments: options.maxFragments,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate2.extensionName]) {
          this._extensions[PerMessageDeflate2.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        this._readyState = _WebSocket.CLOSING;
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate2.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module.exports = WebSocket2;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        closeTimeout: CLOSE_TIMEOUT,
        protocolVersion: protocolVersions[1],
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        maxPendingAutoPongs: 60,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        protocols: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL(address);
        } catch {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
        parsedUrl = new URL(parsedUrl);
        parsedUrl.protocol = parsedUrl.protocol === "http:" ? "ws:" : "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes(16).toString("base64");
      const request = isSecure ? https.request : http.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate2({
          ...opts.perMessageDeflate,
          isServer: false,
          maxPayload: opts.maxPayload
        });
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate2.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        const username = querystring.unescape(parsedUrl.username);
        const password = querystring.unescape(parsedUrl.password);
        opts.auth = `${username}:${password}`;
      }
      if (isIpcUrl) {
        const i = opts.path.indexOf(":");
        if (i === -1) {
          opts.socketPath = opts.path;
          opts.path = "";
        } else {
          opts.socketPath = opts.path.slice(0, i);
          opts.path = opts.path.slice(i + 1);
        }
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        try {
          req = websocket._req = request(opts);
        } catch (err) {
          if (websocket._redirects === 0) throw err;
          emitErrorAndClose(websocket, err);
          return;
        }
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("information", (info) => {
        if (req[kAborted]) return;
        abortHandshake(
          websocket,
          req,
          `Unexpected server response: ${info.statusCode}`
        );
      });
      req.on("response", (res) => {
        if (req[kAborted]) return;
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        if (req[kAborted]) return;
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate2.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate2.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxBufferedChunks: opts.maxBufferedChunks,
          maxFragments: opts.maxFragments,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
      return opts;
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeCode = code;
      if (reason.length === 0) {
        websocket._closeMessage = EMPTY_BUFFER;
      } else {
        websocket._closeMessage = Buffer.allocUnsafeSlow(reason.length);
        websocket._closeMessage.set(reason);
      }
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong && websocket.readyState === WebSocket2.OPEN) {
        if (websocket._maxPendingAutoPongs > 0 && websocket._pendingAutoPongs >= websocket._maxPendingAutoPongs) {
          websocket.terminate();
        } else {
          websocket._pendingAutoPongs++;
          websocket.pong(data, !this._isServer, websocket._autoPongComplete);
        }
      }
      websocket.emit("ping", data);
    }
    function autoPongComplete(websocket) {
      websocket._pendingAutoPongs--;
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        websocket._closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
        const chunk = this.read(this._readableState.length);
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "node_modules/ws/lib/stream.js"(exports, module) {
    "use strict";
    var WebSocket2 = require_websocket();
    var { Duplex } = __require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module.exports = createWebSocketStream2;
  }
});

// node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "node_modules/ws/lib/subprotocol.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module.exports = { parse };
  }
});

// node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "node_modules/ws/lib/websocket-server.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var http = __require("http");
    var { Duplex } = __require("stream");
    var { createHash } = __require("crypto");
    var extension2 = require_extension();
    var PerMessageDeflate2 = require_permessage_deflate();
    var subprotocol2 = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Number} [options.closeTimeout=30000] Duration in milliseconds to
       *     wait for the closing handshake to finish after `websocket.close()` is
       *     called
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxBufferedChunks=262144] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=16384] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Number} [options.maxPendingAutoPongs=60] The maximum number of
       *     pending automatic pongs
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxBufferedChunks: 256 * 1024,
          maxFragments: 16 * 1024,
          maxPayload: 100 * 1024 * 1024,
          maxPendingAutoPongs: 60,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          closeTimeout: CLOSE_TIMEOUT,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http.createServer((req, res) => {
            const body = http.STATUS_CODES[426];
            res.writeHead(426, {
              Connection: "Upgrade",
              "Content-Length": body.length,
              "Content-Type": "text/plain",
              Upgrade: "websocket"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message, {
            Allow: "GET"
          });
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== "13" && version !== "8") {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol2.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate2({
            ...this.options.perMessageDeflate,
            isServer: true,
            maxPayload: this.options.maxPayload
          });
          try {
            const offers = extension2.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate2.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate2.extensionName]);
              extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === "8" ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest = createHash("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate2.extensionName]) {
          const params = extensions[PerMessageDeflate2.extensionName].params;
          const value = extension2.format({
            [PerMessageDeflate2.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxBufferedChunks: this.options.maxBufferedChunks,
          maxFragments: this.options.maxFragments,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module.exports = WebSocketServer2;
    function addListeners(server, map) {
      for (const event of Object.keys(map)) server.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message, headers);
      }
    }
  }
});

// src/server/index.js
import os from "node:os";
import path4 from "node:path";

// node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// src/server/state.js
import fs from "node:fs";
import path2 from "node:path";

// src/server/protocol.js
import path from "node:path";

// src/shared.js
var WS_PATH = "/snow-terminal/ws";
var PROTOCOL_VERSION = 1;
var DEFAULT_COLS = 80;
var DEFAULT_ROWS = 24;
var MIN_COLS = 20;
var MIN_ROWS = 3;
var MAX_COLS = 500;
var MAX_ROWS = 200;
var MAX_TITLE_LENGTH = 120;
var MAX_INPUT_CHARS = 128 * 1024;
var DEFAULT_SCROLLBACK_LINES = 5e3;
var DEFAULT_MAX_TABS = 16;
var TAB_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
function normalizeSize(cols, rows) {
  if (cols === void 0 && rows === void 0) return { cols: DEFAULT_COLS, rows: DEFAULT_ROWS };
  if (!Number.isSafeInteger(cols) || !Number.isSafeInteger(rows)) return null;
  return {
    cols: Math.min(MAX_COLS, Math.max(MIN_COLS, cols)),
    rows: Math.min(MAX_ROWS, Math.max(MIN_ROWS, rows))
  };
}
function normalizeTitle(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const length = [...trimmed].length;
  if (length === 0 || length > MAX_TITLE_LENGTH) return null;
  return trimmed;
}
function isTabId(value) {
  return typeof value === "string" && TAB_ID_PATTERN.test(value);
}

// src/server/protocol.js
var MAX_FRAME_BYTES = 1024 * 1024;
var SLOW_CLIENT_BYTES = 4 * 1024 * 1024;
var HEARTBEAT_INTERVAL_MS = 3e4;
var DEFAULT_HISTORY_BYTES = 1024 * 1024;
var MIN_HISTORY_BYTES = 64 * 1024;
var MAX_HISTORY_BYTES = 16 * 1024 * 1024;
var MAX_MAX_TABS = 64;
var DEFAULT_DISPOSE_GRACE_MS = 1500;
function isAbsolutePath(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 4096 && path.isAbsolute(value);
}
function normalizeConfig(config, defaultStateDir2) {
  const source = config !== null && typeof config === "object" ? config : {};
  const clampInt = (value, fallback, min, max) => typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max ? value : fallback;
  return {
    stateDir: typeof source.stateDir === "string" && source.stateDir.trim() !== "" ? path.resolve(source.stateDir) : defaultStateDir2,
    maxScrollbackBytes: clampInt(
      source.maxScrollbackBytes,
      DEFAULT_HISTORY_BYTES,
      MIN_HISTORY_BYTES,
      MAX_HISTORY_BYTES
    ),
    scrollbackLines: clampInt(source.scrollbackLines, DEFAULT_SCROLLBACK_LINES, 100, 1e5),
    maxTabs: clampInt(source.maxTabs, DEFAULT_MAX_TABS, 1, MAX_MAX_TABS),
    disposeGraceMs: clampInt(source.disposeGraceMs, DEFAULT_DISPOSE_GRACE_MS, 100, 3e4)
  };
}

// src/server/state.js
var STATE_VERSION = 1;
function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, data, { mode: 384 });
  try {
    fs.renameSync(tmp, file);
    try {
      fs.chmodSync(file, 384);
    } catch {
    }
  } catch (error) {
    try {
      fs.unlinkSync(tmp);
    } catch {
    }
    throw error;
  }
}
var TabStore = class {
  /**
   * @param {{dir: string, logger?: {warn?: Function, error?: Function, info?: Function}}} options
   */
  constructor({ dir, logger }) {
    this.dir = dir;
    this.historyDir = path2.join(dir, "history");
    this.stateFile = path2.join(dir, "state.json");
    this.logger = logger;
  }
  /** Create the directory layout, restricting it to the current user. */
  prepare() {
    fs.mkdirSync(this.dir, { recursive: true, mode: 448 });
    fs.mkdirSync(this.historyDir, { recursive: true, mode: 448 });
    for (const dir of [this.dir, this.historyDir]) {
      try {
        fs.chmodSync(dir, 448);
      } catch {
      }
    }
  }
  /**
   * Load persisted tabs and their history. Corrupt state is moved aside and
   * treated as empty so a bad JSON document never prevents the plugin loading.
   * @param {(id: string) => Buffer} [readHistory]
   * @returns {{nextTitle: number, tabs: Array<Record<string, any>>}}
   */
  load(readHistory) {
    let raw;
    try {
      raw = fs.readFileSync(this.stateFile, "utf8");
    } catch (error) {
      if (error?.code !== "ENOENT") this.logger?.warn?.("[snow-terminal] could not read state.json:", error);
      return { nextTitle: 1, tabs: [] };
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      this._quarantine("state.json does not contain valid JSON");
      return { nextTitle: 1, tabs: [] };
    }
    if (parsed === null || typeof parsed !== "object" || parsed.version !== STATE_VERSION || !Array.isArray(parsed.tabs)) {
      this._quarantine(`unsupported state version ${String(parsed?.version)}`);
      return { nextTitle: 1, tabs: [] };
    }
    const tabs = [];
    for (const entry of parsed.tabs) {
      if (entry === null || typeof entry !== "object") continue;
      if (typeof entry.id !== "string" || !TAB_ID_PATTERN.test(entry.id)) continue;
      if (typeof entry.cwd !== "string" || !path2.isAbsolute(entry.cwd)) continue;
      if (typeof entry.title !== "string") continue;
      const title = entry.title.trim();
      if (title === "" || [...title].length > 120) continue;
      if (tabs.some((tab) => tab.id === entry.id)) continue;
      const status = entry.status === "exited" ? "exited" : "dormant";
      let history = Buffer.alloc(0);
      if (typeof readHistory === "function") {
        try {
          history = readHistory(entry.id);
        } catch (error) {
          this.logger?.warn?.(`[snow-terminal] could not read history for ${entry.id}:`, error);
        }
      }
      tabs.push({
        id: entry.id,
        title,
        cwd: entry.cwd,
        shell: typeof entry.shell === "string" ? entry.shell : null,
        createdAt: Number.isFinite(entry.createdAt) ? entry.createdAt : Date.now(),
        status,
        exitCode: Number.isFinite(entry.exitCode) ? entry.exitCode : null,
        exitSignal: typeof entry.exitSignal === "string" ? entry.exitSignal : null,
        error: typeof entry.error === "string" ? entry.error : null,
        cols: Number.isSafeInteger(entry.cols) ? entry.cols : 80,
        rows: Number.isSafeInteger(entry.rows) ? entry.rows : 24,
        truncated: entry.truncated === true,
        history
      });
    }
    const nextTitle = Number.isSafeInteger(parsed.nextTitle) && parsed.nextTitle >= 1 ? parsed.nextTitle : 1;
    return { nextTitle, tabs };
  }
  /**
   * @param {readonly Record<string, any>[]} tabs - tab records with persisted fields.
   * @param {number} nextTitle
   */
  saveState(tabs, nextTitle) {
    const document = {
      version: STATE_VERSION,
      nextTitle,
      tabs: tabs.map((tab) => ({
        id: tab.id,
        title: tab.title,
        cwd: tab.cwd,
        shell: tab.shell ?? null,
        createdAt: tab.createdAt,
        status: tab.status === "exited" ? "exited" : "dormant",
        exitCode: tab.exitCode ?? null,
        exitSignal: tab.exitSignal ?? null,
        error: tab.error ?? null,
        cols: tab.cols ?? 80,
        rows: tab.rows ?? 24,
        truncated: tab.truncated === true
      }))
    };
    writeAtomic(this.stateFile, `${JSON.stringify(document, null, 2)}
`);
  }
  /**
   * @param {string} id
   * @returns {Buffer}
   */
  readHistory(id) {
    if (!TAB_ID_PATTERN.test(id)) return Buffer.alloc(0);
    const file = path2.join(this.historyDir, `${id}.bin`);
    try {
      return fs.readFileSync(file);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
      return Buffer.alloc(0);
    }
  }
  /**
   * @param {string} id
   * @param {Buffer} data
   */
  saveHistory(id, data) {
    if (!TAB_ID_PATTERN.test(id)) return;
    writeAtomic(path2.join(this.historyDir, `${id}.bin`), data);
  }
  /** @param {string} id */
  deleteHistory(id) {
    if (!TAB_ID_PATTERN.test(id)) return;
    try {
      fs.unlinkSync(path2.join(this.historyDir, `${id}.bin`));
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  /** @param {string} reason */
  _quarantine(reason) {
    this.logger?.warn?.(`[snow-terminal] ${reason}; starting with no restored terminals`);
    try {
      fs.renameSync(this.stateFile, `${this.stateFile}.corrupt-${Date.now()}`);
    } catch {
    }
  }
};

// src/server/hub.js
import { randomUUID } from "node:crypto";
import fs2 from "node:fs";
import path3 from "node:path";

// src/server/ring.js
var OutputRing = class {
  /**
   * @param {number} limitBytes - maximum retained bytes (at least 1 KiB).
   */
  constructor(limitBytes) {
    this.limitBytes = Number.isFinite(limitBytes) && limitBytes >= 1024 ? Math.floor(limitBytes) : 1024 * 1024;
    this._chunks = [];
    this._bytes = 0;
    this.truncated = false;
  }
  /** @returns {number} retained byte count. */
  get bytes() {
    return this._bytes;
  }
  /**
   * Append one PTY chunk. Accepts Buffer or string.
   * @param {Buffer | string} data
   */
  append(data) {
    if (data === void 0 || data === null) return;
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), "utf8");
    if (buf.length === 0) return;
    if (buf.length > this.limitBytes) {
      this.truncated = true;
      this._chunks = [buf.subarray(buf.length - this.limitBytes)];
      this._bytes = this.limitBytes;
      this._alignStart();
      return;
    }
    this._chunks.push(buf);
    this._bytes += buf.length;
    if (this._bytes <= this.limitBytes) return;
    this.truncated = true;
    let excess = this._bytes - this.limitBytes;
    while (excess > 0 && this._chunks.length > 0) {
      const head = this._chunks[0];
      if (head.length <= excess) {
        this._chunks.shift();
        excess -= head.length;
        this._bytes -= head.length;
      } else {
        this._chunks[0] = head.subarray(excess);
        this._bytes -= excess;
        excess = 0;
      }
    }
    this._alignStart();
  }
  /**
   * Best-effort clean start: if a line break occurs near the start of the
   * retained tail, drop through it. Full-screen applications without line
   * breaks keep their raw bytes untouched.
   */
  _alignStart() {
    if (this._chunks.length === 0 || this._bytes < 1024) return;
    const first = this._chunks[0];
    const scan = Math.min(first.length, 512);
    const newline = first.subarray(0, scan).indexOf(10);
    if (newline < 0) return;
    const drop = newline + 1;
    if (drop < first.length) {
      this._chunks[0] = first.subarray(drop);
      this._bytes -= drop;
    } else if (drop === first.length && this._chunks.length > 1) {
      this._chunks.shift();
      this._bytes -= drop;
    }
  }
  /**
   * @returns {Buffer} a detached copy of the retained bytes.
   */
  snapshot() {
    if (this._chunks.length === 0) return Buffer.alloc(0);
    if (this._chunks.length === 1) return Buffer.from(this._chunks[0]);
    return Buffer.concat(this._chunks, this._bytes);
  }
  /** @returns {string} retained bytes decoded as UTF-8. */
  toString() {
    return this.snapshot().toString("utf8");
  }
  /** Forget all content. */
  clear() {
    this._chunks = [];
    this._bytes = 0;
    this.truncated = false;
  }
};

// src/server/hub.js
var CLOSE_GOING_AWAY = 1001;
var CLOSE_POLICY = 1008;
var CLOSE_TRY_AGAIN = 1013;
var WS_OPEN = 1;
var HISTORY_DEBOUNCE_MS = 300;
function isDirectory(cwd) {
  try {
    return fs2.statSync(cwd).isDirectory();
  } catch {
    return false;
  }
}
function requestId(value) {
  return typeof value === "string" || typeof value === "number" ? value : void 0;
}
var TerminalHub = class {
  /**
   * @param {{
   *   subprocess: any,
   *   workingDirectory?: any,
   *   sessions?: any,
   *   logger?: any,
   *   store: import('./state.js').TabStore,
   *   config: {maxScrollbackBytes: number, scrollbackLines: number, maxTabs: number, disposeGraceMs: number},
   * }} options
   */
  constructor({ subprocess, sessions, workingDirectory, logger, store, config }) {
    this.subprocess = subprocess;
    this.sessions = sessions;
    this.workingDirectory = workingDirectory;
    this.logger = logger;
    this.store = store;
    this.config = config;
    this.slowClientBytes = Math.max(SLOW_CLIENT_BYTES, Math.ceil(config.maxScrollbackBytes * 2) + 1024 * 1024);
    this.tabs = /* @__PURE__ */ new Map();
    this.order = [];
    this.clients = /* @__PURE__ */ new Map();
    this.nextTitle = 1;
    this.revision = 0;
    this.clientSeq = 0;
    this.disposed = false;
    this.disposePromise = null;
    this.pendingControllers = /* @__PURE__ */ new Set();
    this.pendingCreates = 0;
    this.pendingTabIds = /* @__PURE__ */ new Set();
    this.pendingTasks = /* @__PURE__ */ new Set();
    this.orphanHandles = /* @__PURE__ */ new Set();
    this.heartbeat = null;
  }
  /** Restore tabs and scrollback from disk. No process is spawned here. */
  load() {
    this.store.prepare();
    const loaded = this.store.load((id) => this.store.readHistory(id));
    this.nextTitle = Math.max(1, loaded.nextTitle);
    let highestDefault = 0;
    for (const meta of loaded.tabs) {
      const match = /^Terminal (\d+)$/.exec(meta.title);
      if (match !== null) highestDefault = Math.max(highestDefault, Number(match[1]));
      const size = normalizeSize(meta.cols, meta.rows) ?? { cols: DEFAULT_COLS, rows: DEFAULT_ROWS };
      const ring = new OutputRing(this.config.maxScrollbackBytes);
      ring.append(meta.history);
      if (meta.truncated === true) ring.truncated = true;
      const tab = {
        id: meta.id,
        title: meta.title,
        cwd: meta.cwd,
        shell: meta.shell,
        createdAt: meta.createdAt,
        status: meta.status === "exited" ? "exited" : "dormant",
        exitCode: meta.exitCode,
        exitSignal: meta.exitSignal,
        error: meta.error,
        handle: null,
        ring,
        size,
        /** @type {Map<string, {client: any, cols: number, rows: number}>} */
        subs: /* @__PURE__ */ new Map(),
        ops: Promise.resolve(),
        closed: false,
        saveTimer: null,
        truncatedPersisted: meta.truncated === true
      };
      this.tabs.set(tab.id, tab);
      this.order.push(tab.id);
    }
    this.nextTitle = Math.max(this.nextTitle, highestDefault + 1);
    this.revision = 1;
    if (this.order.length > 0) {
      this.logger?.info?.(`[snow-terminal] restored ${this.order.length} terminal tab(s) from disk`);
    }
  }
  // -------------------------------------------------------------------------
  // WebSocket client lifecycle
  // -------------------------------------------------------------------------
  startHeartbeat() {
    if (this.heartbeat !== null) return;
    this.heartbeat = setInterval(() => {
      for (const client of [...this.clients.values()]) {
        if (client.closed || client.ws.readyState !== WS_OPEN) continue;
        if (!client.alive) {
          try {
            client.ws.terminate();
          } catch {
          }
          continue;
        }
        client.alive = false;
        try {
          client.ws.ping();
        } catch {
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeat.unref?.();
  }
  stopHeartbeat() {
    if (this.heartbeat !== null) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
  }
  /**
   * Admit one authenticated WebSocket. The caller has already completed DSH
   * route admission, so `peer` is the authenticated owner Peer (or undefined
   * only for an unexpectedly anonymous carrier).
   * @param {import('ws').WebSocket} ws
   * @param {{signal?: AbortSignal} | undefined} peer
   */
  connect(ws, peer) {
    if (this.disposed) {
      try {
        ws.close(CLOSE_GOING_AWAY, "server shutting down");
      } catch {
      }
      return null;
    }
    const client = {
      id: `c${++this.clientSeq}`,
      ws,
      /** @type {Map<string, {cols: number, rows: number}>} */
      subs: /* @__PURE__ */ new Map(),
      closed: false,
      dropped: false,
      alive: true,
      chain: Promise.resolve(),
      peerAbort: null
    };
    this.clients.set(client.id, client);
    ws.on("message", (data, isBinary) => {
      if (isBinary) return;
      client.alive = true;
      this._onMessage(client, data);
    });
    ws.on("close", () => {
      this._dropClient(client);
    });
    ws.on("error", (error) => {
      this.logger?.warn?.(`[snow-terminal] websocket error (${client.id}): ${error?.message ?? error}`);
      try {
        ws.terminate();
      } catch {
      }
    });
    ws.on("pong", () => {
      client.alive = true;
    });
    const signal = peer?.signal;
    if (signal !== void 0) {
      if (signal.aborted) {
        try {
          ws.close(CLOSE_POLICY, "unauthorized");
        } catch {
        }
      } else {
        const onAbort = () => {
          try {
            ws.close(CLOSE_POLICY, "unauthorized");
          } catch {
          }
          try {
            ws.terminate();
          } catch {
          }
        };
        signal.addEventListener("abort", onAbort, { once: true });
        client.peerAbort = { signal, onAbort };
      }
    }
    this._send(client, {
      type: "welcome",
      protocol: PROTOCOL_VERSION,
      clientId: client.id,
      revision: this.revision,
      tabs: this._listMetadata(),
      server: {
        scrollbackLines: this.config.scrollbackLines,
        maxTabs: this.config.maxTabs,
        maxScrollbackBytes: this.config.maxScrollbackBytes
      }
    });
    return client;
  }
  /** @param {any} client */
  _dropClient(client) {
    if (client.dropped) return;
    client.dropped = true;
    client.closed = true;
    if (client.peerAbort !== null) {
      try {
        client.peerAbort.signal.removeEventListener("abort", client.peerAbort.onAbort);
      } catch {
      }
      client.peerAbort = null;
    }
    this.clients.delete(client.id);
    const attached = [...client.subs.keys()];
    client.subs.clear();
    for (const tabId of attached) {
      const tab = this.tabs.get(tabId);
      if (tab === void 0 || tab.closed) continue;
      void this._enqueue(tab, async () => {
        if (tab.closed || this.disposed || !tab.subs.has(client.id)) return;
        tab.subs.delete(client.id);
        await this._reconcileSize(tab);
      }).catch((error) => {
        this.logger?.warn?.(`[snow-terminal] detach cleanup failed for ${tab.id}: ${error?.message ?? error}`);
      });
    }
  }
  /**
   * Serialize operations that can change one tab's process or geometry. Output
   * arrival is not serialized: it is append-only and broadcast to the current
   * subscriber set.
   * @template T
   * @param {any} tab
   * @param {() => Promise<T> | T} task
   * @returns {Promise<T | undefined>}
   */
  _enqueue(tab, task) {
    const run = tab.ops.then(() => {
      if (this.disposed) return void 0;
      return task();
    }, () => {
      if (this.disposed) return void 0;
      return task();
    });
    tab.ops = run.then(() => void 0, () => void 0);
    this.pendingTasks.add(run);
    void run.then(() => this.pendingTasks.delete(run), () => this.pendingTasks.delete(run));
    return run;
  }
  // -------------------------------------------------------------------------
  // Frames
  // -------------------------------------------------------------------------
  /** @returns {Record<string, any>} */
  _meta(tab) {
    return {
      id: tab.id,
      title: tab.title,
      cwd: tab.cwd,
      shell: tab.shell ?? null,
      createdAt: tab.createdAt,
      status: tab.status,
      exitCode: tab.exitCode ?? null,
      exitSignal: tab.exitSignal ?? null,
      error: tab.error ?? null
    };
  }
  _listMetadata() {
    return this.order.map((id) => this._meta(this.tabs.get(id))).filter((meta) => meta !== void 0);
  }
  _syncFrame() {
    return { type: "sync", revision: this.revision, tabs: this._listMetadata() };
  }
  _touch() {
    this.revision += 1;
  }
  _broadcastSync() {
    const frame = this._syncFrame();
    for (const client of [...this.clients.values()]) this._send(client, frame);
  }
  _broadcastSize(tab) {
    if (tab.closed || this.disposed) return;
    const frame = { type: "size", tabId: tab.id, cols: tab.size.cols, rows: tab.size.rows };
    for (const { client } of [...tab.subs.values()]) this._send(client, frame);
  }
  _broadcastOutput(tab, data) {
    if (tab.closed || this.disposed || data.length === 0) return;
    const frame = { type: "output", tabId: tab.id, data };
    for (const { client } of [...tab.subs.values()]) this._send(client, frame);
  }
  _broadcastStatus(tab) {
    if (tab.closed || this.disposed) return;
    const frame = {
      type: "status",
      tabId: tab.id,
      status: tab.status,
      exitCode: tab.exitCode ?? null,
      exitSignal: tab.exitSignal ?? null,
      error: tab.error ?? null,
      cols: tab.size.cols,
      rows: tab.size.rows,
      // A running transition may follow a dormant/exited screen that still
      // holds the last full-screen app's alternate buffer. Clients exit that
      // buffer only if they are actually in it.
      resetAlt: tab.status === "running"
    };
    for (const { client } of [...tab.subs.values()]) this._send(client, frame);
  }
  /**
   * @param {any} client
   * @param {Record<string, unknown>} frame
   * @param {{allowLarge?: boolean}} [options]
   */
  _send(client, frame, options = {}) {
    if (client === null || client === void 0 || client.closed) return;
    const ws = client.ws;
    if (ws.readyState !== WS_OPEN) return;
    if (options.allowLarge !== true && ws.bufferedAmount > this.slowClientBytes) {
      this.logger?.warn?.(`[snow-terminal] closing slow terminal client ${client.id}`);
      try {
        ws.close(CLOSE_TRY_AGAIN, "slow client");
      } catch {
      }
      try {
        ws.terminate();
      } catch {
      }
      return;
    }
    try {
      ws.send(JSON.stringify(frame));
    } catch (error) {
      this.logger?.warn?.(`[snow-terminal] send failed (${client.id}): ${error?.message ?? error}`);
      try {
        ws.terminate();
      } catch {
      }
    }
  }
  _sendError(client, rid, code, message, tabId) {
    const frame = { type: "error", code, message };
    if (rid !== void 0) frame.rid = rid;
    if (tabId !== void 0) frame.tabId = tabId;
    this._send(client, frame);
  }
  _onMessage(client, raw) {
    if (client.closed) return;
    let frame;
    try {
      frame = JSON.parse(Buffer.isBuffer(raw) ? raw.toString("utf8") : String(raw));
    } catch {
      this._sendError(client, void 0, "bad_frame", "Terminal frame is not valid JSON");
      return;
    }
    if (frame === null || typeof frame !== "object" || Array.isArray(frame) || typeof frame.type !== "string") {
      this._sendError(client, void 0, "bad_frame", "Terminal frame must be an object with a string type");
      return;
    }
    client.chain = client.chain.then(() => this._dispatch(client, frame)).catch((error) => {
      this.logger?.error?.(`[snow-terminal] frame handler failed: ${error?.stack ?? error}`);
      if (!client.closed) {
        this._sendError(client, requestId(frame.rid), "internal", error?.message ?? String(error));
      }
    });
  }
  async _dispatch(client, frame) {
    if (client.closed || this.disposed) return;
    switch (frame.type) {
      case "attach":
        await this._handleAttach(client, frame);
        break;
      case "detach":
        await this._handleDetach(client, frame);
        break;
      case "resize":
        await this._handleResize(client, frame);
        break;
      case "input":
        await this._handleInput(client, frame);
        break;
      case "create":
        await this._handleCreate(client, frame);
        break;
      case "restart":
        await this._handleRestart(client, frame);
        break;
      case "close":
        await this._handleClose(client, frame);
        break;
      case "rename":
        await this._handleRename(client, frame);
        break;
      case "sync":
        this._send(client, this._syncFrame());
        break;
      case "ping":
        this._send(client, { type: "pong" });
        break;
      default:
        this._sendError(client, requestId(frame.rid), "unknown_frame", `Unknown terminal frame type: ${String(frame.type)}`);
    }
  }
  // -------------------------------------------------------------------------
  // Geometry
  // -------------------------------------------------------------------------
  /**
   * Minimum dimensions across currently attached clients, optionally replacing
   * one client's current size and/or adding a not-yet-subscribed client.
   * With no attached clients the tab keeps its last authoritative size.
   * @param {any} tab
   * @param {string} [replaceClientId]
   * @param {{cols: number, rows: number}} [extra]
   */
  _effective(tab, replaceClientId, extra) {
    let cols = Infinity;
    let rows = Infinity;
    let any = false;
    for (const [clientId, sub] of tab.subs) {
      if (clientId === replaceClientId) continue;
      cols = Math.min(cols, sub.cols);
      rows = Math.min(rows, sub.rows);
      any = true;
    }
    if (extra !== void 0) {
      cols = Math.min(cols, extra.cols);
      rows = Math.min(rows, extra.rows);
      any = true;
    }
    return any ? { cols, rows } : { cols: tab.size.cols, rows: tab.size.rows };
  }
  /**
   * Apply the recomputed minimum size to a tab and its PTY.
   * @param {any} tab
   * @returns {Promise<boolean>} whether the authoritative size changed.
   */
  async _reconcileSize(tab) {
    if (tab.closed || this.disposed) return false;
    const effective = this._effective(tab);
    if (effective.cols === tab.size.cols && effective.rows === tab.size.rows) return false;
    tab.size = effective;
    if (tab.handle !== null && tab.status === "running") {
      try {
        await tab.handle.resize(effective.cols, effective.rows);
      } catch (error) {
        this.logger?.warn?.(`[snow-terminal] resize failed for ${tab.id}: ${error?.message ?? error}`);
      }
    }
    if (tab.closed || this.disposed) return false;
    this._broadcastSize(tab);
    return true;
  }
  // -------------------------------------------------------------------------
  // Per-tab operations
  // -------------------------------------------------------------------------
  /** @param {unknown} tabId */
  _tab(tabId) {
    if (!isTabId(tabId)) return void 0;
    const tab = this.tabs.get(tabId);
    return tab !== void 0 && !tab.closed ? tab : void 0;
  }
  async _handleAttach(client, frame) {
    const rid = requestId(frame.rid);
    const tab = this._tab(frame.tabId);
    if (tab === void 0) {
      this._sendError(client, rid, "tab_not_found", "Terminal tab does not exist", frame.tabId);
      return;
    }
    const dims = normalizeSize(frame.cols, frame.rows);
    if (dims === null) {
      this._sendError(client, rid, "bad_size", "Terminal size must be integer cols and rows", tab.id);
      return;
    }
    await this._enqueue(tab, async () => {
      if (client.closed) return;
      if (tab.closed || !this.tabs.has(tab.id)) {
        this._sendError(client, rid, "tab_not_found", "Terminal tab no longer exists", tab.id);
        return;
      }
      const effective = this._effective(tab, client.id, dims);
      const changed = effective.cols !== tab.size.cols || effective.rows !== tab.size.rows;
      if (changed) {
        tab.size = effective;
        if (tab.handle !== null && tab.status === "running") {
          try {
            await tab.handle.resize(effective.cols, effective.rows);
          } catch (error) {
            this.logger?.warn?.(`[snow-terminal] resize failed for ${tab.id}: ${error?.message ?? error}`);
          }
        }
      }
      if (this.disposed || client.closed || tab.closed || !this.tabs.has(tab.id)) return;
      tab.subs.set(client.id, { client, cols: dims.cols, rows: dims.rows });
      client.subs.set(tab.id, { cols: dims.cols, rows: dims.rows });
      this._send(client, {
        type: "attached",
        tabId: tab.id,
        ...rid === void 0 ? {} : { rid },
        title: tab.title,
        cwd: tab.cwd,
        shell: tab.shell ?? null,
        status: tab.status,
        exitCode: tab.exitCode ?? null,
        exitSignal: tab.exitSignal ?? null,
        error: tab.error ?? null,
        cols: tab.size.cols,
        rows: tab.size.rows,
        data: tab.ring.toString(),
        truncated: tab.ring.truncated,
        resetAlt: tab.status !== "running"
      }, { allowLarge: true });
      if (changed) this._broadcastSize(tab);
    });
  }
  async _handleDetach(client, frame) {
    const rid = requestId(frame.rid);
    const tab = this._tab(frame.tabId);
    if (tab === void 0) {
      this._send(client, { type: "detached", tabId: frame.tabId, ...rid === void 0 ? {} : { rid } });
      return;
    }
    await this._enqueue(tab, async () => {
      if (tab.closed || !tab.subs.has(client.id)) return;
      tab.subs.delete(client.id);
      client.subs.delete(tab.id);
      await this._reconcileSize(tab);
    });
    this._send(client, { type: "detached", tabId: tab.id, ...rid === void 0 ? {} : { rid } });
  }
  async _handleResize(client, frame) {
    const rid = requestId(frame.rid);
    const tab = this._tab(frame.tabId);
    if (tab === void 0) {
      this._sendError(client, rid, "tab_not_found", "Terminal tab does not exist", frame.tabId);
      return;
    }
    const dims = normalizeSize(frame.cols, frame.rows);
    if (dims === null) {
      this._sendError(client, rid, "bad_size", "Terminal size must be integer cols and rows", tab.id);
      return;
    }
    await this._enqueue(tab, async () => {
      if (tab.closed || client.closed) return;
      const current = client.subs.get(tab.id);
      if (current === void 0) return;
      current.cols = dims.cols;
      current.rows = dims.rows;
      tab.subs.set(client.id, { client, cols: dims.cols, rows: dims.rows });
      await this._reconcileSize(tab);
    });
  }
  async _handleInput(client, frame) {
    const tab = this.tabForInput(frame.tabId);
    if (tab === void 0) {
      if (isTabId(frame.tabId) && this.tabs.has(frame.tabId)) {
        this._sendError(client, requestId(frame.rid), "not_running", "Terminal process is not running", frame.tabId);
      }
      return;
    }
    if (typeof frame.data !== "string") {
      this._sendError(client, requestId(frame.rid), "bad_frame", "Input data must be a string", tab.id);
      return;
    }
    if (frame.data.length > MAX_INPUT_CHARS) {
      this._sendError(client, requestId(frame.rid), "input_too_large", `Input exceeds ${MAX_INPUT_CHARS} characters`, tab.id);
      return;
    }
    if (frame.data.length === 0) return;
    await this._enqueue(tab, async () => {
      if (tab.closed || client.closed || tab.handle === null || tab.status !== "running") return;
      if (!client.subs.has(tab.id)) return;
      try {
        await tab.handle.write(frame.data);
      } catch (error) {
        if (!client.closed) {
          this._sendError(client, requestId(frame.rid), "write_failed", error?.message ?? String(error), tab.id);
        }
      }
    });
  }
  /** @param {unknown} tabId */
  tabForInput(tabId) {
    const tab = this._tab(tabId);
    return tab !== void 0 && tab.status === "running" && tab.handle !== null ? tab : void 0;
  }
  async _handleRename(client, frame) {
    const rid = requestId(frame.rid);
    const tab = this._tab(frame.tabId);
    if (tab === void 0) {
      this._sendError(client, rid, "tab_not_found", "Terminal tab does not exist", frame.tabId);
      return;
    }
    const title = normalizeTitle(frame.title);
    if (title === null) {
      this._sendError(client, rid, "invalid_title", `Title must contain 1\u2013${MAX_TITLE_LENGTH} characters`, tab.id);
      return;
    }
    await this._enqueue(tab, () => {
      if (tab.closed || !this.tabs.has(tab.id)) {
        this._sendError(client, rid, "tab_not_found", "Terminal tab does not exist", frame.tabId);
        return;
      }
      if (tab.title !== title) {
        tab.title = title;
        this._persistState();
        this._touch();
        this._broadcastSync();
      }
      this._send(client, { type: "renamed", tabId: tab.id, title, ...rid === void 0 ? {} : { rid } });
    });
  }
  async _handleCreate(client, frame) {
    const rid = requestId(frame.rid);
    if (this.disposed) {
      this._sendError(client, rid, "shutting_down", "Terminal host is shutting down");
      return;
    }
    const dims = normalizeSize(frame.cols, frame.rows);
    if (dims === null) {
      this._sendError(client, rid, "bad_size", "Terminal size must be integer cols and rows");
      return;
    }
    if (this.tabs.size + this.pendingCreates >= this.config.maxTabs) {
      this._sendError(client, rid, "tab_limit", `At most ${this.config.maxTabs} terminal tabs can be open`);
      return;
    }
    const requestedId = frame.tabId === void 0 ? void 0 : frame.tabId;
    if (requestedId !== void 0) {
      if (!isTabId(requestedId)) {
        this._sendError(client, rid, "invalid_tab_id", "Terminal tab id is invalid");
        return;
      }
      if (this.tabs.has(requestedId) || this.pendingTabIds.has(requestedId)) {
        this._sendError(client, rid, "tab_exists", "Terminal tab already exists", requestedId);
        return;
      }
      this.pendingTabIds.add(requestedId);
    }
    const controller = new AbortController();
    this.pendingControllers.add(controller);
    this.pendingCreates += 1;
    const task = this._doCreate(client, rid, frame, dims, controller.signal, requestedId);
    this.pendingTasks.add(task);
    try {
      await task;
    } finally {
      this.pendingControllers.delete(controller);
      this.pendingCreates -= 1;
      if (requestedId !== void 0) this.pendingTabIds.delete(requestedId);
      this.pendingTasks.delete(task);
    }
  }
  async _doCreate(client, rid, frame, dims, signal, requestedId) {
    let handle;
    let cwd;
    let shell;
    try {
      cwd = this._resolveCwd(frame);
      shell = await this._resolveShell(signal);
      if (this.disposed) throw new Error("terminal host is shutting down");
      handle = await this.subprocess.spawnTerminal({
        argv: [shell.path, ...shell.args],
        cwd,
        cols: dims.cols,
        rows: dims.rows,
        terminalType: "xterm-256color",
        graceMs: this.config.disposeGraceMs,
        signal
      });
      if (this.disposed || signal.aborted) {
        try {
          await handle.terminate();
        } catch {
        }
        throw new Error("terminal host is shutting down");
      }
    } catch (error) {
      if (!this.disposed && !client.closed) {
        this._sendError(client, rid, this._createErrorCode(error), error?.message ?? String(error));
      }
      return;
    }
    if (this.disposed || client.closed) {
      try {
        await handle.terminate();
      } catch {
      }
      return;
    }
    if (this.tabs.size >= this.config.maxTabs) {
      try {
        await handle.terminate();
      } catch {
      }
      this._sendError(client, rid, "tab_limit", `At most ${this.config.maxTabs} terminal tabs can be open`);
      return;
    }
    if (requestedId !== void 0 && this.tabs.has(requestedId)) {
      try {
        await handle.terminate();
      } catch {
      }
      this._sendError(client, rid, "tab_exists", "Terminal tab already exists", requestedId);
      return;
    }
    const tab = {
      id: requestedId ?? randomUUID(),
      title: this._nextDefaultTitle(),
      cwd,
      shell: shell.name,
      createdAt: Date.now(),
      status: "running",
      exitCode: null,
      exitSignal: null,
      error: null,
      handle,
      ring: new OutputRing(this.config.maxScrollbackBytes),
      size: { cols: dims.cols, rows: dims.rows },
      subs: /* @__PURE__ */ new Map(),
      ops: Promise.resolve(),
      closed: false,
      saveTimer: null,
      truncatedPersisted: false
    };
    this.tabs.set(tab.id, tab);
    this.order.push(tab.id);
    this._persistState();
    this._touch();
    this._send(client, { type: "created", tab: this._meta(tab), ...rid === void 0 ? {} : { rid } }, { allowLarge: true });
    this._broadcastSync();
    this._wireProcess(tab, handle);
  }
  /** Default titles restart at 1 once the drawer has no tabs left. */
  _nextDefaultTitle() {
    if (this.tabs.size === 0) this.nextTitle = 1;
    const title = `Terminal ${this.nextTitle}`;
    this.nextTitle += 1;
    return title;
  }
  _createErrorCode(error) {
    const name = error?.name ?? "";
    if (name === "AbortError") return "shutting_down";
    if (name === "SubprocessExecutableNotFoundError") return "shell_not_found";
    if (name === "SubprocessError" && error?.code === "SUBPROCESS_PTY_UNAVAILABLE") return "pty_unavailable";
    return "spawn_failed";
  }
  async _handleRestart(client, frame) {
    const rid = requestId(frame.rid);
    const tab = this._tab(frame.tabId);
    if (tab === void 0) {
      this._sendError(client, rid, "tab_not_found", "Terminal tab does not exist", frame.tabId);
      return;
    }
    const dims = normalizeSize(frame.cols, frame.rows);
    if (dims === null) {
      this._sendError(client, rid, "bad_size", "Terminal size must be integer cols and rows", tab.id);
      return;
    }
    const run = this._enqueue(tab, async () => {
      if (tab.closed || !this.tabs.has(tab.id)) {
        this._sendError(client, rid, "tab_not_found", "Terminal tab does not exist", tab.id);
        return;
      }
      if (tab.status === "running" || tab.handle !== null) {
        this._sendError(client, rid, "already_running", "Terminal process is already running", tab.id);
        return;
      }
      const current = client.subs.get(tab.id);
      if (current === void 0) {
        this._sendError(client, rid, "not_attached", "Attach to the terminal before restarting it", tab.id);
        return;
      }
      if (!isDirectory(tab.cwd)) {
        this._sendError(client, rid, "cwd_missing", `Working directory no longer exists: ${tab.cwd}`, tab.id);
        return;
      }
      const previousSize = { cols: tab.size.cols, rows: tab.size.rows };
      current.cols = dims.cols;
      current.rows = dims.rows;
      tab.subs.set(client.id, { client, cols: dims.cols, rows: dims.rows });
      const effective = this._effective(tab);
      const controller = new AbortController();
      this.pendingControllers.add(controller);
      let handle;
      let shell;
      try {
        shell = await this._resolveShell(controller.signal);
        handle = await this.subprocess.spawnTerminal({
          argv: [shell.path, ...shell.args],
          cwd: tab.cwd,
          cols: effective.cols,
          rows: effective.rows,
          terminalType: "xterm-256color",
          graceMs: this.config.disposeGraceMs,
          signal: controller.signal
        });
      } catch (error) {
        this.pendingControllers.delete(controller);
        if (!this.disposed && !client.closed) {
          this._sendError(client, rid, this._createErrorCode(error), error?.message ?? String(error), tab.id);
        }
        return;
      }
      this.pendingControllers.delete(controller);
      if (tab.closed || !this.tabs.has(tab.id) || this.disposed) {
        try {
          await handle.terminate();
        } catch {
        }
        return;
      }
      tab.handle = handle;
      tab.shell = path3.basename(shell.path);
      tab.status = "running";
      tab.exitCode = null;
      tab.exitSignal = null;
      tab.error = null;
      tab.size = effective;
      this._persistState();
      this._touch();
      this._broadcastSync();
      this._broadcastStatus(tab);
      if (tab.size.cols !== previousSize.cols || tab.size.rows !== previousSize.rows) {
        this._broadcastSize(tab);
      }
      this._send(client, {
        type: "restarted",
        tabId: tab.id,
        tab: this._meta(tab),
        resetAlt: true,
        ...rid === void 0 ? {} : { rid }
      });
      this._scheduleHistorySave(tab);
      this._wireProcess(tab, handle);
    });
    this.pendingTasks.add(run);
    try {
      await run;
    } finally {
      this.pendingTasks.delete(run);
    }
  }
  async _handleClose(client, frame) {
    const rid = requestId(frame.rid);
    const tabId = frame.tabId;
    const tab = this._tab(tabId);
    if (tab === void 0) {
      this._send(client, { type: "closed", tabId, ...rid === void 0 ? {} : { rid } });
      return;
    }
    await this._enqueue(tab, async () => {
      if (tab.closed || !this.tabs.has(tab.id)) {
        this._send(client, { type: "closed", tabId: tab.id, ...rid === void 0 ? {} : { rid } });
        return;
      }
      tab.closed = true;
      if (tab.saveTimer !== null) {
        clearTimeout(tab.saveTimer);
        tab.saveTimer = null;
      }
      const handle = tab.handle;
      tab.handle = null;
      this.tabs.delete(tab.id);
      this.order = this.order.filter((id) => id !== tab.id);
      for (const sub of tab.subs.values()) sub.client.subs.delete(tab.id);
      tab.subs.clear();
      try {
        this.store.deleteHistory(tab.id);
      } catch (error) {
        this.logger?.warn?.(`[snow-terminal] could not delete history for ${tab.id}: ${error?.message ?? error}`);
      }
      this._persistState();
      this._touch();
      this._broadcastSync();
      this._send(client, { type: "closed", tabId: tab.id, ...rid === void 0 ? {} : { rid } });
      if (handle !== null) {
        this._trackTermination(handle, tab.id, (error) => {
          if (!client.closed) {
            this._sendError(client, rid, "cleanup_failed", `Process cleanup failed: ${error?.message ?? error}`, tab.id);
          }
        });
      }
    });
  }
  /**
   * Await one detached PTY termination without blocking the frame chain.
   * Failures are retained for a retry during disposal instead of being lost.
   * @param {any} handle
   * @param {string} tabId
   * @param {(error: unknown) => void} [onError]
   */
  _trackTermination(handle, tabId, onError) {
    const task = (async () => {
      try {
        await handle.terminate();
      } catch (error) {
        this.orphanHandles.add(handle);
        this.logger?.warn?.(`[snow-terminal] cleanup failed for ${tabId}: ${error?.message ?? error}`);
        try {
          onError?.(error);
        } catch {
        }
      }
    })();
    this.pendingTasks.add(task);
    void task.then(() => this.pendingTasks.delete(task), () => this.pendingTasks.delete(task));
  }
  // -------------------------------------------------------------------------
  // Process wiring
  // -------------------------------------------------------------------------
  _wireProcess(tab, handle) {
    let ended = false;
    let done;
    let streamError = null;
    let scheduled = false;
    const maybeFinish = () => {
      if (scheduled || !ended || done === void 0) return;
      scheduled = true;
      const outcome = {
        exitCode: done.exitCode ?? null,
        exitSignal: done.exitSignal ?? null,
        error: streamError ?? done.error ?? null
      };
      void this._enqueue(tab, () => this._finishExit(tab, handle, outcome)).catch((error) => {
        this.logger?.warn?.(`[snow-terminal] exit handling failed for ${tab.id}: ${error?.message ?? error}`);
      });
    };
    handle.output.on("data", (chunk) => this._onOutput(tab, handle, chunk));
    handle.output.on("end", () => {
      ended = true;
      maybeFinish();
    });
    handle.output.on("error", (error) => {
      this.logger?.warn?.(`[snow-terminal] output stream error for ${tab.id}: ${error?.message ?? error}`);
      streamError = error?.message ?? String(error);
      ended = true;
      maybeFinish();
    });
    handle.done.then((value) => {
      done = {
        exitCode: value?.exitCode ?? null,
        exitSignal: value?.signal ?? null,
        error: null
      };
      maybeFinish();
    }, (error) => {
      done = { exitCode: null, exitSignal: null, error: error?.message ?? String(error) };
      ended = true;
      maybeFinish();
    });
  }
  _onOutput(tab, handle, chunk) {
    if (tab.closed || tab.handle !== handle) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8");
    if (buf.length === 0) return;
    tab.ring.append(buf);
    if (!this.disposed) this._broadcastOutput(tab, buf.toString("utf8"));
    this._scheduleHistorySave(tab);
  }
  async _finishExit(tab, handle, outcome) {
    if (tab.closed || this.disposed || tab.handle !== handle) return;
    tab.handle = null;
    tab.status = "exited";
    tab.exitCode = Number.isFinite(outcome.exitCode) ? outcome.exitCode : null;
    tab.exitSignal = typeof outcome.exitSignal === "string" ? outcome.exitSignal : null;
    tab.error = typeof outcome.error === "string" ? outcome.error : null;
    if (tab.saveTimer !== null) {
      clearTimeout(tab.saveTimer);
      tab.saveTimer = null;
    }
    this._flushHistory(tab);
    this._persistState();
    this._touch();
    this._broadcastSync();
    this._broadcastStatus(tab);
  }
  // -------------------------------------------------------------------------
  // Persistence
  // -------------------------------------------------------------------------
  _scheduleHistorySave(tab) {
    if (tab.closed || this.disposed || tab.saveTimer !== null) return;
    tab.saveTimer = setTimeout(() => {
      tab.saveTimer = null;
      if (tab.closed || this.disposed) return;
      this._flushHistory(tab);
    }, HISTORY_DEBOUNCE_MS);
    tab.saveTimer.unref?.();
  }
  _flushHistory(tab) {
    if (tab.closed) return;
    try {
      this.store.saveHistory(tab.id, tab.ring.snapshot());
    } catch (error) {
      this.logger?.warn?.(`[snow-terminal] could not persist history for ${tab.id}: ${error?.message ?? error}`);
      return;
    }
    if (tab.ring.truncated !== tab.truncatedPersisted) {
      this._persistState();
    }
  }
  _persistState() {
    try {
      const tabs = this.order.map((id) => {
        const tab = this.tabs.get(id);
        return { ...this._meta(tab), cols: tab.size.cols, rows: tab.size.rows, truncated: tab.ring.truncated };
      });
      this.store.saveState(tabs, this.nextTitle);
      for (const tab of this.tabs.values()) tab.truncatedPersisted = tab.ring.truncated;
    } catch (error) {
      this.logger?.warn?.(`[snow-terminal] could not persist tab state: ${error?.message ?? error}`);
    }
  }
  // -------------------------------------------------------------------------
  // Creation helpers
  // -------------------------------------------------------------------------
  /**
   * Prefer the live DSH Session's current working directory, then its original
   * header directory, then a validated client hint (the Session list's
   * projected working directory), then the host process cwd. Only existing
   * directories are accepted, so a removed directory never becomes a spawn cwd.
   * @param {Record<string, any>} frame
   */
  _resolveCwd(frame) {
    if (typeof frame.sessionId === "string" && frame.sessionId.length > 0) {
      try {
        const session = this.sessions?.get?.(frame.sessionId);
        if (session !== void 0) {
          const current = this.workingDirectory?.get?.(session);
          if (typeof current === "string" && isDirectory(current)) return current;
        }
        const cwd = session?.header?.cwd;
        if (typeof cwd === "string" && isDirectory(cwd)) return cwd;
      } catch {
      }
    }
    if (isAbsolutePath(frame.cwd) && isDirectory(frame.cwd)) return frame.cwd;
    return process.cwd();
  }
  /**
   * Resolve the interactive shell the same way DSH's terminal controller does:
   * the subprocess provider's default shell, then a platform fallback.
   * @param {AbortSignal} signal
   * @returns {Promise<{path: string, name: string, args: string[]}>}
   */
  async _resolveShell(signal) {
    let environment;
    try {
      environment = await this.subprocess.terminalEnvironment(signal);
    } catch (error) {
      if (signal.aborted) throw error;
      environment = void 0;
    }
    const platform = environment?.platform ?? (process.platform === "win32" ? "windows" : "posix");
    let shell = environment?.defaultShell;
    if (typeof shell !== "string" || shell.trim() === "") {
      if (platform === "windows") shell = "cmd.exe";
      else if (process.platform === "darwin" && fs2.existsSync("/bin/zsh")) shell = "/bin/zsh";
      else shell = "/bin/sh";
    }
    let resolved = shell;
    if (typeof this.subprocess.resolveExecutable === "function") {
      resolved = await this.subprocess.resolveExecutable(shell, void 0, signal);
    }
    const name = path3.basename(resolved);
    const kind = name.toLowerCase().replace(/\.exe$/u, "");
    const args = kind === "cmd" ? [] : kind === "powershell" || kind === "pwsh" ? ["-NoLogo"] : ["-i"];
    return { path: resolved, name, args };
  }
  // -------------------------------------------------------------------------
  // Disposal
  // -------------------------------------------------------------------------
  /**
   * Persist tabs as dormant, terminate every owned PTY, and release clients.
   * Running processes cannot survive a host shutdown; the history and tabs do.
   */
  dispose() {
    if (this.disposePromise !== null) return this.disposePromise;
    this.disposePromise = this._dispose();
    return this.disposePromise;
  }
  async _dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stopHeartbeat();
    for (const client of [...this.clients.values()]) {
      this._send(client, { type: "closing" });
      try {
        client.ws.close(CLOSE_GOING_AWAY, "server shutting down");
      } catch {
      }
    }
    for (const controller of [...this.pendingControllers]) {
      try {
        controller.abort(new Error("terminal host is shutting down"));
      } catch {
      }
    }
    while (this.pendingTasks.size > 0) {
      await Promise.allSettled([...this.pendingTasks]);
    }
    const tabs = this.order.map((id) => this.tabs.get(id)).filter((tab) => tab !== void 0);
    for (const tab of tabs) {
      if (tab.saveTimer !== null) {
        clearTimeout(tab.saveTimer);
        tab.saveTimer = null;
      }
    }
    await Promise.allSettled(tabs.map(async (tab) => {
      const handle = tab.handle;
      tab.handle = null;
      if (handle === null) return;
      try {
        await handle.terminate();
      } catch (error) {
        this.logger?.warn?.(`[snow-terminal] cleanup failed during shutdown for ${tab.id}: ${error?.message ?? error}`);
      }
    }));
    for (const handle of [...this.orphanHandles]) {
      try {
        await handle.terminate();
      } catch (error) {
        this.logger?.warn?.(`[snow-terminal] orphan cleanup retry failed: ${error?.message ?? error}`);
      }
    }
    this.orphanHandles.clear();
    for (const tab of tabs) {
      if (tab.status === "running") {
        tab.status = "dormant";
        tab.exitCode = null;
        tab.exitSignal = null;
        tab.error = null;
      }
      for (const sub of tab.subs.values()) sub.client.subs.delete(tab.id);
      tab.subs.clear();
      this._flushHistory(tab);
    }
    this._persistState();
    for (const client of [...this.clients.values()]) {
      client.closed = true;
      try {
        client.ws.terminate();
      } catch {
      }
    }
    this.clients.clear();
  }
};

// src/server/index.js
var inject = ["webServer", "subprocess", "sessions", "workingDirectory"];
function defaultStateDir() {
  const fromEnv = process.env.DSH_HOME;
  const home = typeof fromEnv === "string" && fromEnv.trim() !== "" ? path4.resolve(fromEnv) : path4.join(os.homedir(), ".dsh");
  return path4.join(home, "snow-terminal");
}
function apply(ctx, rawConfig) {
  const config = normalizeConfig(rawConfig, defaultStateDir());
  const logger = ctx.logger;
  const store = new TabStore({ dir: config.stateDir, logger });
  const hub = new TerminalHub({
    subprocess: ctx.subprocess,
    sessions: ctx.sessions,
    workingDirectory: ctx.workingDirectory,
    logger,
    store,
    config
  });
  hub.load();
  const wss = new import_websocket_server.default({
    noServer: true,
    clientTracking: true,
    perMessageDeflate: false,
    maxPayload: MAX_FRAME_BYTES
  });
  wss.on("error", (error) => {
    logger?.warn?.(`[snow-terminal] websocket server error: ${error?.message ?? error}`);
  });
  ctx.effect(() => {
    const disposeRoute = ctx.webServer.registerUpgrade({
      path: WS_PATH,
      auth: "required",
      handler: (request, socket, head, peer) => {
        if (peer === void 0 || peer.signal?.aborted === true || peer.principal?.kind !== "owner") {
          try {
            socket.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
          } catch {
          }
          socket.destroy?.();
          return;
        }
        try {
          wss.handleUpgrade(request, socket, head, (ws) => {
            if (hub.disposed) {
              try {
                ws.terminate();
              } catch {
              }
              return;
            }
            hub.connect(ws, peer);
          });
        } catch (error) {
          logger?.warn?.(`[snow-terminal] websocket upgrade failed: ${error?.message ?? error}`);
          try {
            socket.destroy();
          } catch {
          }
        }
      }
    });
    hub.startHeartbeat();
    logger?.info?.(`[snow-terminal] ready at ${WS_PATH}; state: ${config.stateDir}`);
    return async () => {
      disposeRoute?.();
      await hub.dispose();
      for (const ws of wss.clients) {
        try {
          ws.terminate();
        } catch {
        }
      }
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 1e3);
        timer.unref?.();
        try {
          wss.close(() => {
            clearTimeout(timer);
            resolve();
          });
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    };
  }, "snow-terminal: authenticated WebSocket terminal route");
}
export {
  WS_PATH,
  apply,
  defaultStateDir,
  inject
};
