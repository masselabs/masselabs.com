import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify } from 'yaml';

export const today = '2026-12-29';

export function workspace() {
  const directory = mkdtempSync(join(tmpdir(), 'masselabs-tests-'));
  return { directory, today, clean: () => rmSync(directory, { recursive: true, force: true }) };
}

export function add(directory, slug, data = {}, body = 'An isolated layout test.', korean = false) {
  const path = join(directory, slug);
  mkdirSync(join(path, 'assets'), { recursive: true });
  const defaults = korean ? {
    title: '기술 문서 작성 안내', description: '문서의 목차, 코드, 수식과 인용 양식을 확인하는 로컬 미리보기입니다.',
  } : {
    slug, title: 'Layout test ' + slug, description: 'Rendering and navigation checks.',
    authors: [{ name: 'First Author' }, { name: 'Second Author' }], publisher: 'Masse Labs',
    type: 'technical-report', date: '2026-11-01', language: 'en',
  };
  const yaml = stringify({ ...defaults, status: 'published', ...data });
  writeFileSync(join(path, korean ? 'index.ko.md' : 'index.md'), `---\n${yaml}---\n${body}\n`);
  return path;
}

export function sample(directory) {
  const path = add(directory, 'writing-guide', {
    title: 'A guide to publishing technical notes', tags: ['Documentation'],
    description: 'A local preview of equations, source code, diagrams, references, and citations.',
    date: '2026-12-26', updated: '2026-12-27', repository: 'https://github.com/masselabs/masselabs.com',
    commit: '1ecc2b2', pdf: 'assets/test.pdf',
  }, `## Document structure

Start with the question a reader should be able to answer.[^note]

1. Write the **summary**.
   - Link to [Research](/research/).
   - Include a short inline expression, $y = f(x)$.

> Record the source revision and list the commands in order.

### Example

$$
y = f(x)
$$

~~~noir
fn main(x: Field) -> pub Field { x }
~~~

~~~typescript
const message: string = "${'abc'.repeat(60)}";
~~~

### Example

![Company mark](./assets/mark.png "Masse Labs")

| Section | Link |
| --- | --- |
| Example | ${'long'.repeat(50)} |

## Diagrams

~~~mermaid Editing sequence
flowchart LR
  A[Write] --> B[Preview] --> C[Publish]
~~~

~~~mermaid
sequenceDiagram
  Writer->>Site: Preview
  Site-->>Writer: HTML
~~~

~~~mermaid
architecture-beta
  service a(server)[Build]
  service b(disk)[Files]
  a:R --> L:b
~~~

---

## References

[Very long link](https://example.org/${'path'.repeat(100)})
https://example.org/${'path'.repeat(100)}

[^note]: Footnote text.`);
  copyFileSync('masselabs-logo.png', join(path, 'assets/mark.png'));
  writeFileSync(join(path, 'assets/test.pdf'), '%PDF-1.4\n%%EOF');
  writeFileSync(join(path, 'assets/notes.txt'), 'PRIVATE_ASSET');
  add(directory, 'writing-guide', {}, `## 문서 구성

읽는 사람이 답을 찾으려는 질문을 먼저 적습니다. 본문 안에 간단한 수식 $y=f(x)$를 넣을 수 있습니다.

### 예시

![회사 심볼](assets/mark.png "마세랩스")

## 문서 구성

줄바꿈테스트${'긴문장'.repeat(25)}

## 참고 문헌

[연구 목록](/research/)`, true);
  for (const [i, type] of ['benchmark', 'engineering-note', 'research-paper', 'technical-report', 'engineering-note'].entries()) {
    add(directory, 'note-' + i, { type, date: '2026-12-0' + (i + 1), tags: ['Documentation'] });
  }
  return path;
}
