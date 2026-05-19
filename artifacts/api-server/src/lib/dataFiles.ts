/**
 * Shared helpers for reading and writing the JSON / JSONL data files
 * in artifacts/api-server/data/ (resolved relative to process.cwd()).
 *
 * process.cwd() == artifacts/api-server/ when the server starts via:
 *   pnpm --filter @workspace/api-server run dev
 */
import { readFile, writeFile, appendFile } from "fs/promises";
import { resolve } from "path";

const DATA_DIR = resolve(process.cwd(), "data");

export function dataPath(filename: string): string {
  return resolve(DATA_DIR, filename);
}

export async function readJsonFile<T>(filename: string): Promise<T> {
  const raw = await readFile(dataPath(filename), "utf-8");
  return JSON.parse(raw) as T;
}

export async function writeJsonFile<T>(filename: string, data: T): Promise<void> {
  await writeFile(dataPath(filename), JSON.stringify(data, null, 2) + "\n", "utf-8");
}

/** Append one JSON object as a newline-delimited record. */
export async function appendJsonlLine(filename: string, data: unknown): Promise<void> {
  await appendFile(dataPath(filename), JSON.stringify(data) + "\n", "utf-8");
}

/**
 * Read up to `limit` lines from a JSONL file (most recent = last N lines).
 * Returns [] when the file does not exist.
 */
export async function readJsonlLines(filename: string, limit = 100): Promise<unknown[]> {
  try {
    const raw = await readFile(dataPath(filename), "utf-8");
    const lines = raw.split("\n").filter((l) => l.trim().length > 0);
    return lines.slice(-limit).map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}
