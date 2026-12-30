// @vitest-environment node
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeApi } from './fake-api';
import { handleMcpRequest } from './handler';

const PROJECT = 'sample-bookshop';

interface Question {
  question_id: string;
  question: string;
  set_aside_because?: string;
  ways_to_answer: {
    fix_id: string;
    creates_document?: string;
    answers: { key: string; type: string; options?: { value: string }[]; suggested?: string }[];
  }[];
}
interface Trial {
  questions: Question[];
  paths: { path_id: string; status: string }[];
  use_cases: { use_case_id: string; status: string }[];
}

let api: ReturnType<typeof fakeApi>;
const clients: Client[] = [];

beforeEach(() => {
  api = fakeApi({ sfk_write: { can_write: true }, sfk_read: { can_write: false } });
  vi.stubGlobal('fetch', api.fetch);
});
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  vi.unstubAllGlobals();
});

/** A real MCP client whose requests go straight to the handler. */
async function connect(key: string) {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://specforge.test/mcp'), {
      requestInit: { headers: { Authorization: `Bearer ${key}` } },
      fetch: (url, init) => handleMcpRequest(new Request(url, init)),
    })
  );
  clients.push(client);
  const call = async (name: string, input: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: input });
    const [content] = result.content as { text: string }[];
    return { isError: result.isError === true, text: content!.text };
  };
  const read = async <T>(name: string, input: Record<string, unknown> = {}): Promise<T> => {
    const { isError, text } = await call(name, input);
    expect(isError, text).toBe(false);
    return JSON.parse(text) as T;
  };
  return { client, call, read };
}

describe('MCP connection', () => {
  it('refuses a missing or unknown key', async () => {
    const send = (headers: Record<string, string>) =>
      handleMcpRequest(new Request('http://specforge.test/mcp', { method: 'POST', headers }));
    expect((await send({})).status).toBe(401);
    expect((await send({ Authorization: 'Bearer sfk_unknown' })).status).toBe(401);
  });

  it('offers a read-only key no tool that writes', async () => {
    const names = async (key: string) =>
      (await (await connect(key)).client.listTools()).tools.map((tool) => tool.name);
    const readable = await names('sfk_read');
    expect(readable).toContain('run_trial');
    expect(readable).not.toContain('answer_question');
    expect(await names('sfk_write')).toEqual(
      expect.arrayContaining([...readable, 'update_document', 'answer_question'])
    );
  });
});

describe('reading', () => {
  it('shows the same trial as the app: 5 of 15 paths pass', async () => {
    const { read } = await connect('sfk_read');
    const [project] = await read<{ project_id: string }[]>('list_projects');
    expect(project!.project_id).toBe(PROJECT);

    const overview = await read<{ paths: unknown }>('get_project', { project_id: PROJECT });
    expect(overview.paths).toMatchObject({ total: 15, through: 5 });

    const trial = await read<Trial>('run_trial', { project_id: PROJECT });
    expect(trial.paths).toHaveLength(15);
    expect(trial.questions.length).toBeGreaterThan(0);
    for (const id of [trial.paths[0]!.path_id, trial.use_cases[0]!.use_case_id]) {
      await read('trace_trial', { project_id: PROJECT, id });
    }
    expect(await read('check_documents', { project_id: PROJECT })).toMatchObject({ score: 100 });
  });

  it('reads documents in the form they are written in', async () => {
    const { read } = await connect('sfk_write');
    // A blank cell and a missing one mean the same.
    const contents = () =>
      JSON.stringify(api.stored.documents, (key, value) =>
        key === 'revision' || value === '' ? undefined : value
      );
    const before = contents();
    for (const { id } of [...api.stored.documents]) {
      const target = { project_id: PROJECT, document_id: id };
      const { revision, values } = await read<{ revision: string; values: object }>(
        'get_document',
        target
      );
      await read('update_document', { ...target, revision, values });
    }
    expect(contents() === before).toBe(true);
  });
});

describe('writing', () => {
  it('can answer every question it is asked', async () => {
    const { read } = await connect('sfk_write');
    const answered = new Set<string>();
    for (let round = 0; round < 80; round += 1) {
      const { questions } = await read<Trial>('run_trial', { project_id: PROJECT });
      const question = questions.find((item) => item.ways_to_answer.length > 0);
      if (!question) break;
      const { question_id: id } = question;
      const input = { project_id: PROJECT, question_id: id };
      if (answered.has(id)) {
        // The answer led to a further question under the same name.
        await read('set_aside_question', { ...input, reason: 'テスト' });
        continue;
      }
      answered.add(id);
      const [fix] = question.ways_to_answer;
      await read('answer_question', {
        ...input,
        fix_id: fix!.fix_id,
        answers: Object.fromEntries(
          fix!.answers.map((answer) => [
            answer.key,
            answer.suggested || answer.options?.[0]?.value || '決めた値',
          ])
        ),
      });
    }
    expect(answered.size).toBeGreaterThan(3);
    const { questions } = await read<Trial>('run_trial', { project_id: PROJECT });
    expect(questions.filter((item) => item.ways_to_answer.length > 0)).toEqual([]);
  });

  it('records why a question is set aside', async () => {
    const { read } = await connect('sfk_write');
    const { questions } = await read<Trial>('run_trial', { project_id: PROJECT });
    const { question_id: id } = questions[0]!;
    await read('set_aside_question', { project_id: PROJECT, question_id: id, reason: '初版の外' });
    const after = await read<Trial>('run_trial', { project_id: PROJECT, include_set_aside: true });
    expect(after.questions.find((item) => item.question_id === id)?.set_aside_because).toBe(
      '初版の外'
    );
  });

  it('refuses a write based on an old revision', async () => {
    const { read, call } = await connect('sfk_write');
    const document = api.stored.documents[0]!;
    const target = { project_id: PROJECT, document_id: document.id, revision: document.revision };
    await read('update_document', { ...target, values: { 'overview/purpose': '新しい目的' } });
    const second = await call('update_document', {
      ...target,
      values: { 'overview/purpose': '古い前提' },
    });
    expect(second).toMatchObject({ isError: true });
    expect(second.text).toContain('変更されています');
    expect(document.content['overview/purpose']).toBe('新しい目的');
  });

  it('explains what is wrong with a value and stores nothing', async () => {
    const { read, call } = await connect('sfk_write');
    const count = api.stored.documents.length;
    const create = (values: object) => ({
      project_id: PROJECT,
      kind: 'api-spec',
      title: '在庫を調べる',
      values,
    });
    for (const [values, message] of [
      [{ 'overview/goal': 'x' }, 'overview/purpose'],
      [{ 'endpoint-basic/httpMethod': 'FETCH' }, 'GET, POST'],
      [{ 'endpoint-basic/authRequired': 'yes' }, 'true か false'],
      [{ 'error-responses/error-responses': [{ code: '404' }] }, 'errorCode'],
    ] as const) {
      const { isError, text } = await call('create_document', create(values));
      expect(isError).toBe(true);
      expect(text).toContain(message);
    }
    expect(api.stored.documents).toHaveLength(count);

    await read('create_document', create({ 'endpoint-basic/httpMethod': 'GET' }));
    expect(api.stored.documents.at(-1)).toMatchObject({
      title: '在庫を調べる',
      content: { 'endpoint-basic/httpMethod': 'GET' },
    });
  });
});
