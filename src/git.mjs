// Read-only Git helpers. Never mutates the repository.
import { execFile } from "node:child_process"
import path from "node:path"

async function git(cwd, args) {
  return new Promise((resolve) => {
    execFile("git", args, { cwd, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) resolve({ ok: false, stdout: "", stderr: String(stderr || err.message).trim() })
      else resolve({ ok: true, stdout, stderr })
    })
  })
}

export async function gitStatus(cwd) {
  // Porcelain v1, excluded .teamwork/ paths. Tracks staged, unstaged, and untracked (??) entries.
  const { ok, stdout } = await git(cwd, ["status", "--porcelain=v1", "-uall", "--", ".", ":(exclude).teamwork"])
  if (!ok) return { ok: false, files: [], raw: "" }
  const lines = stdout.split(/\r?\n/).filter(Boolean)
  const files = []
  for (const line of lines) {
    const file = line.slice(3).trim().replace(/\\/g, "/")
    if (file) files.push(file)
  }
  return { ok: true, files, raw: stdout }
}

export async function gitHead(cwd) {
  const { ok, stdout } = await git(cwd, ["rev-parse", "HEAD"])
  return ok ? stdout.trim() : null
}

export async function gitCommitExists(cwd, hash) {
  const { ok } = await git(cwd, ["cat-file", "-t", hash])
  return ok
}

export async function gitLog(cwd, limit = 20) {
  const { ok, stdout } = await git(cwd, ["log", `-${limit}`, "--oneline", "--format=%H%n%s"])
  if (!ok) return []
  const out = []
  const lines = stdout.split(/\r?\n/).filter(Boolean)
  for (let i = 0; i < lines.length; i += 2) out.push({ hash: lines[i], subject: lines[i + 1] ?? "" })
  return out
}

export async function gitDiff(cwd) {
  const { ok, stdout } = await git(cwd, ["diff", "--stat"])
  return ok ? stdout.trim() : ""
}
