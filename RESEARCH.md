# Masse Labs Research 발행 가이드

## Quick Start

저장소 루트에서 Node.js 24와 npm을 사용한다. 처음에는 `npm ci`를 실행한다. 원고와 메타데이터만 편집하면 홈, 목록, 상세 페이지, RSS와 사이트맵이 함께 만들어진다.

### 새 연구 글 쓰기

```bash
npm run research:new -- my-new-research
npm run dev -- --drafts
```

`content/research/my-new-research/index.md`를 열어 제목, 요약, 저자와 본문을 쓴다. 저장하면 [초안 미리보기](http://127.0.0.1:4173/research/my-new-research/)가 갱신된다. 서버는 `Ctrl+C`로 종료한다.

### 외부에 이미 발행된 글 등록하기

```bash
npm run research:new -- my-external-article --external
```

`content/research/my-external-article/index.md`에 원문 제목, 실제 저자, 발행처, 원 발행일, 한두 문장으로 쓴 소개와 `externalUrl`을 입력한다. 본문은 비운다. [기고문 예시](content/research/private-balance-proofs-eas-noir-mopro/index.md)와 [파트너 글 예시](content/research/taceo-oprf-zkproofport/index.md)를 참고한다.

### 작성한 글 공개하기

모든 `TODO`를 실제 내용으로 교체하고, 기존 YAML에서 다음 두 값을 바꾼다. 예시 날짜는 실제 발행일로 교체한다.

```yaml
status: published
date: "2026-12-29"
```

```bash
npm run research:check
npm run build
npm run dev
```

[홈](http://127.0.0.1:4173/#research)과 [목록](http://127.0.0.1:4173/research/)에서 확인한다. `npm run build`는 로컬 `dist/`만 갱신한다.

**이 저장소는 공개 저장소다.** 새 글 명령은 실수로 초안을 커밋하지 않도록 글 폴더 안에 `*` 한 줄짜리 `.gitignore`를 만든다. 원문과 첨부 파일을 공개해도 될 때만 그 파일을 지운다. 폴더에 비공개 메모나 미완성 번역이 있으면 함께 추가하지 않는다.

```bash
cat content/research/my-new-research/.gitignore
rm -- content/research/my-new-research/.gitignore
git add -- content/research/my-new-research/index.md
git status --short
```

첨부 파일과 번역은 공개할 파일만 지정해 추가한다. 처음 배포할 때는 [18번의 Pages 전환 절차](#18-배포)를 먼저 확인한다.

## 1. 콘텐츠와 빌드 구조

```text
index.html                         기존 홈과 공통 헤더·푸터의 원본
style.css / script.js              기존 스타일과 내비게이션
research.css / research.js         목록·본문 스타일, 필터와 복사
content/research/<폴더>/index.md    영문 원고 또는 외부 게시물 정보
                       index.ko.md 선택적 한국어 원고
                       assets/     이 글에서 사용하는 이미지와 PDF
content/templates/                 새 글 기본 양식 두 종류
scripts/                           입력 검증, Markdown, SEO, 빌드와 미리보기
templates/                         홈 섹션, 공통 레이아웃, 목록과 본문 출력
tests/                             자동 테스트와 임시 데이터 생성기
dist/                              공개용 생성물, Git에서 제외
```

```bash
ls content/research
npm run build
ls dist/research
```

`index.html`의 `research-nav`, `research-head`, `research-section` 주석은 빌드 시 채워진다. `dist/`를 직접 수정하면 다음 빌드에서 사라진다. 원본 HTML을 직접 열면 빌드 전 홈만 보인다.

| 공개 주소 | 생성 규칙 |
| --- | --- |
| `/#research` | 최신 영문 항목 최대 3개. 공개 글이 없으면 홈 섹션과 Research 메뉴가 사라진다. |
| `/research/` | 날짜 내림차순, 같은 날짜에는 slug 순. 분류가 둘 이상이고 6건 이상일 때만 비어 있지 않은 필터를 제공한다. |
| `/research/<slug>/` | 자체 글의 영문 본문 |
| `/research/<slug>/ko/` | 공개된 한국어 번역이 있는 경우에만 생성 |
| `/research/feed.xml` | 영문 항목당 한 건. 외부 글은 원문 URL과 저자·발행처를 사용한다. |
| `/sitemap.xml` | 기존 페이지와 내부 공개 URL. 외부 사이트 주소는 제외한다. |

## 2. 최초 설치

Node.js 22.14 이상이 필요하며 배포 워크플로는 24를 사용한다. `package-lock.json`을 유지한다.

```bash
node --version
npm --version
npm ci
npm test
```

`nvm`을 쓸 때는 `nvm install 24`와 `nvm use 24`로 맞출 수 있다. 서버, DB, API 키와 별도 CMS가 필요 없다. 빌드 자체에는 브라우저도 필요 없다.

## 3. 로컬 서버

```bash
npm run dev
# 다른 터미널에서 초안까지 비교하려면
npm run dev -- --drafts --port 4174
```

공개용 [4173](http://127.0.0.1:4173/research/)과 초안용 [4174](http://127.0.0.1:4174/research/)를 동시에 쓸 수 있다. Markdown, 정적 에셋, 루트의 HTML·CSS·JS를 저장하면 다시 렌더링한다. 오류가 나면 터미널에 원본 경로와 원인을 표시하고 마지막 정상 화면을 유지한다. `scripts/`와 `templates/`의 코드를 수정한 뒤에는 서버를 재시작한다.

## 4. 자체 연구 글

```bash
npm run research:new -- implementation-notes
```

영문 원본의 최소 예시다. 실제 글에 맞게 바꾸고 필요한 절만 남긴다.

```markdown
---
title: "Implementation notes"
description: "A guide to the source layout and reproduction steps."
slug: "implementation-notes"
type: engineering-note
publisher: "Masse Labs"
authors:
  - name: "Sooyoung Hyun"
  - name: "Jaehyuk Hyun"
date: null
language: en
status: draft
tags: [Documentation]
---

## Overview

_TODO_

## Reproducibility

_TODO_

## References

_TODO_
```

제목은 템플릿이 H1으로 출력한다. 본문은 `##`부터 쓴다. H2와 H3가 합계 3개 이상이면 목차가 나온다. 같은 제목에는 `-2` 등 구분자가 붙는다. 제목 옆 `#` 링크를 클릭한 후 주소를 복사하거나 링크 주소 복사를 사용한다. 참고 문헌은 본문 마지막 `## References`에 직접 작성한다. 각주는 `본문[^1]`과 별도 문단 `[^1]: 출처`를 연결한다. 공통 태그가 많은 순으로 관련 글이 최대 세 건 노출된다.

| type | 표시 | 분류 |
| --- | --- | --- |
| `technical-report` | Technical Report | Reports |
| `engineering-note` | Engineering Note | Engineering |
| `benchmark` | Benchmark | Engineering |
| `research-paper` | Research Paper | Publications |
| `guest-article` | Guest Article | Publications |
| `partner-article` | Partner Article | Publications |

종류를 늘릴 때는 `scripts/content.mjs`의 `types`를 수정한다. `slug`는 폴더명과 맞추는 것을 권장한다. 영문 소문자와 숫자를 하이픈으로 연결한다. URL에는 frontmatter의 slug가 사용된다. `tags`는 문자열 배열이며 `featured`는 선택적 불리언이다. `featured`로 날짜 순서를 바꾸지 않는다.

## 5. 외부 기고문과 파트너 게시물

```bash
npm run research:new -- publication-link --external
cat content/research/taceo-oprf-zkproofport/index.md
```

아래는 작성용 초안이다. 원문 작성자가 자사 구성원인 기고문은 `guest-article`, 파트너가 작성한 소개글은 `partner-article`을 사용한다.

```yaml
---
title: "TODO: Original title"
description: "TODO: Original summary in your own words"
slug: publication-link
type: partner-article
publisher: "TODO: Publisher"
authors:
  - name: "TODO: Credited author"
date: null
language: en
status: draft
externalUrl: "https://example.org/article/"
tags: []
---
```

발행 전에 예시 URL을 실제 HTTPS 주소로 교체한다. 로그인 정보가 포함된 URL은 사용할 수 없다. 끝의 `---` 아래에 본문, 이미지, 파트너 로고를 붙이지 않는다. 목록에서 새 탭으로 원문이 열리며 자사 상세 페이지나 자사 인용 정보는 생성되지 않는다.

## 6. 한국어 번역

```bash
ls content/research/implementation-notes
# 기존 파일이 없는지 확인한 후 같은 폴더에서 index.ko.md를 작성한다.
```

```markdown
---
title: "구현 기록"
description: "소스 구성과 재현 절차를 설명합니다."
language: ko
status: draft
---

## 개요

_TODO_

## 참고 문헌

_TODO_
```

영문 원고와 같은 폴더에 둔다. slug, 저자, 발행처, 종류, 발행일, 태그와 저장소를 상속한다. 번역의 제목, 요약, 본문을 직접 작성하고 별도의 발행일은 생략한다. 번역의 수정일은 수정한 경우에만 `updated`로 적는다. 번역도 직접 `status: published`로 바꿔야 한다. 원문이 비공개면 번역도 공개되지 않는다. 각 언어는 자신의 canonical URL을 갖고 공개된 번역 쌍에만 hreflang과 전환 링크가 붙는다. 목록과 RSS에는 원문 한 건만 보인다.

이미 공개한 글에 번역을 추가할 때는 공개 저장소에 원고가 노출되지 않도록 완성 전까지 해당 파일과 번역 전용 에셋을 커밋하지 않는다.

## 7. 이미지와 PDF

```bash
mkdir -p content/research/implementation-notes/assets
cp masselabs-logo.png content/research/implementation-notes/assets/mark.png
```

```markdown
![Masse Labs 심볼](./assets/mark.png "그림 1. Masse Labs 심볼")
```

이미지만 있는 문단에서 따옴표 안의 제목이 캡션으로 표시된다. 대괄호에는 대체 텍스트를 쓴다. PNG, JPG, JPEG, WebP, GIF, AVIF를 지원한다. 영문과 번역은 같은 `assets/`를 참조한다. 이미지·다운로드에는 상대경로 또는 HTTPS 주소를 사용한다. 원본 SVG 파일을 올려야 하는 도식은 PNG로 내보내거나 10번의 Mermaid를 사용한다.

```yaml
cover: "assets/mark.png"
ogImage: "assets/mark.png"
pdf: "assets/report.pdf"
```

실제 파일이 있는 항목만 입력하고 나머지는 생략하거나 `null`로 둔다. 공유 이미지는 `ogImage`, `cover`, 기존 브랜드 커버 순으로 선택된다. 로컬 파일은 공개 원고가 참조하는 것만 복사한다. 공개할 파일만 `git add -- content/research/implementation-notes/assets/mark.png`처럼 지정한다.

## 8. 표, 목록, 인용과 링크

```markdown
| File | Purpose |
| --- | --- |
| index.md | English source |
| index.ko.md | Korean translation |

1. Prepare the files.
   - Check the links.
   - Check the captions.

> Include the exact source revision.

[Research](/research/) · [Company GitHub](https://github.com/masselabs)
```

열이 많은 표는 표 안에서 가로로 스크롤한다. 내부 링크는 `/research/`처럼 루트 기준으로 쓰면 언어별 경로에 영향을 받지 않는다. 원시 HTML은 텍스트로 처리한다.

## 9. 수식

```markdown
Inline math uses $y = f(x)$.

$$
y = f(x)
$$
```

빌드 시 KaTeX로 렌더링한다. 수식이 있는 문서에만 스타일과 글꼴을 연결한다. 잘못된 수식은 `npm run research:check`로 찾는다.

## 10. Mermaid 다이어그램

블록 첫 줄의 `mermaid` 뒤에 도식의 대체 텍스트를 쓸 수 있다. 아래 세 가지 문법은 빌드할 때 SVG 이미지가 된다. 브라우저에서 Mermaid를 실행하지 않는다.

````markdown
```mermaid Publishing flow
flowchart LR
  A[Write] --> B[Preview] --> C[Publish]
```

```mermaid Preview request
sequenceDiagram
  Writer->>Site: Preview
  Site-->>Writer: HTML
```

```mermaid Static build
architecture-beta
  service a(server)[Build]
  service b(disk)[Files]
  a:R --> L:b
```
````

## 11. 코드 블록

````markdown
Use `npm run build` for the public site.

```bash
npm run research:check
npm run build
```

```typescript
const languages: string[] = ["en", "ko"];
```
````

`noir`, `rust`, `solidity`, `typescript`, `javascript`, `python`, `bash`, `json`, `yaml`, `toml`을 지원한다. Prism의 Rust 문법을 Noir의 근사 강조에 사용하므로 일부 키워드 색상이 다를 수 있다. 지원하지 않는 언어는 원문을 이스케이프해 출력한다. `Copy code`는 코드 원문만 복사한다.

## 12. GitHub 커밋과 인용

```bash
git rev-parse HEAD
```

재현 대상 저장소에서 실행해 나온 해시를 해당 저장소 URL과 함께 입력한다. 예시는 홈페이지의 기존 커밋이다.

```yaml
repository: "https://github.com/masselabs/masselabs.com"
commit: "1ecc2b2"
doi: null
```

커밋은 7~40자리 16진수로 지정하며 전체 해시를 권장한다. 저장소가 있으면 상단 링크와 하단 `Source code`가 표시된다. 발행일을 입력하면 `Cite this work`에서 일반 인용문과 BibTeX를 확인하고 복사할 수 있다. 기술 보고서는 `@techreport`, 그 외 자체 글은 `@misc`를 쓴다. 실제 DOI를 받은 경우에만 `10.`으로 시작하는 식별자를 입력한다. `Copy article link`는 해당 언어의 정식 URL을 복사한다.

## 13. 발행일과 수정일

```yaml
date: "2026-10-16"
updated: "2026-12-07"
status: published
```

날짜는 `YYYY-MM-DD` 형식으로 쓴다. `date`는 최초 발행일이다. 수정해도 유지한다. `updated`는 실질적인 수정이 있을 때만 사용하며 발행일보다 앞설 수 없다. 초안은 `date: null`을 허용한다. 공개 여부는 빌드 시점의 한국 날짜로 판단한다. 미래 글은 날짜가 된 뒤 처음 성공한 빌드부터 노출된다. 날짜 예약은 공개 Git 저장소의 원문 접근을 막아 주지 않는다.

## 14. 초안 확인

```bash
npm run dev -- --drafts --port 4174
```

Quick Start에서 만든 [초안 화면](http://127.0.0.1:4174/research/my-new-research/)에서 `Draft · Local preview` 또는 `Unpublished · Local preview`를 확인한다. 미리보기는 메모리에서 생성되고 `dist/`, RSS, 사이트맵에는 초안이 기록되지 않는다. 루트 디렉터리 전체를 외부 웹 서버로 제공하지 않는다.

## 15. 정식 발행

1. 근거, 저자, 링크와 사용 권한을 확인하고 템플릿의 빈칸을 제거한다.
2. 실제 `date`를 적고 `status: published`로 바꾼다.
3. 아래 명령으로 확인하고 초안 모드를 끈 상태로 홈과 목록을 검토한다.
4. Quick Start의 절차로 글 폴더의 초안 보호를 해제한다. 공개할 파일만 추가하고 staged diff를 검토한다.

```bash
npm run research:check
npm test
npm run build
git diff --cached --stat
git diff --cached
```

최초 Pages 전환이 끝난 뒤에는 검토한 원고를 커밋해서 `main`에 반영하면 된다. 생성된 HTML을 커밋하지 않는다.

## 16. 수정, 비공개 전환과 삭제

수정할 때는 `index.md`와 해당 시 `index.ko.md`를 편집하고 `updated`를 입력한다. 기존 링크를 보존하려면 slug를 유지한다. 글을 내리려면 `status: draft`로 바꾸거나 해당 원고 폴더를 발행 경로 밖으로 옮긴다. 번역만 내릴 때는 번역의 상태만 바꾼다.

```bash
git diff -- content/research
npm run build
ls dist/research
```

영구 삭제할 때는 백업과 기존 링크를 확인한 후 해당 폴더를 삭제하고 변경을 반영한다. 매 빌드는 이전 출력 폴더를 교체한다. 사이트에서 내린 글도 공개 저장소의 Git 기록에는 남는다.

## 17. 정적 빌드와 검증

```bash
npm ci
npm run research:check
npm test
npm run build
npm run test:browser
```

- `research:check`는 초안과 번역까지 렌더링하고 파일을 쓰지 않는다. 빌드와 검증 모두 본문의 내부 링크와 문단 ID를 검사한다. 공개 글에서 초안으로 연결하면 오류가 난다.
- `npm test`는 임시 폴더에서 발행 조건, 잘못된 입력, 언어별 URL, 에셋과 렌더링을 점검한다. 임시 글은 종료 시 삭제한다.
- `npm run build`는 공개 파일만 `dist/`에 만든다. CNAME, 기존 약관·브랜드·지원 페이지와 에셋도 포함한다.
- `npm run test:browser`는 Playwright와 설치된 Google Chrome을 사용한다. 1440, 1280, 768, 390, 320px에서 검사한다. 복사 요청은 시스템 클립보드에 쓰지 않고 전달된 문자열을 검사한다. Chrome이 없으면 `npx playwright install chromium` 후 `BROWSER_CHANNEL=chromium npm run test:browser`로 실행한다. `SCREENSHOT_DIR=../review npm run test:browser`로 캡처를 저장할 수 있다.

## 18. 배포

작업 시작 시 GitHub Pages의 배포 원본은 `main` 브랜치 루트였고 도메인은 `masselabs.com`이었다. 루트 방식은 Node 빌드를 실행하지 않는다. `_config.yml`은 기존 Jekyll 경로에서 원고와 개발 파일을 제외하는 보조 설정이다.

**최초 전환은 저장소 관리자가 승인한 시점에 한 번 수행한다.** [GitHub의 배포 원본 설정 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)에 따라 Settings → Pages → Build and deployment → Source에서 GitHub Actions를 선택한다. 도메인과 HTTPS 설정을 유지한다. `.github/workflows/pages.yml`을 포함한 변경을 `main`에 반영하고 Actions에서 배포 결과를 확인한다.

워크플로는 `main` 변경, 수동 실행, 매일 한국 시간 00시 07분 예약 시 빌드한다. 예약 실행은 지연될 수 있다. `npm ci --ignore-scripts`, `npm test`, `npm run build`가 모두 성공해야 `dist/`만 Pages로 전달한다. 배포 작업에는 `pages: write`와 `id-token: write`가 필요하다. [GitHub Pages 사용자 지정 워크플로](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)를 참고한다.

```bash
cat CNAME
cmp CNAME dist/CNAME
ls dist/research
gh api repos/masselabs/masselabs.com/pages --jq '{build_type,source,cname,https_enforced}'
```

마지막 명령은 `gh` 로그인이 된 환경에서 현재 설정을 조회한다. 로컬 명령으로 운영 사이트가 배포되지는 않는다.

## 19. 자주 발생하는 문제

| 증상 | 확인 방법 |
| --- | --- |
| 홈에 글이 없다 | `npm run dev` 주소인지, `published`와 발행일이 맞는지 확인한다. `npm run dev -- --drafts`로 초안을 비교한다. |
| Git에 새 글이 없다 | `git check-ignore -v content/research/my-new-research/index.md`로 폴더의 초안 보호 파일을 확인한다. |
| `Duplicate slug/language` | 오류에 표시된 두 원본 중 하나의 slug를 고친다. 번역은 같은 폴더의 `index.ko.md`에 둔다. |
| YAML 파싱 실패 | 들여쓰기에 공백을 사용하고 콜론이 포함된 제목과 날짜를 따옴표로 감싼다. |
| 발행일 오류 | 실제 달력에 존재하는 날짜인지, `updated`가 `date`보다 앞서지 않는지 확인한다. |
| 외부 URL 오류 | 원문 HTTPS 주소, 발행처, 글 종류를 확인하고 본문을 비운다. |
| 에셋 누락 | `ls content/research/my-new-research/assets`로 확장자와 대소문자까지 대조한다. 경로에 `..`를 사용하지 않는다. |
| `missing page or file` 또는 `missing anchor` | 대상 글이 공개됐는지, 링크의 slug와 제목 옆 `#`의 실제 주소가 일치하는지 확인한다. |
| 복사 버튼이 안 보인다 | JavaScript와 클립보드 접근이 허용되는 HTTPS 또는 로컬 주소를 쓴다. |
| 개발 서버 주소가 사용 중이다 | `npm run dev -- --port 4175`로 다른 포트를 지정한다. |
| 배포 후 Research가 없다 | Actions 실행 이력, Pages Source, `dist/research/index.html` 생성 여부를 확인한다. |
