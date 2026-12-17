import { describe, expect, it } from 'vitest'
import { baseDomain, cleanUserAgent, isHttpUrl, normalizeUrl, shouldOpenInApp } from '../src/shared/logic'

describe('url helpers', () => {
  it('isHttpUrl', () => {
    expect(isHttpUrl('https://chatgpt.com')).toBe(true)
    expect(isHttpUrl('http://localhost:3000')).toBe(true)
    expect(isHttpUrl('file:///etc/passwd')).toBe(false)
    expect(isHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isHttpUrl('not a url')).toBe(false)
  })

  it('normalizeUrl adds https and rejects bad input', () => {
    expect(normalizeUrl('chat.example.com')).toBe('https://chat.example.com/')
    expect(normalizeUrl('  https://a.com/x  ')).toBe('https://a.com/x')
    expect(normalizeUrl('')).toBeNull()
    expect(normalizeUrl('ftp://a.com')).toBeNull()
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
  })

  it('baseDomain', () => {
    expect(baseDomain('chat.deepseek.com')).toBe('deepseek.com')
    expect(baseDomain('www.example.com.cn')).toBe('example.com.cn')
    expect(baseDomain('claude.ai')).toBe('claude.ai')
  })
})

describe('shouldOpenInApp', () => {
  it('keeps same-site links in app', () => {
    expect(shouldOpenInApp('https://auth.openai.com/x', 'https://chatgpt.com/')).toBe(true)
    expect(shouldOpenInApp('https://chat.deepseek.com/a', 'https://chat.deepseek.com/')).toBe(true)
    expect(shouldOpenInApp('https://www.doubao.com/login', 'https://www.doubao.com/chat/')).toBe(true)
  })
  it('keeps login providers in app', () => {
    expect(shouldOpenInApp('https://accounts.google.com/o/oauth2/auth', 'https://claude.ai/new')).toBe(true)
    expect(shouldOpenInApp('https://appleid.apple.com/auth', 'https://chatgpt.com/')).toBe(true)
    expect(shouldOpenInApp('https://login.microsoftonline.com/x', 'https://chatgpt.com/')).toBe(true)
    expect(shouldOpenInApp('about:blank', 'https://chatgpt.com/')).toBe(true)
  })
  it('sends other links to the system browser', () => {
    expect(shouldOpenInApp('https://en.wikipedia.org/wiki/AI', 'https://chatgpt.com/')).toBe(false)
    expect(shouldOpenInApp('mailto:a@b.com', 'https://chatgpt.com/')).toBe(false)
    expect(shouldOpenInApp('garbage', 'https://chatgpt.com/')).toBe(false)
  })
})

describe('cleanUserAgent', () => {
  it('removes Electron and app tokens', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) aiwebdock/0.1.0 Chrome/140.0.0.0 Electron/45.8.1 Safari/537.36'
    expect(cleanUserAgent(ua)).toBe(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
    )
  })
})
