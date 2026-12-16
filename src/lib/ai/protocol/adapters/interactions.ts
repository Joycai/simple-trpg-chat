import type { Adapter, CompletionEvent, Wire } from '../types';
import { array, call, checkEnvelope, object, requiredString, string, texts } from '../wire';
import { invalid } from '../errors';
import { mergeUsage, normalizeUsage } from '../usage';

function stepText(value: unknown): string {
  if (typeof value === 'string') return value;
  return texts(value);
}

export const interactions: Adapter = {
  build(r, source) {
    const systemInstruction = r.messages
      .filter(m => m.role === 'system' || m.role === 'developer')
      .map(m => m.content ?? '')
      .filter(Boolean)
      .join('\n');
    const input: unknown[] = [];
    const names = new Map<string, string>();

    for (const m of r.messages) {
      for (const c of m.tool_calls ?? []) names.set(c.id, c.function.name);
      if (m.role === 'system' || m.role === 'developer') continue;
      if (m.continuation?.source === source) {
        input.push(...array(m.continuation.payload));
        continue;
      }
      if (m.role === 'tool') {
        const name = m.tool_call_id ? names.get(m.tool_call_id) : undefined;
        input.push({
          type: 'function_result',
          call_id: m.tool_call_id,
          ...(name ? { name } : {}),
          result: [{ type: 'text', text: m.content ?? '' }],
        });
        continue;
      }
      if (m.role === 'user') {
        input.push({
          type: 'user_input',
          content: [{ type: 'text', text: m.content ?? '' }],
        });
        continue;
      }
      if (m.content) {
        input.push({
          type: 'model_output',
          content: [{ type: 'text', text: m.content }],
        });
      }
      for (const c of m.tool_calls ?? []) {
        input.push({
          type: 'function_call',
          id: c.id,
          name: c.function.name,
          arguments: JSON.parse(c.function.arguments),
        });
      }
    }

    const choice = r.toolChoice;
    const generationConfig: Wire = {
      ...(r.maxOutputTokens ? { max_output_tokens: r.maxOutputTokens } : {}),
      ...(r.temperature !== undefined ? { temperature: r.temperature } : {}),
      ...(choice
        ? {
            tool_choice:
              typeof choice === 'object'
                ? { allowed_tools: { mode: 'any', tools: [choice.name] } }
                : choice === 'required'
                  ? 'any'
                  : choice,
          }
        : {}),
    };

    return {
      model: r.model,
      input,
      store: false,
      ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
      ...(r.tools?.length
        ? {
            tools: r.tools.map(t => ({
              type: 'function',
              name: t.function.name,
              ...(t.function.description ? { description: t.function.description } : {}),
              parameters: t.function.parameters,
            })),
          }
        : {}),
      ...(Object.keys(generationConfig).length ? { generation_config: generationConfig } : {}),
      ...(r.stream ? { stream: true } : {}),
    };
  },

  parse(value, source) {
    const root = object(value);
    checkEnvelope(root);
    const data = root.interaction ? object(root.interaction) : root;
    if (root.interaction) checkEnvelope(data);
    const state = requiredString(data.status, 'interaction status');
    const rawSteps = Array.isArray(data.steps) ? data.steps : Array.isArray(data.outputs) ? data.outputs : null;
    if (!rawSteps) invalid('Missing interaction steps');

    const steps = rawSteps.map(object);
    const calls = steps
      .filter(s => s.type === 'function_call')
      .map(s => call(s.id ?? s.call_id, s.name, s.arguments ?? s.args));
    const content = steps
      .map(s =>
        s.type === 'model_output'
          ? stepText(s.content) || string(s.text)
          : s.type === 'text'
            ? string(s.text)
            : '',
      )
      .join('');
    const reasoning = steps
      .filter(s => s.type === 'thought')
      .map(s => stepText(s.summary) || stepText(s.content) || string(s.text))
      .join('');

    const stopReason =
      state === 'incomplete'
        ? string(data.incomplete_reason) || string(object(data.incomplete_details).reason) || state
        : state;

    const status =
      state === 'completed' || state === 'requires_action'
        ? calls.length
          ? 'tool_calls'
          : state === 'completed'
            ? 'completed'
            : 'incomplete'
        : ['max_output_tokens', 'MAX_TOKENS'].includes(stopReason)
          ? 'truncated'
          : ['content_filter', 'safety', 'SAFETY'].includes(stopReason)
            ? 'blocked'
            : 'incomplete';

    return {
      message: {
        role: 'assistant',
        content,
        ...(calls.length ? { tool_calls: calls } : {}),
        continuation: { source, payload: rawSteps },
      },
      reasoning,
      status,
      stopReason,
      usage: normalizeUsage('interactions', object(data.usage)),
    };
  },

  accumulator() {
    let final: Wire | undefined;
    let usage: Wire = {};
    const steps = new Map<number, Wire>();
    const args = new Map<number, string>();
    const open = new Set<number>();

    return {
      push(d) {
        checkEnvelope(d);
        if (final) invalid('Event after Interactions terminal');
        const eventType = string(d.event_type) || string(d.type);
        const interaction = object(d.interaction);
        const incomingUsage = interaction.usage ?? d.usage;
        if (incomingUsage) usage = mergeUsage(usage, object(incomingUsage));

        const index = typeof d.index === 'number' && Number.isInteger(d.index) && d.index >= 0 ? d.index : 0;
        const events: CompletionEvent[] = [];

        if (eventType === 'step.start' || eventType === 'content.start') {
          const step = { ...object(d.step ?? d.content) };
          steps.set(index, step);
          open.add(index);
        } else if (eventType === 'step.delta' || eventType === 'content.delta') {
          const step = steps.get(index) ?? { type: 'model_output' };
          if (!steps.has(index)) steps.set(index, step);
          const delta = object(d.delta);
          const deltaType = string(delta.type);

          if (
            deltaType === 'thought_signature' ||
            (!deltaType &&
              typeof delta.signature === 'string' &&
              !delta.text &&
              !delta.thought &&
              !delta.name &&
              !delta.id &&
              !delta.call_id &&
              delta.arguments === undefined &&
              delta.partial_json === undefined)
          ) {
            step.signature = string(step.signature) + string(delta.signature);
          } else if (deltaType === 'thought' || deltaType === 'thought_delta' || (step.type === 'thought' && (typeof delta.text === 'string' || typeof delta.thought === 'string'))) {
            const thoughtDelta = string(delta.text) || string(delta.thought);
            if (thoughtDelta) {
              step.text = string(step.text) + thoughtDelta;
              events.push({ type: 'reasoning', delta: thoughtDelta });
            }
          } else if (deltaType === 'text' || deltaType === 'text_delta' || (typeof delta.text === 'string' && !deltaType)) {
            const textDelta = string(delta.text);
            if (textDelta) {
              step.text = string(step.text) + textDelta;
              events.push({ type: 'text', delta: textDelta });
            }
          } else if (deltaType === 'function_call' || delta.partial_json !== undefined || delta.arguments !== undefined || delta.name !== undefined) {
            step.type = 'function_call';
            if (delta.id) step.id = delta.id;
            if (delta.call_id) step.call_id = delta.call_id;
            if (delta.name) step.name = string(step.name) + string(delta.name);
            if (typeof delta.signature === 'string') step.signature = string(step.signature) + delta.signature;
            if (typeof delta.partial_json === 'string') {
              args.set(index, (args.get(index) ?? '') + delta.partial_json);
            } else if (typeof delta.arguments === 'string') {
              args.set(index, (args.get(index) ?? '') + delta.arguments);
            } else if (delta.arguments && typeof delta.arguments === 'object') {
              step.arguments = delta.arguments;
            }
          }
        } else if (eventType === 'step.stop' || eventType === 'content.stop') {
          if (args.has(index)) {
            try {
              steps.get(index)!.arguments = JSON.parse(args.get(index)!);
            } catch {
              invalid('Incomplete streamed tool JSON');
            }
            args.delete(index);
          }
          open.delete(index);
        } else if (
          ['interaction.completed', 'interaction.complete', 'interaction.failed', 'interaction.cancelled', 'interaction.incomplete'].includes(eventType)
        ) {
          final = Object.keys(interaction).length ? interaction : d;
        }

        return events;
      },

      finish() {
        if (!final || args.size || open.size) invalid('Incomplete Interactions stream');
        const finalSteps =
          Array.isArray(final.steps) && final.steps.length
            ? final.steps
            : Array.isArray(final.outputs) && final.outputs.length
              ? final.outputs
              : [...steps.entries()].sort(([a], [b]) => a - b).map(([, s]) => s);
        return { ...final, steps: finalSteps, usage };
      },

      usage: () => usage,
    };
  },
};
