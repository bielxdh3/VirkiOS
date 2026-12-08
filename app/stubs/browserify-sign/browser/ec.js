'use strict';

// ECDSA over the DER-encoded signatures and ASN.1 keys that parse-asn1 hands to sign.js and verify.js.
var Buffer = require('safe-buffer').Buffer;
var nist = require('@noble/curves/nist');
var secp256k1 = require('@noble/curves/secp256k1').secp256k1;

var CURVES = {
  '1.3.132.0.10': secp256k1,
  '1.2.840.10045.3.1.7': nist.p256,
  '1.3.132.0.34': nist.p384,
  '1.3.132.0.35': nist.p521
};

function curveFor(oid) {
  var curve = CURVES[oid.join('.')];
  if (!curve) { throw new Error('unknown curve ' + oid.join('.')); }
  return curve;
}

// SEC1 asks for a fixed-width scalar, but some encoders drop its leading zeros or add one.
function fixedWidth(scalar, length) {
  var start = 0;
  while (start < scalar.length - 1 && scalar[start] === 0) { start += 1; }
  var trimmed = scalar.subarray(start);
  if (trimmed.length > length) { throw new Error('invalid private key'); }
  return Buffer.concat([Buffer.alloc(length - trimmed.length), trimmed]);
}

// Deterministic (RFC 6979), with s left as computed, like OpenSSL.
function sign(oid, hash, privateKey) {
  var curve = curveFor(oid);
  var scalar = fixedWidth(privateKey, Math.ceil(curve.CURVE.nBitLength / 8));
  return Buffer.from(curve.sign(hash, scalar, { lowS: false }).toBytes('der'));
}

// Throws on a signature that is not DER, so a garbled input stays an error instead of reading as "not valid".
function verify(oid, signature, hash, publicKey) {
  var curve = curveFor(oid);
  curve.Signature.fromDER(signature);
  return curve.verify(signature, hash, publicKey, { lowS: false, format: 'der' });
}

module.exports = {
  sign: sign,
  verify: verify
};
