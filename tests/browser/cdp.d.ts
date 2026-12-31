/* eslint-disable @typescript-eslint/no-explicit-any */
export interface CdpPage {
  targetId: string
  sessionId: string
  send(method: string, params?: Record<string, unknown>): Promise<any>
  on(method: string, fn: (params: any, sessionId?: string) => void): () => void
}

export interface CdpBrowser {
  send(method: string, params?: Record<string, unknown>, sessionId?: string): Promise<any>
  on(method: string, fn: (params: any, sessionId?: string) => void): () => void
  newPage(): Promise<CdpPage>
  closePage(page: CdpPage): Promise<void>
  close(): Promise<void>
}

export function findBrowser(): string | null
export function launchBrowser(options?: {
  headless?: boolean
  userAgent?: string
}): Promise<CdpBrowser>
export function evaluate(
  page: CdpPage,
  expression: string,
  options?: { awaitPromise?: boolean }
): Promise<any>
export function waitFor(
  page: CdpPage,
  expression: string,
  timeoutMs?: number,
  interval?: number
): Promise<any>
export function sanitizeUrl(raw: string): string
export function attachNetworkLog(page: CdpPage, log: unknown[]): void
export function fillAutofillStyle(
  page: CdpPage,
  selector: string,
  value: string
): Promise<boolean>
export function pressEnter(page: CdpPage): Promise<void>
