# EPUB Reading Speed Calculator

브라우저에서 EPUB 파일을 분석하거나 직접 값을 입력해 읽기 속도를 계산하는 GitHub Pages용 웹 앱입니다.

## 기능

- EPUB 업로드 후 메타데이터, spine, navigation, NCX 목차를 읽어 제목/저자/회차 수 후보를 추정
- 가능하면 본문 텍스트를 추출해 회당 평균 글자 수를 계산
- 직접 입력 모드 없이도 입력창에서 값을 바로 수정해 사용 가능
- 읽은 시간 기준으로 분당 글자 수, 예상 총 글자 수, 분당 단어 수(WPM)를 즉시 계산
- 한국어 UI, 반응형 레이아웃, GitHub Pages 배포 지원

## 단어 수 추정 규칙

- 영문: 공백 기준 토큰을 1단어로 계산
- 한글: 약 2.4자당 1단어로 계산
- 숫자: 숫자 토큰을 1단어로 계산
- 기타 문자: 5자당 1단어로 보조 추정
- EPUB 본문 샘플이 있으면 그 문자 구성비를 사용하고, 없으면 기본값 `0.36 words/char`를 사용

이 값은 정확한 언어학적 계수가 아니라, 혼합 한영문 텍스트를 빠르게 비교하기 위한 휴리스틱입니다.

## 개발

```bash
npm install
npm run dev
```

## 테스트 및 빌드

```bash
npm test
npm run build
```

## GitHub Pages 배포

이 저장소에는 GitHub Actions 기반 Pages 배포 워크플로가 포함되어 있습니다.

1. GitHub 저장소의 `Settings > Pages > Build and deployment`에서 `GitHub Actions`를 선택합니다.
2. 기본 브랜치(`main`)에 푸시하면 `.github/workflows/deploy.yml`이 실행됩니다.
3. 워크플로는 저장소 이름을 읽어 Vite `base` 경로를 자동 설정합니다.

로컬 빌드에서 다른 base 경로가 필요하면 아래처럼 지정할 수 있습니다.

```bash
BASE_PATH=/your-repo-name/ npm run build
```
