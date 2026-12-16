import type { ImageProviderData } from './config';

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => v && typeof v === 'object' && !Array.isArray(v) ? v as Json : {};
const arr = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
export function buildImageRequest(config: ImageProviderData, prompt: string, key: string) {
  const base = config.apiEndpoint.replace(/\/+$/, '');
  let path = '/images/generations';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: Json;
  if (config.protocol === 'gemini') {
    path = `/models/${encodeURIComponent(config.model)}:generateContent`;
    headers['x-goog-api-key'] = key;
    body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { imageSize: config.size, aspectRatio: config.aspectRatio } } };
  } else {
    headers.Authorization = `Bearer ${key}`;
    if (config.protocol === 'dashscope' || config.protocol === 'dashscope-async') {
      if (config.protocol === 'dashscope-async') {
        path = '/services/aigc/image-generation/generation';
        headers['X-DashScope-Async'] = 'enable';
      } else {
        path = '/services/aigc/multimodal-generation/generation';
      }
      body = { model: config.model, input: { messages: [{ role: 'user', content: [{ text: prompt }] }] }, parameters: { n: 1, size: config.size.replace('x', '*'), watermark: config.watermark } };
    } else if (config.protocol === 'seedream') {
      body = { model: config.model, prompt, size: config.size, response_format: 'b64_json', watermark: config.watermark };
    } else {
      body = { model: config.model, prompt, n: 1, size: config.size, quality: config.quality };
    }
  }
  return { url: base + path, headers, body };
}
const DASHSCOPE_TASK_ID_RE = /^[a-zA-Z0-9._-]{1,200}$/;
export function buildDashScopeTaskRequest(apiEndpoint: string, taskId: string, key: string) {
  if (!DASHSCOPE_TASK_ID_RE.test(taskId)) throw new Error('Invalid DashScope task id');
  return {
    url: `${apiEndpoint.replace(/\/+$/, '')}/tasks/${encodeURIComponent(taskId)}`,
    headers: { Authorization: `Bearer ${key}` },
  };
}
export function parseDashScopeSubmitResponse(value: unknown): { taskId: string; taskStatus: string } {
  const root = obj(value);
  const output = obj(root.output);
  if (root.error || root.code || output.code) throw new Error('Image provider rejected the request');
  const taskId = typeof output.task_id === 'string' ? output.task_id : '';
  if (!DASHSCOPE_TASK_ID_RE.test(taskId)) throw new Error('Missing DashScope task id');
  const taskStatus = typeof output.task_status === 'string' && output.task_status ? output.task_status.toUpperCase() : 'PENDING';
  return { taskId, taskStatus };
}
export interface ImageSource { base64?: string; url?: string }
export function parseImageResponse(protocol: ImageProviderData['protocol'], value: unknown): { sources: ImageSource[]; rawUsage: unknown } {
  const root = obj(value);
  const output = obj(root.output);
  if (root.error || root.code || output.code) throw new Error('Image provider rejected the request');
  const sources: ImageSource[] = [];
  const seen = new Set<string>();
  const add = (base64: unknown, url: unknown) => {
    if (typeof base64 === 'string' && base64) {
      if (!seen.has(`b64:${base64}`)) { seen.add(`b64:${base64}`); sources.push({ base64 }); }
    } else if (typeof url === 'string' && url) {
      if (!seen.has(`url:${url}`)) { seen.add(`url:${url}`); sources.push({ url }); }
    }
  };
  if (protocol === 'gemini') {
    for (const candidate of arr(root.candidates)) for (const part of arr(obj(obj(candidate).content).parts)) {
      const p = obj(part);
      if (p.thought === true) continue;
      const inline = obj(p.inlineData ?? p.inline_data);
      if (typeof inline.mimeType === 'string' && !inline.mimeType.startsWith('image/')) continue;
      add(inline.data, undefined);
    }
  } else if (protocol === 'dashscope' || protocol === 'dashscope-async') {
    if (typeof output.task_status === 'string' && output.task_status.toUpperCase() !== 'SUCCEEDED') {
      throw new Error(`DashScope task not succeeded (${output.task_status})`);
    }
    for (const choice of arr(output.choices)) for (const part of arr(obj(obj(choice).message).content)) add(undefined, obj(part).image);
    for (const item of arr(output.results)) add(undefined, obj(item).url);
  } else {
    for (const item of arr(root.data)) add(obj(item).b64_json, obj(item).url);
  }
  if (!sources.length || sources.length > 4) throw new Error('Invalid image result count');
  return { sources, rawUsage: root.usage ?? root.usageMetadata ?? null };
}
export function parseDashScopeTaskResponse(value: unknown): { done: false; status: string } | { done: true; result: { sources: ImageSource[]; rawUsage: unknown } } {
  const root = obj(value);
  const output = obj(root.output);
  if (root.error || root.code || output.code) throw new Error('Image provider rejected the request');
  const status = typeof output.task_status === 'string' ? output.task_status.toUpperCase() : '';
  if (['PENDING', 'RUNNING', 'SUSPENDED'].includes(status)) return { done: false, status };
  if (status === 'SUCCEEDED') return { done: true, result: parseImageResponse('dashscope-async', value) };
  throw new Error(`DashScope task failed (${status || 'unknown'})`);
}
