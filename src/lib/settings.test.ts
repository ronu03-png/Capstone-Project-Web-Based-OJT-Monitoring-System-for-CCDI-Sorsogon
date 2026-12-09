import assert from "node:assert/strict";
import test from "node:test";
import { passwordChangeError } from "./password-change";
import { displayPreferences } from "./display-preferences";

test("display preferences restore only supported values", () => {
  assert.deepEqual(displayPreferences("large", "true"), { textSize: "large", reducedMotion: true });
  assert.deepEqual(displayPreferences("invalid", "invalid"), { textSize: "standard", reducedMotion: false });
  assert.deepEqual(displayPreferences(), { textSize: "standard", reducedMotion: false });
});

test("password changes require current password, confirmation, and a different password", () => {
  assert.ok(passwordChangeError("", "newpassword", "newpassword"));
  assert.ok(passwordChangeError("oldpassword", "short", "short"));
  assert.ok(passwordChangeError("oldpassword", "newpassword", "mismatch"));
  assert.ok(passwordChangeError("oldpassword", "oldpassword", "oldpassword"));
  assert.equal(passwordChangeError("oldpassword", "newpassword", "newpassword"), null);
});

test("password changes enforce bcrypt byte limits without truncating Unicode", () => {
  assert.equal(passwordChangeError("oldpassword", "a".repeat(72), "a".repeat(72)), null);
  assert.ok(passwordChangeError("oldpassword", "a".repeat(73), "a".repeat(73)));
  assert.ok(passwordChangeError("oldpassword", "🔒".repeat(19), "🔒".repeat(19)));
});
