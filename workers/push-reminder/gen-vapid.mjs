// Usage: node gen-vapid.mjs <output-file>. Writes an env file (VAPID pair, subject, cron secret) outside git.
// Prints only the public key. Refuses to overwrite: a new pair would orphan every existing subscription.
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const file = process.argv[2];
if (!file) throw new Error("pass the output file path");
const jwk = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" });
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]).toString("base64url");
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, `VAPID_PUBLIC_KEY=${pub}\nVAPID_PRIVATE_KEY=${jwk.d}\nVAPID_SUBJECT=https://nomadswipe.com\nPUSH_CRON_SECRET=${randomBytes(32).toString("hex")}\n`, { flag: "wx", mode: 0o600 });
console.log("VAPID_PUBLIC_KEY=" + pub);
