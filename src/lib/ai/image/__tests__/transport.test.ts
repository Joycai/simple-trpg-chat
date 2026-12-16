import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/security/url-guard', () => ({ validateApiEndpoint: vi.fn(async () => ({ valid: true })) }));
import { validateApiEndpoint } from '@/lib/security/url-guard';
import { downloadImage, requestImage, ImageHttpError, ImagePollError, ImagePreflightError } from '../transport';
import { ImageProviderInput } from '../config';
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
describe('paid image transport boundaries', () => {
  it.each([
    { body: { code: 'DataInspectionFailed', request_id: 'req-body', usage: { image_count: 1 } }, code: 'DataInspectionFailed', usage: { image_count: 1 } },
    { body: { candidates: [], usageMetadata: { totalTokenCount: 123 } }, code: null, usage: { totalTokenCount: 123 } },
    { body: { output: { code: 'InvalidResult' }, usage: { output_tokens: 12 } }, code: 'InvalidResult', usage: { output_tokens: 12 } },
  ])('retains metadata when HTTP 200 has no usable image: $code', async ({ body, code, usage }) => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(body), { headers: { 'x-request-id': 'req-header' } }));
    vi.stubGlobal('fetch', fetch);
    const config = ImageProviderInput.parse({ name: 'test', modelType: 'gpt-image-2', model: 'gpt-image-2', protocol: 'openai-images', apiEndpoint: 'https://example.com/v1', size: '1024x1024', ratePerImage: 0 });
    await expect(requestImage(config, 'portrait', 'secret', AbortSignal.timeout(1000))).rejects.toMatchObject({ status: 200, rawUsage: usage, requestId: 'req-header', providerCode: code });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('does not retry an ambiguous upstream failure', async () => {
    const fetch = vi.fn(async () => new Response('upstream unavailable', { status: 503 })); vi.stubGlobal('fetch', fetch);
    const config = ImageProviderInput.parse({ name: 'test', modelType: 'gpt-image-2', model: 'gpt-image-2', protocol: 'openai-images', apiEndpoint: 'https://example.com/v1', size: '1024x1024', ratePerImage: 0 });
    await expect(requestImage(config, 'portrait', 'secret', AbortSignal.timeout(1000))).rejects.toThrow('503');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]).toEqual(['https://example.com/v1/images/generations', expect.objectContaining({ redirect: 'error' })]);
  });
  it('preserves error usage, request ID and provider code without retrying', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ error: { code: 'upstream_failed' }, usage: { output_tokens: 123 } }), { status: 502, headers: { 'x-request-id': 'req-1' } }));
    vi.stubGlobal('fetch', fetch);
    const config = ImageProviderInput.parse({ name: 'test', modelType: 'gpt-image-2', model: 'gpt-image-2', protocol: 'openai-images', apiEndpoint: 'https://example.com/v1', size: '1024x1024', ratePerImage: 0 });
    await expect(requestImage(config, 'portrait', 'secret', AbortSignal.timeout(1000))).rejects.toMatchObject({ status: 502, rawUsage: { output_tokens: 123 }, requestId: 'req-1', providerCode: 'upstream_failed' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('downloads artifacts with no provider credentials and blocks redirects', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('image')); vi.stubGlobal('fetch', fetch);
    await downloadImage({ url: 'https://cdn.example.com/a.png' }, AbortSignal.timeout(1000));
    expect(fetch).toHaveBeenCalledWith('https://cdn.example.com/a.png', expect.objectContaining({ method: 'GET', redirect: 'error' }));
    expect(fetch.mock.calls[0][1]).not.toHaveProperty('headers');
  });
  it('identifies a blocked paid request as definitely not sent', async () => {
    vi.mocked(validateApiEndpoint).mockResolvedValueOnce({ valid: false, error: 'blocked' });
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    const config = ImageProviderInput.parse({ name: 'test', modelType: 'gpt-image-2', model: 'gpt-image-2', protocol: 'openai-images', apiEndpoint: 'https://example.com/v1', size: '1024x1024', ratePerImage: 2 });
    await expect(requestImage(config, 'portrait', 'secret', AbortSignal.timeout(1000))).rejects.toBeInstanceOf(ImagePreflightError);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('blocks private destinations before fetching', async () => {
    vi.mocked(validateApiEndpoint).mockResolvedValueOnce({ valid: false, error: 'blocked' });
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    await expect(downloadImage({ url: 'https://127.0.0.1/image' }, AbortSignal.timeout(1000))).rejects.toThrow('Blocked');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('submits DashScope async once and polls task status until SUCCEEDED', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ output: { task_id: 'task-abc', task_status: 'PENDING' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ output: { task_id: 'task-abc', task_status: 'RUNNING' } })))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        output: { task_id: 'task-abc', task_status: 'SUCCEEDED', results: [{ url: 'https://cdn.example/out.png' }] },
        usage: { image_count: 1 },
      })));
    vi.stubGlobal('fetch', fetch);
    const config = ImageProviderInput.parse({ name: 'wan', modelType: 'wan2.7-image-pro', model: 'wan2.7-image-pro', protocol: 'dashscope-async', apiEndpoint: 'https://dashscope.aliyuncs.com/api/v1', size: '2K', ratePerImage: 1 });
    const result = await requestImage(config, 'portrait', 'secret', AbortSignal.timeout(5000), { pollIntervalMs: 1, maxPollIntervalMs: 2 });
    expect(result).toEqual({ sources: [{ url: 'https://cdn.example/out.png' }], rawUsage: { image_count: 1 } });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls[0][0]).toBe('https://dashscope.aliyuncs.com/api/v1/services/aigc/image-generation/generation');
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'POST', redirect: 'error', headers: { Authorization: 'Bearer secret', 'X-DashScope-Async': 'enable' } });
    expect(fetch.mock.calls[1][0]).toBe('https://dashscope.aliyuncs.com/api/v1/tasks/task-abc');
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'GET', redirect: 'error', headers: { Authorization: 'Bearer secret' } });
    expect(validateApiEndpoint).toHaveBeenCalledTimes(3);
  });
  it('recovers from transient poll errors without re-POSTing and retains usage on FAILED task', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ output: { task_id: 'task-fail', task_status: 'PENDING' } })))
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        request_id: 'req-fail',
        output: { task_id: 'task-fail', task_status: 'FAILED' },
        usage: { image_count: 1 },
      }), { headers: { 'x-request-id': 'req-fail' } }));
    vi.stubGlobal('fetch', fetch);
    const config = ImageProviderInput.parse({ name: 'wan', modelType: 'wan2.7-image-pro', model: 'wan2.7-image-pro', protocol: 'dashscope-async', apiEndpoint: 'https://dashscope.aliyuncs.com/api/v1', size: '2K', ratePerImage: 1 });
    await expect(requestImage(config, 'portrait', 'secret', AbortSignal.timeout(5000), { pollIntervalMs: 1, maxPollIntervalMs: 2 })).rejects.toMatchObject({
      status: 200,
      rawUsage: { image_count: 1 },
      requestId: 'req-fail',
      providerCode: 'FAILED',
    });
    expect(fetch.mock.calls.filter(c => c[1]?.method === 'POST')).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('aborts cleanly during async poll sleep without wrapping into ImageResponseError', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ output: { task_id: 'task-abort', task_status: 'PENDING' } })));
    vi.stubGlobal('fetch', fetch);
    const config = ImageProviderInput.parse({ name: 'wan', modelType: 'wan2.7-image-pro', model: 'wan2.7-image-pro', protocol: 'dashscope-async', apiEndpoint: 'https://dashscope.aliyuncs.com/api/v1', size: '2K', ratePerImage: 1 });
    const controller = new AbortController();
    const pending = requestImage(config, 'portrait', 'secret', controller.signal, { pollIntervalMs: 5000, maxPollIntervalMs: 5000 });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    controller.abort(new DOMException('Aborted', 'AbortError'));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('never turns a post-submit poll preflight block into ImagePreflightError', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ output: { task_id: 'task-block', task_status: 'PENDING' } })));
    vi.stubGlobal('fetch', fetch);
    vi.mocked(validateApiEndpoint)
      .mockResolvedValueOnce({ valid: true })
      .mockResolvedValueOnce({ valid: false, error: 'blocked' });
    const config = ImageProviderInput.parse({ name: 'wan', modelType: 'wan2.7-image-pro', model: 'wan2.7-image-pro', protocol: 'dashscope-async', apiEndpoint: 'https://dashscope.aliyuncs.com/api/v1', size: '2K', ratePerImage: 1 });
    const err = await requestImage(config, 'portrait', 'secret', AbortSignal.timeout(5000), { pollIntervalMs: 1, maxPollIntervalMs: 2 }).catch(e => e);
    expect(err).toBeInstanceOf(ImagePollError);
    expect(err).not.toBeInstanceOf(ImagePreflightError);
    expect(err).not.toBeInstanceOf(ImageHttpError);
  });
});
