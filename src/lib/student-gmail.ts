import "server-only";

import { createHmac } from "node:crypto";
import { CompactEncrypt, compactDecrypt } from "jose";

function gmailKey(studentId: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is required to protect student contact information.");
  return createHmac("sha256", secret).update(`student-gmail:v1:${studentId}`).digest();
}

export async function encryptStudentGmail(email: string, studentId: string) {
  return new CompactEncrypt(new TextEncoder().encode(email))
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(gmailKey(studentId));
}

export async function readStudentGmail(value: string | null | undefined, studentId: string) {
  if (!value) return "";
  try {
    const { plaintext } = await compactDecrypt(value, gmailKey(studentId), {
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
    });
    return new TextDecoder().decode(plaintext);
  } catch {
    return "";
  }
}
