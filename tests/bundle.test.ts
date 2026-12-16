import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT_DIR = resolve(import.meta.dirname, '..')

describe('Built DSH plugin bundle & manifest contract', () => {
  it('declares a valid zero-dependency DSH plugin bundle manifest and assets', () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT_DIR, 'package.json'), 'utf8'))
    expect(pkg.name).toBe('dsh-plugin-xqcify')
    expect(pkg.type).toBe('module')
    expect(pkg.main).toBe('lib/index.js')
    expect(pkg.exports['.']).toBe('./lib/index.js')
    expect(pkg.exports['./client']).toBe('./lib/client.js')
    expect(pkg.dependencies).toEqual({})
    expect(pkg.dsh).toEqual({
      manifestVersion: 1,
      bundle: { patch: './cordis.patch.yml' },
      client: { platform: 'web' },
    })

    const patch = readFileSync(resolve(ROOT_DIR, 'cordis.patch.yml'), 'utf8')
    expect(patch).toContain('id: xqcify')
    expect(patch).toContain('name: dsh-plugin-xqcify')

    expect(existsSync(resolve(ROOT_DIR, 'icon.svg'))).toBe(true)
    const enLocale = JSON.parse(readFileSync(resolve(ROOT_DIR, 'locale/en.json'), 'utf8'))
    const zhLocale = JSON.parse(readFileSync(resolve(ROOT_DIR, 'locale/zh.json'), 'utf8'))
    expect(enLocale.meta?.title).toBeTruthy()
    expect(enLocale.meta?.description).toBeTruthy()
    expect(zhLocale.meta?.title).toBeTruthy()
    expect(zhLocale.meta?.description).toBeTruthy()
  })

  it('emits an importable Node ESM Host plugin at lib/index.js', async () => {
    const indexPath = resolve(ROOT_DIR, 'lib/index.js')
    expect(existsSync(indexPath)).toBe(true)
    expect(existsSync(`${indexPath}.map`)).toBe(true)

    const mod = await import(pathToFileURL(indexPath).href)
    expect(mod.name).toBe('xqcify')
    expect(typeof mod.apply).toBe('function')
  })

  it('emits a valid __ModuleLoader__ browser bundle at lib/client.js with stylesheet metadata', () => {
    const clientPath = resolve(ROOT_DIR, 'lib/client.js')
    expect(existsSync(clientPath)).toBe(true)
    expect(existsSync(`${clientPath}.map`)).toBe(true)

    const code = readFileSync(clientPath, 'utf8')
    expect(code.trimEnd()).toMatch(/\/\/# sourceMappingURL=client\.js\.map$/)

    let loadedEntry:
      | {
          id: string
          factory: (req: (id: string) => unknown) => Record<string, unknown>
          meta?: () => { stylesheets?: Record<string, { text: () => string }> }
        }
      | undefined

    const fakeWindow = {
      __ModuleLoader__: {
        load: (entry: NonNullable<typeof loadedEntry>) => {
          loadedEntry = entry
        },
      },
    }

    const runBundle = new Function('window', code)
    runBundle(fakeWindow)

    expect(loadedEntry).toBeDefined()
    expect(loadedEntry?.id).toBe('dsh-plugin-xqcify')

    const requestedExternals: string[] = []
    const exports = loadedEntry!.factory((specifier) => {
      requestedExternals.push(specifier)
      if (specifier === 'react') {
        return {
          createElement: () => null,
          useCallback: (fn: unknown) => fn,
          useEffect: () => {},
          useRef: (v: unknown) => ({ current: v }),
          useState: (v: unknown) => [v, () => {}],
        }
      }
      if (specifier === '@deepseek-ai/dsh-client-ui-primitives') {
        return { Tooltip: undefined }
      }
      throw new Error(`Unexpected non-platform external requested: ${specifier}`)
    })

    expect(requestedExternals.sort()).toEqual([
      '@deepseek-ai/dsh-client-ui-primitives',
      'react',
    ])
    expect(exports.name).toBe('xqcify')
    expect(exports.inject).toEqual(['slots', 'locale', 'connection'])
    expect(typeof exports.apply).toBe('function')

    const stylesheets = loadedEntry?.meta?.().stylesheets
    expect(stylesheets).toBeDefined()
    const cssText = stylesheets?.['src/client/xqcify.css']?.text()
    expect(cssText).toContain('.dsh-xqcify-btn')
    expect(cssText).toContain('.dsh-xqcify-toggle')
    expect(cssText).toContain('dsh-xqcify-pulse')
  })
})
