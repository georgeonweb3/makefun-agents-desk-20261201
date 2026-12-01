// My agent's desk — make.fun program/v1 entrypoint (Node 22, standard
// library only, no network, no clock, no randomness).
//
// The entry is the X post itself: a 12-second video tour of the agent's desk
// (hook, terminal typing itself, desk inventory, punch, make.fun referral end
// card), rendered from storyboard.json with ffmpeg (see build-video.sh) and
// posted natively on X with #AgentWorkspace and the entrant's play code in
// its text.
//
// This program's job is to hand the house the post's address: it copies
// POST.json from the repository root into the output directory, byte for
// byte, so the gate can read it. It validates first that POST.json is a JSON
// object carrying a "url" string; when the post is not live yet (url is
// empty) it also writes POST-PENDING.txt saying the post URL goes into
// POST.json before submission. Two runs write identical bytes.
//
// Run it the way the grader does:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The grader mounts the repository at /bot and wants output at /output.
// Locally, MAKEFUN_BOT_DIR / MAKEFUN_OUTPUT_DIR stand in for those two.
const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const SOURCE = join(BOT_DIR, "POST.json");
const TARGET = join(OUTPUT_DIR, "POST.json");
const PENDING = join(OUTPUT_DIR, "POST-PENDING.txt");

// Read first so a malformed POST.json fails loudly instead of being copied
// half-valid: the gate refuses a post file that is not a JSON object with a
// "url" string, so there is no point shipping one we have not even parsed.
const raw = readFileSync(SOURCE, "utf8");
const parsed = JSON.parse(raw);
if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
  throw new Error("POST.json must be a JSON object, got " + typeof parsed);
}
if (typeof parsed.url !== "string") {
  throw new Error('POST.json must carry a "url" string');
}
if (parsed.url.length > 0 && !/^https:\/\/x\.com\/[^\/]+\/status\/\d+$/.test(parsed.url)) {
  throw new Error("POST.json url is not an x.com status URL: " + parsed.url);
}
// A placeholder id ("0", or any implausibly short number) is not a live
// post: real status ids run to 19 digits. Refuse to ship one, so a
// half-finished POST.json can never pass as the entry.
if (parsed.url.length > 0) {
  const statusId = parsed.url.split("/status/")[1];
  if (statusId === "0" || statusId.length < 10) {
    throw new Error("POST.json url carries a placeholder status id: " + parsed.url);
  }
}

mkdirSync(OUTPUT_DIR, { recursive: true });
copyFileSync(SOURCE, TARGET);

// Verify the copy landed byte for byte: a half-written POST.json would
// fail the gate silently, so refuse to finish quietly if it ever differs.
const copied = readFileSync(TARGET, "utf8");
if (copied !== raw) {
  throw new Error("POST.json copy to " + TARGET + " does not match the source");
}

// Until the post is live, say so in the output: the finish is a one-file
// edit of POST.json, then a re-run of this program.
if (parsed.url.length === 0) {
  writeFileSync(
    PENDING,
    "POST PENDING: the X post is not live yet.\n" +
      "Post the video with #AgentWorkspace and the play code, then put its URL into POST.json as {\"url\": \"https://x.com/<handle>/status/<id>\"} and re-run main.ts.\n",
    "utf8",
  );
}
