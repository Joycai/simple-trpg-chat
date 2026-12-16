import { describe, expect, it } from 'vitest';
import { IMAGE_MODELS, ImageProviderInput, imageSizes, type ImageProviderData } from '../config';
import { buildDashScopeTaskRequest, buildImageRequest, parseDashScopeSubmitResponse, parseDashScopeTaskResponse, parseImageResponse } from '../protocol';
const config = (id: string): ImageProviderData => {
  const model = IMAGE_MODELS.find(m => m.id === id)!;
  return ImageProviderInput.parse({ name: 'Test', modelType: id, model: model.model, protocol: model.protocols[0], apiEndpoint: model.endpoint, size: model.sizes[0], ratePerImage: 1 });
};
describe('image model contracts', () => {
  it.each(IMAGE_MODELS.map(m => m.id))('validates %s defaults and builds a request', id => {
    const c = config(id);
    expect(buildImageRequest(c, 'A TRPG portrait', 'secret').url).toMatch(/^https:/);
    expect(imageSizes(id, c.protocol)).toContain(c.size);
  });
  it('rejects incompatible protocols, invalid sizes, URLs and rates before submission', () => {
    for (const patch of [{ protocol: 'dashscope' }, { size: '90000x90000' }, { ratePerImage: -1 }, { ratePerImage: Infinity }, { apiEndpoint: 'https://user:secret@example.com/v1' }, { apiEndpoint: 'http://example.com/v1' }]) {
      expect(ImageProviderInput.safeParse({ ...config('gpt-image-2'), ...patch }).success).toBe(false);
    }
  });
  it('sends explicit single-image count and native DashScope size, not chat-compatible payload', () => {
    const req = buildImageRequest(config('qwen-image-3.0'), 'portrait', 'key');
    expect(req.url).toBe('https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation');
    expect(req.headers).not.toHaveProperty('X-DashScope-Async');
    expect(req.body).toMatchObject({ input: { messages: [{ role: 'user', content: [{ text: 'portrait' }] }] }, parameters: { n: 1, size: '1024*1024', watermark: false } });
  });
  it('routes wan2.7-image-pro and wan2.7-image through DashScope async image-generation with X-DashScope-Async', () => {
    const proReq = buildImageRequest(config('wan2.7-image-pro'), 'portrait', 'key');
    expect(proReq.url).toBe('https://dashscope.aliyuncs.com/api/v1/services/aigc/image-generation/generation');
    expect(proReq.headers).toHaveProperty('X-DashScope-Async', 'enable');
    expect(proReq.body).toMatchObject({ model: 'wan2.7-image-pro', parameters: { n: 1, size: '2K', watermark: false } });

    const stdConfig = ImageProviderInput.parse({ name: 'Wan', modelType: 'wan2.7-image', model: 'wan2.7-image', protocol: 'dashscope-async', apiEndpoint: 'https://dashscope.aliyuncs.com/api/v1', size: '1024x1024', ratePerImage: 1 });
    const stdReq = buildImageRequest(stdConfig, 'portrait', 'key');
    expect(stdReq.headers).toHaveProperty('X-DashScope-Async', 'enable');
    expect(stdReq.body).toMatchObject({ model: 'wan2.7-image', parameters: { n: 1, size: '1024*1024', watermark: false } });
  });
  it('does not send OpenAI n or quality to Seedream', () => {
    const { body } = buildImageRequest(config('doubao-seedream-5.0-pro'), 'portrait', 'key');
    expect(body).toMatchObject({ size: '1K', watermark: false, response_format: 'b64_json' });
    expect(body).not.toHaveProperty('n'); expect(body).not.toHaveProperty('quality');
  });
  it('uses native Gemini authentication and image generation configuration', () => {
    const req = buildImageRequest(config('nano-banana-2.1'), 'portrait', 'key');
    expect(req.headers).toHaveProperty('x-goog-api-key', 'key');
    expect(req.headers).not.toHaveProperty('Authorization');
    expect(req.body).toHaveProperty('generationConfig', { responseModalities: ['IMAGE'], imageConfig: { imageSize: '1K', aspectRatio: '1:1' } });

    const nb3 = ImageProviderInput.parse({ name: 'NB3', modelType: 'nano-banana-3', model: 'gemini-nano-banana-3', protocol: 'gemini', apiEndpoint: 'https://generativelanguage.googleapis.com/v1beta', size: '8K', ratePerImage: 1 });
    expect(buildImageRequest(nb3, 'portrait', 'key').body).toHaveProperty('generationConfig', { responseModalities: ['IMAGE'], imageConfig: { imageSize: '8K', aspectRatio: '1:1' } });
    expect(imageSizes('gpt-image-2.6-sunburst', 'openai-images')).toContain('1024x1024');
    expect(imageSizes('gpt-image-2.6-flare', 'openai-images')).toContain('1536x1024');
  });
});
describe('image response parsing', () => {
  it('accepts OpenAI/Seedream base64 and URL outputs while retaining raw usage', () => {
    expect(parseImageResponse('openai-images', { data: [{ b64_json: 'YWJj' }, { url: 'https://cdn.example/a.png' }], usage: { output_tokens: 10 } })).toEqual({ sources: [{ base64: 'YWJj' }, { url: 'https://cdn.example/a.png' }], rawUsage: { output_tokens: 10 } });
  });
  it('ignores Gemini thought images', () => {
    const result = parseImageResponse('gemini', { candidates: [{ content: { parts: [{ thought: true, inlineData: { data: 'hidden' } }, { inlineData: { data: 'YWJj', mimeType: 'image/png' } }] } }] });
    expect(result.sources).toEqual([{ base64: 'YWJj' }]); expect(result.rawUsage).toBeNull();
  });
  it('accepts DashScope images without a type discriminator', () => {
    expect(parseImageResponse('dashscope', { output: { choices: [{ message: { content: [{ image: 'https://cdn.example/a.png' }] } }] } }).sources).toEqual([{ url: 'https://cdn.example/a.png' }]);
  });
  it('builds and validates DashScope async submit, poll, and task URL requests', () => {
    expect(buildDashScopeTaskRequest('https://dashscope.aliyuncs.com/api/v1/', 'task-123_abc', 'key')).toEqual({
      url: 'https://dashscope.aliyuncs.com/api/v1/tasks/task-123_abc',
      headers: { Authorization: 'Bearer key' },
    });
    expect(() => buildDashScopeTaskRequest('https://dashscope.aliyuncs.com/api/v1', '../bad?x=1', 'key')).toThrow();
    expect(parseDashScopeSubmitResponse({ output: { task_id: 'task-1', task_status: 'PENDING' } })).toEqual({ taskId: 'task-1', taskStatus: 'PENDING' });
    expect(parseDashScopeTaskResponse({ output: { task_status: 'RUNNING' } })).toEqual({ done: false, status: 'RUNNING' });
    expect(parseDashScopeTaskResponse({
      output: {
        task_status: 'SUCCEEDED',
        choices: [{ message: { content: [{ image: 'https://cdn.example/a.png' }] } }],
        results: [{ url: 'https://cdn.example/a.png' }, { url: 'https://cdn.example/b.png' }],
      },
      usage: { image_count: 2 },
    })).toEqual({
      done: true,
      result: { sources: [{ url: 'https://cdn.example/a.png' }, { url: 'https://cdn.example/b.png' }], rawUsage: { image_count: 2 } },
    });
    expect(() => parseDashScopeTaskResponse({ output: { task_status: 'FAILED' } })).toThrow('FAILED');
    expect(() => parseDashScopeTaskResponse({ output: { task_status: 'CANCELED' } })).toThrow('CANCELED');
  });
  it.each([{ code: 'DataInspectionFailed' }, { error: { message: 'blocked' } }, { output: { code: 'Failed' } }, { data: [] }, { candidates: [{ content: { parts: [{ text: 'refused' }] } }] }])('rejects failure or empty response %j', body => {
    expect(() => parseImageResponse('openai-images', body)).toThrow();
  });
});
