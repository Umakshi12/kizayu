import express, { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth";
import { PUBLIC_URL } from "../config";
import { HttpError, parse, wrap } from "../util";
import { looksLikeImage, saveBinary, saveImage } from "../services/storage";

export const uploadsRouter = Router();

const ALLOWED = ["jpg", "jpeg", "png", "webp", "heic"];
const MAX_BYTES = 8 * 1024 * 1024;

uploadsRouter.post("/uploads", requireAuth, express.json({ limit: "12mb" }), wrap(async (req, res) => {
  const b = parse(z.object({ data: z.string().min(1), ext: z.string().default("jpg") }), req.body);
  const ext = b.ext.toLowerCase().replace(/^\./, "");
  if (!ALLOWED.includes(ext)) throw new HttpError(400, "Unsupported image type");
  const buf = Buffer.from(b.data.replace(/^data:[^;]+;base64,/, ""), "base64");
  if (buf.length > MAX_BYTES) throw new HttpError(413, "Image is too large (max 8 MB)");
  if (!looksLikeImage(buf)) throw new HttpError(400, "That file isn't a valid image");
  const base = PUBLIC_URL ?? `${req.protocol}://${req.get("host")}`;
  res.status(201).json({ url: await saveImage(buf, ext === "jpeg" ? "jpg" : ext, base) });
}));

// Voice notes for chat. Only real audio files are accepted (checked by their first bytes, not the name).
const AUDIO: Record<string, string> = { m4a: "audio/mp4", aac: "audio/aac", mp3: "audio/mpeg", webm: "audio/webm", wav: "audio/wav", ogg: "audio/ogg" };
export function looksLikeAudio(buf: Buffer) {
  if (buf.length < 12) return false;
  const first4 = buf.subarray(0, 4).toString("latin1");
  return buf.subarray(4, 8).toString("latin1") === "ftyp" // m4a / mp4
    || buf.subarray(0, 4).toString("hex") === "1a45dfa3" // webm
    || buf.subarray(0, 3).toString("latin1") === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) // mp3 / aac
    || first4 === "RIFF" || first4 === "OggS";
}

uploadsRouter.post("/uploads/audio", requireAuth, express.json({ limit: "10mb" }), wrap(async (req, res) => {
  const b = parse(z.object({ data: z.string().min(1), ext: z.string().default("m4a") }), req.body);
  const ext = b.ext.toLowerCase().replace(/^[.]/, "");
  if (!AUDIO[ext]) throw new HttpError(400, "Unsupported audio type");
  const buf = Buffer.from(b.data.replace(/^data:[^;]+;base64,/, ""), "base64");
  if (buf.length > 6 * 1024 * 1024) throw new HttpError(413, "Voice note is too long (max about 5 minutes)");
  if (!looksLikeAudio(buf)) throw new HttpError(400, "That file isn't a valid recording");
  const base = PUBLIC_URL ?? `${req.protocol}://${req.get("host")}`;
  res.status(201).json({ url: await saveBinary(buf, ext, AUDIO[ext], base) });
}));
