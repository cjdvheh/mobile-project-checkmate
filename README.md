# 체크메이트(CheckMate) — MP4: 온디바이스 OCR로 종이 메모 가져오기

종이 메모 사진에서 기기 안에서(네트워크 없이) 글자를 읽어, 줄마다 할 일 후보로 만들고 골라서 추가하는 기능입니다.

## 구현 요약

메모 사진 → OCR → 후보 줄 → 선택·수정·제외 → 할 일 목록 추가 순서로 동작합니다. MP3의 동기화 코드는 고치지 않았고, 추가는 기존 `addTask`를 그대로 씁니다.

| 단계 | 구현 | 코드 위치 |
|---|---|---|
| 시작 | 할 일 입력창 오른쪽의 **카메라 버튼**(메모 가져오기) → 하단 시트에서 "카메라로 촬영 / 앨범에서 선택" | `app/src/components/TaskInput.jsx`, `app/src/components/MemoImportSheet.jsx` |
| 사진 입력 | `expo-image-picker`, `quality: 1`·`allowsEditing: false`(축소·압축 없는 원본). 선택을 취소하면 아무것도 만들지 않음 | `app/src/hooks/useMemoImport.js` |
| OCR | `@react-native-ml-kit/text-recognition`(ML Kit Text Recognition v2), `TextRecognitionScript.KOREAN`, 기기 내 처리. `performance.now()`로 인식 시간(ms) 측정. 실패해도 앱이 죽지 않고 `error`를 돌려줌 | `app/src/services/ocr.js` |
| 후보 줄 | 앞뒤 공백·빈 줄 제거, 불릿/번호/체크박스(`-` `•` `*` `1.` `1)` `(1)` `□` `☐` `☑` 등) 제거, 2글자 미만 제거, 중복 제거, 100자 이내로 자름 | `app/src/utils/parseLines.js` (테스트 `app/tests/parseLines.test.mjs`) |
| 검토 | 후보마다 체크박스(기본 선택)·글자 직접 수정·줄 삭제, 카테고리 선택, 인식 처리 시간(ms) 표시, "n개 추가"·"취소" | `app/src/components/OcrReviewModal.jsx` |
| 추가 | 체크한 줄만 각각 독립 할 일로 `addTask` 호출(메모 순서 유지) | `app/src/app/index.jsx` (`saveMemo`) |

- **원본 미저장:** 사진 uri는 화면 상태(state)에만 두고 AsyncStorage·Firestore에 쓰지 않습니다. 검토 화면이 저장·취소·닫기로 끝나면 `app/src/hooks/useMemoImport.js`의 `finish()`가 앱 캐시 안의 임시 파일만 `deleteAsync(uri, { idempotent: true })`로 삭제합니다(갤러리 원본은 건드리지 않음).
- **권한 거부:** 카메라 권한을 거부하면 "카메라 권한이 필요해요. 설정에서 허용하거나 앨범에서 선택해 주세요" 안내와 **설정 열기**·**앨범에서 선택** 버튼을 보여 줍니다. 앨범 선택은 카메라 권한이 필요 없습니다.
- **글자가 없을 때:** 후보가 0개면 "인식된 글자가 없어요. 다른 사진으로 다시 시도해 주세요", 인식 자체가 실패하면 "글자를 인식하지 못했어요. 사진을 다시 찍거나 다른 사진을 선택해 주세요."를 보여 줍니다.
- **로그:** 실패 시 오류 코드만 남기고 이미지 경로·인식 텍스트는 남기지 않습니다.

## 처리 시간 측정

검토 화면에 표시되는 "인식 처리 시간"(`TextRecognition.recognize` 호출 전후 `performance.now()` 차이)을 기록했습니다.

| 번호 | 네트워크 | 기기 | 입력 조건 | 인식 시간(ms) |
|---|---|---|---|---|
| 1 | 온라인(Wi-Fi) | Galaxy A34 (SM-A346N, Android 16) | 종이 메모 사진 1장(6줄), 동일 이미지 | 783 |
| 2 | 온라인(Wi-Fi) | Galaxy A34 (SM-A346N, Android 16) | 동일 이미지 | 585 |
| 3 | 온라인(Wi-Fi) | Galaxy A34 (SM-A346N, Android 16) | 동일 이미지 | 472 |
| 4 | 온라인(Wi-Fi) | Galaxy A34 (SM-A346N, Android 16) | 동일 이미지 | 339 |
| 5 | 온라인(Wi-Fi) | Galaxy A34 (SM-A346N, Android 16) | 동일 이미지 | 289 |
| 평균 | 온라인(Wi-Fi) |  |  | 494 |
| 6 | 비행기 모드 | Galaxy A34 (SM-A346N, Android 16) | 동일 이미지 | 293 |
| 7 | 비행기 모드 | Galaxy A34 (SM-A346N, Android 16) | 동일 이미지 | 368 |
| 8 | 비행기 모드 | Galaxy A34 (SM-A346N, Android 16) | 동일 이미지 | 338 |
| 9 | 비행기 모드 | Galaxy A34 (SM-A346N, Android 16) | 동일 이미지(6줄 인식 후 잘못 읽힌 줄 삭제) | 443 |
| 평균 | 비행기 모드 |  |  | 361 |

## 실행 절차

- Node.js 24.13.0, Expo SDK 58 (expo 58.0.23), React Native 0.88.1
- 실행 기기: Galaxy A34 (모델 SM-A346N, Android 16 실기기) — MP3의 기기 B와 동일, 개발 빌드(expo-dev-client)
- ML Kit은 네이티브 모듈이라 **Expo Go에서는 실행되지 않습니다.** `expo-dev-client`로 만든 개발 빌드가 필요합니다.

```bash
# 1) 프로젝트 폴더로 이동
cd app

# 2) 패키지 설치 (package-lock.json 기준)
npm install

# 3) Firebase 설정: zip 루트의 .env.example을 app 폴더에 .env로 복사한 뒤 값 입력 (.env는 제출하지 않음)
copy ..\.env.example .env

# 4) USB로 연결한 Android 실기기에 개발 빌드 설치·실행 (USB 디버깅 허용 필요)
npx expo run:android

# 5) 이후에는 개발 서버만 실행하고 기기에서 앱을 연다
npx expo start --dev-client
```

OCR 기능은 `.env` 없이도 동작합니다. `.env`는 MP3 동기화(Firebase)에만 필요합니다.

## 확인 방법

### ① 사진에서 후보를 만들고 선택해 저장
- 조작: 할 일 입력창 오른쪽의 카메라 버튼 → "앨범에서 선택" → 메모 사진 선택 → 검토 화면에서 후보 한 줄의 글자를 고치고, 한 줄은 체크 해제 또는 삭제 → 카테고리 선택 → "n개 추가"
- 기대 결과: 메모 줄이 불릿·번호가 빠진 후보로 보이고 인식 처리 시간(ms)이 표시됨. 체크한 줄만 고친 내용 그대로, 메모 순서대로 목록 맨 위에 추가됨
- 04, 05는 서로 다른 실행이며, 05는 잘못 읽힌 줄을 삭제하고 정상 인식된 줄만 추가한 결과임
- 스크린샷: 01_import_menu.jpg, 02_picker.jpg, 03_candidates.jpg, 04_candidates_edit.jpg, 05_list_added.jpg

### ② 비행기 모드에서 인식
- 조작: 비행기 모드 켜기(Wi-Fi 꺼짐 확인) → 입력창의 카메라 버튼 → 사진 선택 → 검토 → "n개 추가"
- 기대 결과: 네트워크 없이 인식·검토·추가까지 완료됨(인식 경로에 네트워크 호출 없음)
- 07은 6줄 후보 전체, 06·08은 같은 방식으로 잘못 읽힌 줄을 삭제하고 2줄만 추가한 실행(인식 시간 443ms)임
- 스크린샷: 06_airplane_on.jpg, 07_airplane_candidates.jpg, 08_airplane_added.jpg

### ③ 원본 사진 미저장 + 권한 거부 안내
- 조작: 기기 설정에서 앱의 카메라 권한 거부 → 입력창의 카메라 버튼 → "카메라로 촬영". 글자가 없는 사진을 선택해 검토 화면 확인
- 기대 결과: 앱이 종료되지 않고 권한 안내와 "설정 열기"·"앨범에서 선택" 버튼이 보임. 글자가 없는 사진은 "인식된 글자가 없어요…" 안내가 보이고 할 일이 생기지 않음. 원본 삭제는 `app/src/hooks/useMemoImport.js`의 `finish()`가 담당: 검토 화면이 저장·취소·닫기로 끝나면 앱 캐시 안의 임시 파일만 `deleteAsync(uri, { idempotent: true })`로 지우고 state를 비움(갤러리 원본은 건드리지 않음). 사진 uri를 저장소(AsyncStorage·Firestore)에 쓰는 코드는 없음
- 스크린샷: 09_permission_denied.jpg, 10_no_text.jpg

### ④ 처리 시간 측정 결과
- 조작: 같은 이미지를 온라인 5회, 비행기 모드 4회 인식하고 검토 화면의 "인식 처리 시간"을 기록
- 기대 결과: 위 "## 처리 시간 측정" 표에 9회 값과 각 평균이 기록됨
- 스크린샷: 03_candidates.jpg, 07_airplane_candidates.jpg (인식 처리 시간 표시 화면)

### ⑤ 실행 절차와 확인 방법 섹션 존재
- 조작: 이 README의 "## 실행 절차"와 "## 확인 방법" 확인
- 기대 결과: 실행 명령(코드 블록)과 기준별 조작·기대 결과·스크린샷이 있음
- 스크린샷: 없음

알려진 한계: ML Kit v2는 인쇄체 기준이라 한글 손글씨는 인식 정확도가 낮음(인쇄체는 정상 인식). Android 실기기에서만 확인함.

시험 데이터: 직접 쓴 6줄 종이 메모를 휴대폰 카메라로 촬영한 사진. 개인정보 없음.
네트워크: 일반 확인은 Wi-Fi, 비행기 모드 확인은 비행기 모드 켠 상태(06~08번)
