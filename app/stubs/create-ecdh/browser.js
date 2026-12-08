'use strict';

// `crypto.createECDH` for the browser bundle, on top of @noble/curves; sshpk uses it to generate ECDSA keys.
// Replaces the registry package, whose curve library has no patched version (see ../browserify-sign/README.md).
var Buffer = require('safe-buffer').Buffer;
var nist = require('@noble/curves/nist');
var secp256k1 = require('@noble/curves/secp256k1').secp256k1;

var CURVES = {
  secp256k1: secp256k1,
  prime256v1: nist.p256,
  secp256r1: nist.p256,
  p256: nist.p256,
  secp384r1: nist.p384,
  p384: nist.p384,
  secp521r1: nist.p521,
  p521: nist.p521
};

function toBuffer(value, encoding) {
  return Buffer.isBuffer(value) ? value : Buffer.from(value, encoding || 'utf8');
}

function encode(buffer, encoding) {
  return encoding ? buffer.toString(encoding) : buffer;
}

function withoutLeadingZeros(buffer) {
  var start = 0;
  while (start < buffer.length - 1 && buffer[start] === 0) { start += 1; }
  return buffer.subarray(start);
}

function ECDH(name) {
  this.curve = CURVES[name];
  if (!this.curve) { throw new Error('Unknown curve ' + name); }
  this.privateKey = undefined;
  this.publicKey = undefined;
}

ECDH.prototype.generateKeys = function generateKeys(encoding, format) {
  this.setPrivateKey(Buffer.from(this.curve.utils.randomPrivateKey()));
  return this.getPublicKey(encoding, format);
};

ECDH.prototype.computeSecret = function computeSecret(other, inputEncoding, encoding) {
  var point = this.curve.getSharedSecret(this.privateKey, toBuffer(other, inputEncoding), true);
  return encode(Buffer.from(point.subarray(1)), encoding);
};

ECDH.prototype.getPublicKey = function getPublicKey(encoding, format) {
  var point = this.curve.ProjectivePoint.fromHex(this.publicKey);
  var key = Buffer.from(point.toRawBytes(format === 'compressed'));
  if (format === 'hybrid') { key[0] = key[key.length - 1] % 2 ? 7 : 6; }
  return encode(key, encoding);
};

ECDH.prototype.getPrivateKey = function getPrivateKey(encoding) {
  return encode(withoutLeadingZeros(this.privateKey), encoding);
};

ECDH.prototype.setPublicKey = function setPublicKey(publicKey, encoding) {
  this.publicKey = toBuffer(publicKey, encoding);
  return this;
};

ECDH.prototype.setPrivateKey = function setPrivateKey(privateKey, encoding) {
  var scalar = withoutLeadingZeros(toBuffer(privateKey, encoding));
  var length = Math.ceil(this.curve.CURVE.nBitLength / 8);
  if (scalar.length > length) { throw new Error('invalid private key'); }
  this.privateKey = Buffer.concat([Buffer.alloc(length - scalar.length), scalar]);
  this.publicKey = Buffer.from(this.curve.getPublicKey(this.privateKey, false));
  return this;
};

module.exports = function createECDH(name) {
  return new ECDH(name);
};
