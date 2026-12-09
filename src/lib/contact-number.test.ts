import assert from "node:assert/strict";
import test from "node:test";
import { contactNumberError } from "./contact-number";

test("accepts 11 digits and preserves the leading zero", () => {
  assert.equal(contactNumberError("09123456789"), null);
});

test("rejects short and long contact numbers", () => {
  for (const value of ["0", "0912345678", "091234567890"]) {
    assert.equal(contactNumberError(value), "Enter exactly 11 digits.");
  }
});

test("rejects letters, punctuation, spaces, and non-ASCII numerals", () => {
  for (const value of ["09#########", "0912345678a", "+639123456789", "0912 3456789", "0912345678\n", "０９１２３４５６７８９"]) {
    assert.ok(contactNumberError(value));
  }
});

test("allows an optional contact number to be left empty", () => {
  assert.equal(contactNumberError(""), null);
});
