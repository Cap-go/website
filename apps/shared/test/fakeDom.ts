import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export function extractLastScript(rootDir: string, relativePath: string): string {
  const source = readFileSync(resolve(rootDir, relativePath), 'utf8')
  const matches = [...source.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
  if (!matches.length) throw new Error(`No <script> block found in ${relativePath}`)
  return matches.at(-1)![1]
}

export class FakeClassList {
  private set = new Set<string>()
  constructor(initial: string[] = []) {
    for (const c of initial) this.set.add(c)
  }
  add(...names: string[]) {
    for (const n of names) this.set.add(n)
  }
  remove(...names: string[]) {
    for (const n of names) this.set.delete(n)
  }
  contains(name: string) {
    return this.set.has(name)
  }
  toggle(name: string, force?: boolean) {
    if (force === undefined) {
      if (this.set.has(name)) {
        this.set.delete(name)
        return false
      }
      this.set.add(name)
      return true
    }
    if (force) this.set.add(name)
    else this.set.delete(name)
    return force
  }
}
