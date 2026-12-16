/**
 * Minimal in-process HTTP client over fastify.inject() with a cookie jar, or a bearer token. Used by the test
 * suite, the demo seed and the sample company, so all of them go through the real routes, guards and RLS - never
 * a back door.
 */
import { BRAND } from '@oboo/shared';
import type { FastifyInstance } from 'fastify';

export class InjectClient {
  private cookie: string | null = null;

  constructor(
    private readonly app: FastifyInstance,
    private readonly bearer?: string,
  ) {}

  async request<T = any>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown) {
    const res = await this.app.inject({
      method,
      url,
      payload: body === undefined ? undefined : (body as object),
      headers: {
        ...(this.bearer ? { authorization: `Bearer ${this.bearer}` } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(method === 'GET' ? {} : { [BRAND.csrfHeader]: '1' }),
      },
    });
    const setCookie = res.headers['set-cookie'];
    const sid = (Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : []).find((c) =>
      c.startsWith(`${BRAND.sessionCookie}=`),
    );
    if (sid) {
      const value = sid.split(';')[0];
      this.cookie = value.endsWith('=') ? null : value;
    }
    const json = res.body ? (JSON.parse(res.body) as T) : (undefined as T);
    return { status: res.statusCode, body: json };
  }

  /** A GET whose answer is a file, such as a PDF: the status, headers and bytes as they came. */
  async file(url: string) {
    const res = await this.app.inject({
      method: 'GET',
      url,
      headers: {
        ...(this.bearer ? { authorization: `Bearer ${this.bearer}` } : {}),
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
    });
    return { status: res.statusCode, headers: res.headers, bytes: res.rawPayload };
  }

  /** Like request() but throws unless the response is 2xx. */
  async ok<T = any>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    body?: unknown,
  ): Promise<T> {
    const res = await this.request<T>(method, url, body);
    if (res.status >= 300) throw new Error(`${method} ${url} -> ${res.status}: ${JSON.stringify(res.body)}`);
    return res.body;
  }

  get = <T = any>(url: string) => this.ok<T>('GET', url);
  post = <T = any>(url: string, body: unknown = {}) => this.ok<T>('POST', url, body);
  put = <T = any>(url: string, body: unknown = {}) => this.ok<T>('PUT', url, body);
  patch = <T = any>(url: string, body: unknown = {}) => this.ok<T>('PATCH', url, body);
}
