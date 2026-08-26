---
문서번호: KPBMA-EDU-00X-FDS
시스템명: 실험실 재고관리(시약, 표준품)
영문명칭: RSMS
조: 5
버전: 1.1
작성일: 2026-08-26
작성자: AI Agent (공급자 역할, 소프트웨어개발팀)
문서상태: 초안 (검토 대기)
개정사유: 대시보드 범위 제외와 추적성 상태 반영
---

# 1. 서론 및 적용 범위 / Introduction and Scope

## 1.1 목적 / Purpose

본 기능 및 설계 규격서(Functional Design Specification, 이하 FDS)는 한국제약바이오협회 CSV 실습과정 5조가 GMP 교육 목적으로 자체 개발한 실험실 재고관리(시약, 표준품)(RSMS)의 기능 규격과 설계 규격을 정의한다. 본 문서는 사용자 요구사항 규격서(URS)의 요구가 구현되었는지 확인하는 설계 적격성평가(DQ)의 대조 기준이며, 설치 및 운전 적격성평가(IOQ) 계획의 기초 자료로 활용된다. 본 프로젝트에서는 기능 규격서(FS)와 설계 규격서(DS)를 하나의 문서로 통합한다.

## 1.2 범위 / Scope

본 문서는 실험실 재고관리(시약, 표준품)을 구성하는 Next.js 웹 애플리케이션과 데이터 저장소인 구글 시트의 기능 및 설계 규격에 적용된다. 본 문서는 2026-08-26 기준 구현 상태인 버전 v1.1을 기술한다. URS-F-001부터 URS-F-163까지의 구현 범위 조항은 기능 규격 또는 설계 규격에 연결한다. 빠른 QA 모드에서는 모든 계정의 비밀번호를 1234로 고정하고 비밀번호 변경, 복잡성, 최근 5개 이력, 90일 만료를 적용하지 않으므로 URS-F-125부터 URS-F-129와의 차이는 DQ에서 별도로 평가한다. 실제 교육장 브라우저 성능과 배포 환경 측정은 환경 검증 대상으로 남아 있다.

다음 URS 조항은 사용자 요청에 따라 본 버전의 구현 범위에서 제외한다. 사유는 DECISIONS.md D-017과 같다.

- URS-F-073: 메인 대시보드의 승인대기, 미개봉, 개봉, 유효기간 임박, 만료, 소진 및 폐기 Lot 수 구분 표시. 교육용 대시보드는 승인대기, 재고부족, 유효기간임박, 만료의 4개 카드만 유지한다.

# 2. 시스템 개요 / System Overview

## 2.1 사용 목적 / Intended Use

실험실 재고관리(시약, 표준품)은 교육용 시약과 표준품의 품목 기준정보, 입고, 승인, 개봉, 사용, 재고조정, 폐기, 보관위치와 감사추적을 Lot 단위로 관리한다. 사용자는 역할에 따라 허용된 업무를 수행하고 현재 재고, 유효기간, 알람, 관리대장과 라벨을 조회한다. 승인과 반려에는 검토자의 전자서명을 적용하고 변경성 업무는 서버에서 권한, 상태, 수량과 시간 조건을 재검사한다. 본 시스템은 GMP 교육 목적으로 자체 개발된 GAMP Category 5 시스템이며 실제 GMP 운영에 직접 사용하지 않는다.

## 2.2 시스템 설명 / System Description

사용자는 최신 웹 브라우저로 웹 애플리케이션에 접속하고 계정과 역할에 따라 허용된 화면을 사용한다. 브라우저는 업무 데이터를 로컬 저장소에 보관하거나 구글 시트를 직접 호출하지 않고 `/api/*` 서버 라우트와 통신한다. 서버 라우트는 httpOnly 세션, 역할, 입력값, 상태 전이, 계산, 전자서명 비밀번호와 멱등성을 검사한 후 서비스 계정으로 구글 시트를 조회하거나 갱신한다. 구글 시트는 계정, 기준정보, 업무 기록, 전자서명과 감사추적의 영속 저장소로 사용된다.

## 2.3 시스템 구성 / System Configuration

본 시스템은 사용자 PC의 웹 브라우저, Vercel 배포를 전제로 한 Next.js App Router 웹 애플리케이션, 서버 라우트와 데이터 저장용 구글 스프레드시트 한 파일로 구성된다. 사용자는 배포 URL 또는 교육용 개발 서버 주소의 `/login` 경로로 접속한다. 애플리케이션 서버와 구글 시트는 서비스 계정 자격으로 연동하며 인터넷 연결과 외부 관리형 서비스 가용성에 의존한다.

## 2.4 시스템 컴포넌트 구성 / System Component Configuration

| 컴포넌트 / Component | 구분 / Type | 주요 역할 / Primary Role | 비고 / Remarks |
|---|---|---|---|
| 웹 애플리케이션 (Next.js) | 클라이언트 화면과 서버 API | 역할별 화면 제공, 입력 검증, 상태 전이, 계산, 전자서명, 조회와 인쇄를 수행한다. | 배포 전제: Vercel |
| 구글 스프레드시트 | 데이터 저장소 | 계정, 기준정보, Lot, 거래, 전자서명, 감사추적과 멱등성 탭을 영속 보존한다. | 서비스 계정 편집자 공유 |
| Vercel | 애플리케이션 실행 환경 | Next.js 서버 렌더링과 Node.js API 라우트를 실행한다. | 실제 배포 검증 대기 |
| 웹 브라우저 | 사용자 접속 환경 | 화면을 표시하고 `/api/*` 요청을 전송하며 인쇄 대화상자를 실행한다. | Chrome 등 최신 버전 |

## 2.5 전체 업무 흐름 / Overall Workflow

로그인 → 기준정보 확인 → 입고 임시저장과 승인요청 → 전자서명 승인 또는 반려 → 개봉과 사용 → 재고조정, 폐기와 보관위치 이동 → 재고, 알람, 감사추적과 출력 조회의 순서로 업무가 진행된다. ADMIN은 계정과 기준정보를 관리한다. TESTER는 입고를 작성하고 승인된 Lot의 개봉, 사용, 재고조정과 폐기 요청, 보관위치 이동을 수행한다. APPROVER는 입고, 재고조정과 폐기 요청을 검토하고 본인 비밀번호를 재입력하여 승인하거나 반려한다. 모든 역할은 허용 범위에서 재고, 관리대장, 라벨, MSDS, 알람, 창고와 감사추적을 조회한다. 변경 결과는 구글 시트에 저장되고 최신 목록은 사용자가 새로고침하거나 화면을 다시 열 때 재조회된다.

# 3. 기능 규격 / Functional Specification

## 3.1 접근 관리 및 보안 / Access Control & Security

로그인 화면은 계정 선택, 아이디, 비밀번호 순서로 입력을 제공하며 계정 선택 시 교육용 아이디와 초기 비밀번호를 채운다. 인증 성공 시 서버가 구글 시트의 세션 기록과 httpOnly 쿠키를 발급한다. 화면과 API는 ADMIN, TESTER, APPROVER 역할을 서버에서 검사하고 허용되지 않은 접근을 로그인 또는 메인 화면으로 이동시키거나 오류 응답으로 차단한다. 빠른 QA 모드에서는 비밀번호 변경과 만료 통제를 비활성화하지만 로그인 실패 잠금, 관리자 잠금 해제, 유휴 세션 만료와 로그아웃 무효화는 적용한다.

| No. | FS ID | 기능 규격 / Functional Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | FS-001 | 서버는 ADMIN, TESTER, APPROVER 역할과 메뉴 권한을 검사하고 허용되지 않은 페이지를 메인 화면으로 이동시키며 허용되지 않은 API 요청을 차단한다. | URS-F-119, URS-F-122 |
| 2 | FS-002 | ADMIN이 사용자 ID, 성명, 역할과 상태를 입력하면 서버는 사용자 ID 중복과 역할을 검사하고 계정을 생성한다. | URS-F-120, URS-F-121 |
| 3 | FS-003 | ADMIN이 사유와 함께 계정 성명, 역할 또는 활성 상태를 변경하면 서버는 변경을 저장하고 역할 변경 또는 비활성화 대상의 기존 세션을 무효화하며 기존 업무기록은 유지한다. | URS-F-123, URS-F-124 |
| 4 | FS-004 | 빠른 QA 모드에서는 신규 계정 생성과 비밀번호 초기화 시 비밀번호를 1234로 설정하고 비밀번호 상태를 정상으로 유지하며 비밀번호 변경, 복잡성, 최근 5개 이력과 90일 만료를 적용하지 않는다. | URS-F-125, URS-F-126, URS-F-127, URS-F-128, URS-F-129, URS 근거 없음 (DECISIONS.md D-012, 수정 요청 2026-08-25) |
| 5 | FS-005 | 사용자가 아이디와 비밀번호를 제출하면 서버는 활성 상태, 잠금 상태, 역할과 비밀번호 일치를 확인하고 성공 시 역할 세션을 발급하며 비밀번호 입력은 화면에서 마스킹되고 사용자 조회 API에 저장 비밀번호가 포함되지 않는다. | URS-F-126, URS-F-134 |
| 6 | FS-006 | 비밀번호가 5회 연속 일치하지 않으면 서버는 계정을 잠그고 로그인에 5회 연속 실패하여 계정이 잠금되었습니다.를 표시하며 ADMIN은 사유를 입력하여 잠금을 해제한다. | URS-F-130 |
| 7 | FS-007 | 로그인 후 15분간 활동이 없으면 서버는 세션을 IDLE_TIMEOUT으로 무효화하고, 사용자가 로그아웃하면 현재 세션을 즉시 무효화한 뒤 다시 로그인을 요구한다. | URS-F-131, URS-F-132, URS-F-133 |
| 8 | FS-008 | 로그인, 계정 생성과 변경, 비밀번호 초기화, 잠금과 해제, 역할 변경, 자동 로그아웃과 로그아웃은 보안 감사추적에 기록된다. | URS-F-124, URS-F-130, URS-F-131, URS-F-141 |

## 3.2 실험실 재고 및 보관 관리 / Laboratory Inventory and Storage Management

| No. | FS ID | 기능 규격 / Functional Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | FS-009 | ADMIN이 품목유형, 상세구분과 품목명을 입력하면 서버는 허용 조합과 필수값을 검사하고 시약은 RGT-0001, 표준품은 STD-0001 형식의 중복되지 않는 품목코드를 자동 부여하며 사용자의 코드 변경을 허용하지 않는다. | URS-F-001, URS-F-002, URS-F-003, URS-F-004, URS-F-005, URS-F-006, URS-F-007 |
| 2 | FS-010 | ADMIN이 단위, 1 EA당 기본 수량, 보관조건, 최대 개봉 수량과 최소 재고를 설정하면 서버는 허용 단위와 수량을 검사하고 보관조건이 기타이면 상세내용을 필수로 요구한다. | URS-F-008, URS-F-009, URS-F-050, URS-F-088, URS 근거 없음 (DECISIONS.md D-013, 수정 요청 2026-08-26) |
| 3 | FS-011 | ADMIN은 제조사와 창고, Rack, 열, 단으로 구성된 보관위치를 등록하고 사유와 함께 기준정보를 수정하거나 비활성화하며 TESTER와 APPROVER는 기준정보를 조회만 한다. 비활성 기준정보는 신규 선택에서 제외되고 기존 기록의 스냅샷은 유지된다. | URS-F-010, URS-F-011, URS-F-012, URS-F-013, URS-F-014 |
| 4 | FS-012 | ADMIN이 품목별 MSDS 문서명과 http 또는 https URL을 등록하면 모든 역할이 MSDS 목록에서 품목과 참조 URL을 조회한다. | URS-F-015, URS 근거 없음 (DECISIONS.md D-007, 2026-08-25) |
| 5 | FS-013 | TESTER가 활성 품목을 선택하면 화면은 품목유형, 상세구분, 품목명, 품목에 연결된 활성 제조사, 단위와 보관조건을 읽기 전용으로 표시하고 활성 보관위치만 선택하게 한다. | URS-F-016, URS-F-017, URS-F-018, URS-F-023, URS-F-024, URS-F-025, URS 근거 없음 (DECISIONS.md D-016, 수정 요청 2026-08-26) |
| 6 | FS-014 | 신규 입고 저장 시 서버는 품목유형과 입고일을 기준으로 RGT-YYYYMMDD-0001 또는 STD-YYYYMMDD-0001 형식의 관리번호를 순차 생성하고 중복 또는 4자리 순번 초과를 차단한다. | URS-F-019, URS-F-020, URS-F-021, URS 근거 없음 (DECISIONS.md D-008, 2026-08-25) |
| 7 | FS-015 | TESTER가 Lot No., 입고일, 제조사 유효기간, 입고 EA, 보관위치와 개봉 후 사용기간을 입력하면 서버는 필수값, 미래 입고일, 날짜 순서와 양의 정수 EA를 검사하고 입고 EA와 1 EA당 기본 수량을 곱하여 총 입고수량을 계산한다. | URS-F-022, URS-F-026, URS-F-027, URS-F-028, URS-F-029, URS-F-030, URS 근거 없음 (DECISIONS.md D-013, 수정 요청 2026-08-26) |
| 8 | FS-016 | 신규 입고는 임시저장으로 생성되고 작성한 TESTER만 수정할 수 있으며 확인 동작으로 필수 검증을 다시 수행한 후 승인대기로 전환하고 요청자와 요청일시를 기록한다. 반려 기록은 같은 흐름으로 수정 후 재요청할 수 있다. | URS-F-031, URS-F-032, URS-F-033, URS-F-045, URS 근거 없음 (DECISIONS.md D-016, 수정 요청 2026-08-26) |
| 9 | FS-017 | 승인관리 화면은 입고, 재고조정과 폐기 요청을 조회하며 승인대기 입고의 전체 필수정보, 요청자와 요청일시를 표시하고 승인대기 기록의 수정을 차단한다. | URS-F-034, URS-F-035, URS-F-036 |
| 10 | FS-018 | APPROVER가 승인과 현재 비밀번호를 입력하면 서버는 본인 비밀번호를 재확인하고 전자서명에 사용자 ID, 성명, 일시, 의미 Approved를 기록하며 입고를 승인완료, 현재 재고를 총 입고수량, 재고상태를 미개봉으로 전환한다. | URS-F-037, URS-F-038, URS-F-039, URS-F-040, URS-F-041 |
| 11 | FS-019 | APPROVER가 반려사유와 현재 비밀번호를 입력하면 서버는 의미 Rejected 전자서명을 기록하고 입고를 반려로 전환하며, TESTER 재요청 시에도 이전 요청, 반려와 전자서명 이력을 보존한다. | URS-F-042, URS-F-043, URS-F-044, URS-F-045, URS-F-046, URS-F-047 |
| 12 | FS-020 | TESTER가 승인완료이고 양의 재고를 가진 미개봉 Lot을 개봉하면 서버는 만료, 폐기, 중복 개봉과 품목별 최대 개봉 수량을 검사하고 개봉 사용자와 일시를 기록한 뒤 상태를 개봉으로 변경한다. | URS-F-048, URS-F-049, URS-F-050, URS-F-051, URS-F-054, URS-F-055 |
| 13 | FS-021 | 개봉 시 서버는 개봉일에 개봉 후 사용기간을 더하여 개봉 후 사용기한을 계산하고 제조사 유효기간과 비교하여 더 빠른 날짜를 실제 사용가능기한으로 결정한다. | URS-F-052, URS-F-053 |
| 14 | FS-022 | TESTER는 승인완료, 개봉, 양의 재고, 실제 사용가능기한 이내이고 폐기되지 않은 Lot만 사용 대상으로 선택하며 미개봉, 만료, 소진 또는 폐기 Lot의 사용을 차단한다. | URS-F-056, URS-F-057, URS-F-062, URS-F-063 |
| 15 | FS-023 | TESTER가 사용수량과 사용내용을 입력하면 서버는 Lot 단위를 읽기 전용으로 적용하고 양수, 현재 재고 이하와 단위 일치를 검사한 후 사용자와 사용일시를 기록한다. | URS-F-058, URS-F-059, URS-F-060, URS-F-061 |
| 16 | FS-024 | 사용 저장 시 서버는 사용 전 재고에서 사용수량을 한 번 차감하고 EA는 정수, 그 외 단위는 소수점 이하 최대 3자리로 처리하며 결과가 0이면 재고상태를 소진으로 변경한다. | URS-F-064, URS-F-065, URS-F-066, URS-F-067, URS-F-068 |
| 17 | FS-025 | 저장된 사용기록은 직접 수정하거나 삭제할 수 없고 등록한 TESTER가 사유를 입력하여 무효로 전환할 수 있으며 무효 처리자와 일시를 남긴다. 무효 전환은 현재 재고를 자동 복원하지 않고 재고조정으로 보정한다. | URS-F-069, URS-F-070, URS-F-071, URS-F-072 |
| 18 | FS-026 | 메인 대시보드는 승인대기, 재고부족, 유효기간임박, 만료의 4개 카드와 상태명, 색상, 건수와 개별 목록을 표시하고 선택한 조건의 재고조회 또는 알람 화면으로 이동한다. 각 서버 렌더링과 수동 새로고침은 최신 Lot과 알람 값을 다시 계산한다. | URS-F-074, URS-F-075, URS-F-076, URS 근거 없음 (DECISIONS.md D-014, D-017, 수정 요청 2026-08-26) |
| 19 | FS-027 | 서버는 KST 현재 날짜를 기준으로 미개봉 Lot에는 제조사 유효기간을, 개봉 Lot에는 제조사 유효기간과 개봉 후 사용기한 중 빠른 날짜를 적용하고 제조사 잔여 1일부터 30일과 개봉 후 잔여 1일부터 7일 알람을 각각 생성한다. | URS-F-077, URS-F-078, URS-F-079, URS-F-080, URS-F-081, URS-F-082 |
| 20 | FS-028 | 실제 사용가능기한 다음 날부터 Lot을 만료로 판정하고 사용을 제한하며 기존 이력을 유지한다. 상태는 폐기, 만료, 소진, 개봉, 미개봉 우선순위로 판정하고 조정 승인으로 소진 Lot 재고가 양수가 되면 개봉 이력에 따라 상태를 복원하며 품목 합계가 최소 재고 이하이면 재고부족 알람을 생성한다. | URS-F-083, URS-F-084, URS-F-085, URS-F-086, URS-F-087, URS-F-088 |
| 21 | FS-029 | TESTER가 승인완료이고 폐기되지 않은 Lot의 조정 후 수량과 조정사유를 입력하면 서버는 0 이상과 Lot 단위를 검사하고 승인대기 재고조정 요청을 생성하며 결정 전까지 실제 재고를 유지하고 다른 재고 변경 업무를 차단한다. | URS-F-089, URS-F-090, URS-F-091, URS-F-092, URS-F-094 |
| 22 | FS-030 | APPROVER가 재고조정을 전자서명 승인하면 조정 전후 수량, 사유, 요청자, 승인자와 일시를 기록하고 현재 재고와 상태를 갱신하며, 반려하면 사유를 저장하고 현재 재고를 변경하지 않는다. | URS-F-093, URS-F-095, URS-F-096, URS-F-097, URS-F-098 |
| 23 | FS-031 | TESTER가 승인완료이고 폐기되지 않은 Lot에 폐기사유를 입력하면 서버는 승인대기 폐기 요청을 생성하고 다른 재고 변경 업무를 차단한다. APPROVER가 전자서명 승인하면 상태를 폐기로 변경하고 후속 개봉, 사용과 조정을 차단하며 반려하면 사유와 기존 상태를 유지한다. | URS-F-099, URS-F-100, URS-F-101, URS-F-102, URS-F-103 |
| 24 | FS-032 | 사용자는 재고 목록에서 품목유형, 상세구분, 품목명, 제조사, Lot No., 관리번호, 승인상태, 재고상태, 보관위치와 유효기간 조건을 조합하거나 초기화하여 검색하고 Lot 상세에서 입고, 승인, 반려, 개봉, 사용, 조정과 폐기 이력을 시간순으로 조회한다. | URS-F-104, URS-F-105, URS-F-106, URS-F-107, URS-F-108, URS-F-109 |
| 25 | FS-033 | 사용자가 승인된 시약 또는 표준품 Lot을 선택하면 시스템은 품목, 제조사, Lot, 유효기간, 보관정보와 일자별 입고량, 사용량, 재고량, 사용내용과 사용자를 포함한 관리대장을 화면과 인쇄 형식으로 제공한다. | URS-F-110, URS-F-111, URS-F-112 |
| 26 | FS-034 | 사용자가 재고, 사용이력 또는 관리대장을 내보내면 서버는 Excel에서 열 수 있는 CSV 파일에 KST 추출일시, 추출자 ID와 성명, 데이터 종류와 적용 조회조건을 포함하고 추출 행위를 감사추적에 기록한다. | URS-F-113, URS-F-118 |
| 27 | FS-035 | 승인완료이고 미개봉 또는 개봉인 Lot만 공식 라벨 대상으로 제공하며 라벨에 관리번호 바코드, 품목, 제조사, Lot, EA 환산 현재 재고와 단위, 위치, 보관조건과 유효기간을 표시한다. 그 밖의 승인 또는 재고상태는 라벨 출력을 차단한다. | URS-F-114, URS-F-115, URS-F-116, URS-F-117, URS 근거 없음 (DECISIONS.md D-007, D-011, 수정 요청 2026-08-26) |
| 28 | FS-036 | 창고 모니터링은 창고별 Rack Grid와 각 셀의 Lot 배치, 위험도 요약과 상세를 표시하고 품목명, Lot No. 또는 관리번호 검색으로 현재 창고, Rack, 열과 단을 확인한다. | URS-F-150, URS-F-151, URS-F-152, URS-F-153, URS-F-154, URS-F-155, URS 근거 없음 (DECISIONS.md D-015, 수정 요청 2026-08-26) |
| 29 | FS-037 | TESTER가 승인완료이고 폐기되지 않은 Lot의 활성 보관위치와 이동사유를 입력하면 서버는 한 개의 현재 위치를 갱신하고 이전 위치, 새 위치, 사유, 사용자와 일시를 이동이력과 감사추적에 추가한다. 재고조회, Lot 상세과 창고 모니터링은 다음 조회에서 최신 위치와 보관현황을 표시한다. | URS-F-156, URS-F-157, URS-F-158, URS-F-159, URS-F-160, URS-F-161, URS-F-162, URS-F-163 |

## 3.3 데이터 처리 / Data Processing

| No. | FS ID | 기능 규격 / Functional Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | FS-038 | 서버는 기준정보와 입고 입력의 필수값, 허용 목록, 중복, 양수, 소수점 자릿수, 미래 날짜와 날짜 순서를 검사하고 오류가 있으면 해당 업무 저장을 차단한다. | URS-F-002, URS-F-003, URS-F-004, URS-F-005, URS-F-007, URS-F-008, URS-F-009, URS-F-017, URS-F-021, URS-F-026, URS-F-027, URS-F-028, URS-F-029, URS-F-030, URS-N-001 |
| 2 | FS-039 | 서버는 입고 EA와 1 EA당 기본 수량을 곱하여 총 입고수량과 승인 재고를 계산하고 EA는 정수, 그 외 단위는 소수점 이하 최대 3자리로 정규화한다. | URS-F-025, URS-F-026, URS-F-027, URS-F-041, URS-F-066, URS-F-067, URS-D-003 |
| 3 | FS-040 | 서버는 개봉 후 사용기한, 실제 사용가능기한, 사용 후 재고와 재고상태를 다시 계산하며 재고상태 우선순위와 KST 날짜 기준을 적용한다. | URS-F-052, URS-F-053, URS-F-064, URS-F-065, URS-F-068, URS-F-077, URS-F-078, URS-F-079, URS-F-083, URS-F-085, URS-F-086, URS-F-087 |
| 4 | FS-041 | 서버는 입고, 승인, 개봉, 사용, 재고조정과 폐기의 현재 상태를 검사하고 허용된 다음 상태로만 전이하며 승인대기 요청이 있으면 충돌하는 변경을 차단한다. | URS-F-033, URS-F-035, URS-F-040, URS-F-044, URS-F-054, URS-F-068, URS-F-092, URS-F-094, URS-F-097, URS-F-098, URS-F-100, URS-F-103 |
| 5 | FS-042 | 모든 변경 요청은 사용자, 행위, request_id와 정렬된 요청 본문의 해시를 저장하고 동일 요청의 재시도에는 기존 결과를 반환하며 같은 request_id의 다른 내용 또는 처리 중 중복은 409로 차단한다. | URS-I-003, URS 근거 없음 (DECISIONS.md D-008, D-010, 2026-08-25) |
| 6 | FS-043 | 목록과 상세는 폴링 없이 서버의 최신 구글 시트 값을 조회하고 수동 새로고침, 조회조건 초기화와 조건 링크를 제공하며 상태명과 색상을 함께 표시한다. | URS-F-074, URS-F-075, URS-F-076, URS-F-104, URS-F-105, URS-F-106, URS-F-107, URS-F-163, URS-N-003 |

## 3.4 전자기록 데이터 관리 / Electronic Records & Data Management

| No. | FS ID | 기능 규격 / Functional Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | FS-044 | 계정, 기준정보, Lot, 승인, 전자서명, 개봉, 사용, 조정, 폐기, 위치 이동과 감사추적은 구글 시트 탭에 영속 저장되고 관리번호 또는 사용자 ID로 연결되며 상태가 비활성, 소진, 만료 또는 폐기로 바뀌어도 기존 기록을 유지한다. | URS-F-047, URS-F-084, URS-F-109, URS-F-124, URS-F-135, URS-F-138, URS-F-140, URS-F-159, URS-D-002, URS-D-004, URS-D-005 |
| 2 | FS-045 | 업무기록의 물리 삭제 API를 제공하지 않고 승인완료 입고를 잠그며 사용기록은 무효 상태로 전환하고 재고조정, 폐기와 위치 이동은 원 기록과 별도 이력 행으로 추가한다. | URS-F-035, URS-F-069, URS-F-070, URS-F-135, URS-F-137 |
| 3 | FS-046 | 사용자 ID, 생성과 처리 일시, 관리번호, 품목코드, 계산 수량, 상태와 서명자는 서버가 부여하며 클라이언트가 자동 필드를 제출하면 저장을 거부한다. | URS-F-007, URS-F-019, URS-F-020, URS-F-021, URS-F-051, URS-F-058, URS-F-136, URS-D-001 |
| 4 | FS-047 | 기준정보 변경, 계정 변경, 반려, 사용 무효, 재고조정, 폐기와 위치 이동은 사유를 필수로 저장하고 변경 전후 값과 처리자 및 일시를 원 기록 또는 연결 이력에 보존한다. | URS-F-012, URS-F-042, URS-F-071, URS-F-090, URS-F-093, URS-F-096, URS-F-100, URS-F-102, URS-F-138, URS-F-157 |

## 3.5 감사추적 / Audit Trail

| No. | FS ID | 기능 규격 / Functional Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | FS-048 | 시스템은 로그인 성공과 실패, 계정 관리, 기준정보 변경, 입고, 승인요청, 전자서명 결정, 개봉, 사용, 사용 무효, 조정, 폐기, 위치 이동, 인쇄와 데이터 추출 행위를 감사추적에 추가한다. | URS-F-141, URS-F-142, URS-F-143, URS-F-147, URS-F-162 |
| 2 | FS-049 | 감사추적은 분류, 행위자 ID와 성명, 역할, 행위, 대상, 변경 전 값, 변경 후 값, 사유와 KST 일시를 저장하고 비밀번호, 개인키, 토큰, 쿠키와 비밀 필드를 REDACTED로 치환하며 수정과 삭제 API를 제공하지 않는다. | URS-F-144, URS-F-145, URS-F-148, URS-F-149 |
| 3 | FS-050 | 모든 역할은 감사추적을 분류, 행위자, 기간, 행위유형과 관리번호로 조회하고 ADMIN과 APPROVER는 필터 조건을 포함한 감사추적 보고서를 인쇄하거나 CSV로 내보낸다. | URS-F-146, URS-F-147, URS-F-148, URS-F-149 |

## 3.6 전자서명 / Electronic Signatures

| No. | FS ID | 기능 규격 / Functional Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | FS-051 | APPROVER가 입고, 재고조정 또는 폐기의 승인이나 반려를 선택하면 서버는 현재 로그인한 본인의 비밀번호 재입력을 요구하고 불일치 시 처리를 수행하지 않는다. | URS-F-037, URS-F-038, URS-F-043, URS-F-046, URS-F-095, URS-F-101 |
| 2 | FS-052 | 전자서명 완료 시 서버는 서명 대상 유형과 ID, 관리번호, 서명자 사용자 ID와 성명, KST 서명일시, 의미 Approved 또는 Rejected와 비밀번호 확인일시를 별도 전자서명 기록으로 저장하고 승인기록에 영구 연결한다. | URS-F-039, URS-F-043, URS-F-046, URS-F-047 |

## 3.7 인터페이스 및 통신 / Interfaces & Communication

| No. | FS ID | 기능 규격 / Functional Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | FS-053 | Next.js Node.js 서버는 GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY와 GOOGLE_SHEET_ID 환경 변수로 인증하고 googleapis를 사용하여 구글 스프레드시트 한 파일의 정의된 탭을 조회하고 갱신한다. | URS-I-001, URS-T-002, URS-C-001 |
| 2 | FS-054 | 브라우저는 구글 시트를 직접 호출하거나 localStorage와 sessionStorage에 업무 데이터를 저장하지 않고 `/api/*` JSON 또는 CSV 인터페이스를 cache no-store 방식으로 호출한다. | URS-I-001, URS-T-003, URS-T-001 |

## 3.8 오류처리 및 무결성 통제 / Error Handling & Data Integrity Controls

| No. | FS ID | 기능 규격 / Functional Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | FS-055 | 세션이 없으면 로그인이 필요합니다.를 표시하고 역할이 허용되지 않으면 접근 권한이 없습니다. 메인 화면으로 이동합니다.를 표시하거나 로그인 또는 메인 화면으로 이동한다. | URS-F-119, URS-F-122, URS-N-001 |
| 2 | FS-056 | 서버는 승인대기 상태의 기록은 TESTER가 수정하거나 삭제할 수 없어야 한다., 이미 개봉된 Lot에는 동일한 개봉 처리를 다시 수행할 수 없어야 한다., 사용수량이 현재 재고수량을 초과하는 경우 사용등록을 저장할 수 없어야 한다.와 같은 업무 차단 문구를 오류 응답으로 반환하고 변경을 저장하지 않는다. | URS-F-035, URS-F-055, URS-F-061, URS-N-001 |
| 3 | FS-057 | 서버는 만료, 소진, 폐기, 승인대기 조정 또는 폐기 요청, 부적합 라벨과 비활성 보관위치의 변경을 차단하고 상태 또는 사유를 포함한 한국어 오류를 표시한다. | URS-F-048, URS-F-057, URS-F-062, URS-F-063, URS-F-069, URS-F-094, URS-F-100, URS-F-114, URS-F-115, URS-F-156, URS-F-160, URS-F-161, URS-N-001 |
| 4 | FS-058 | 구글 시트 저장 또는 감사추적 기록이 실패하면 저장에 실패했습니다. 저장 완료로 처리되지 않았습니다. 다시 시도해 주세요.를 표시하고 성공으로 응답하지 않으며, 동일 request_id 충돌은 409로 응답한다. | URS-I-002, URS-I-003, URS-N-001 |
| 5 | FS-059 | 시스템 자동 일시는 ISO 8601의 KST 오프셋으로 서버가 저장하고 화면과 출력은 KST 날짜와 24시간 시각으로 표시하며 사용자가 자동 시각을 수정할 수 없다. | URS-F-139, URS-D-001, URS-T-004 |

# 4. 설계 규격 / Design Specification

본 장은 기능 규격이 어떻게 구현되는지를 기술하며, 설치 및 운전 적격성평가(IOQ)의 설치 확인 기준으로 활용된다.

## 4.1 구성 / Configuration

| No. | DS ID | 설계 규격 / Design Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | DS-001 | ADMIN은 계정과 기준정보 변경, 전체 조회, 관리대장과 감사추적 출력을 수행한다. TESTER는 입고 작성과 승인요청, 개봉, 사용, 본인 사용 무효, 조정과 폐기 요청, 위치 이동과 조회 출력을 수행한다. APPROVER는 요청 조회와 전자서명 승인 또는 반려, 전체 조회와 보고서 출력을 수행한다. 페이지와 API는 동일 역할 매트릭스를 서버에서 검사한다. | URS-F-119, URS-F-120, URS-F-122 |
| 2 | DS-002 | 애플리케이션은 Next.js 16.3.1 App Router, React 19.2.8, TypeScript와 Node.js 22 이상 구조이며 Vercel 배포와 Chrome 등 최신 브라우저 사용을 전제로 한다. 모든 데이터 페이지와 라우트는 동적 실행, 재검증 0, Node.js 런타임을 사용한다. | URS-T-001, URS-E-001, URS-N-002, URS-C-001, URS-C-002 |
| 3 | DS-003 | 운영 환경 변수는 GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY, GOOGLE_SHEET_ID를 사용하고 값은 문서와 소스에 기재하지 않는다. NODE_ENV는 프로덕션에서 세션 쿠키의 secure 속성을 활성화한다. | URS-T-002, URS-I-001 |
| 4 | DS-004 | 인증과 계정 API는 `/api/login`, `/api/login/session`, `/api/logout`, `/api/password/change`, `/api/admin/users`, `/api/admin/users/{id}`, `/api/admin/users/{id}/reset-password`, `/api/admin/users/{id}/unlock`로 구성된다. | URS-F-120, URS-F-121, URS-F-122, URS-F-123, URS-F-125, URS-F-126, URS-F-130, URS-F-131, URS-F-132, URS-F-133 |
| 5 | DS-005 | 업무 API는 `/api/master-data`, `/api/master-data/items`, `/api/master-data/items/{id}`, `/api/master-data/manufacturers`, `/api/master-data/manufacturers/{id}`, `/api/master-data/locations`, `/api/master-data/locations/{id}`, `/api/master-data/msds`, `/api/master-data/msds/{id}`, `/api/master-data/receipt-options`, `/api/receipts`, `/api/receipts/{management_no}`, `/api/receipts/{management_no}/submit`, `/api/lots`, `/api/lots/{management_no}`, `/api/lots/{management_no}/open`, `/api/lots/{management_no}/uses`, `/api/lots/{management_no}/adjustments`, `/api/lots/{management_no}/disposals`, `/api/lots/{management_no}/location-moves`, `/api/uses`, `/api/uses/{use_id}/invalidate`, `/api/approvals`, `/api/approvals/{request_id}/decision`로 구성된다. | URS-F-001, URS-F-015, URS-F-016, URS-F-033, URS-F-034, URS-F-048, URS-F-056, URS-F-089, URS-F-099, URS-F-104, URS-F-156, URS-I-001 |
| 6 | DS-006 | 조회와 출력 API는 `/api/dashboard`, `/api/alarms`, `/api/inventory-actions`, `/api/warehouse`, `/api/warehouse/search`, `/api/labels`, `/api/labels/{management_no}`, `/api/labels/{management_no}/print`, `/api/print/ledgers`, `/api/print/ledgers/{management_no}`, `/api/export/{kind}`, `/api/audit`, `/api/audit/export`, `/api/audit/print`, `/api/seed`로 구성된다. | URS-F-074, URS-F-075, URS-F-077, URS-F-104, URS-F-110, URS-F-113, URS-F-114, URS-F-118, URS-F-141, URS-F-146, URS-F-150, URS-I-001 |
| 7 | DS-007 | 세션은 `rsms_session` 이름의 httpOnly, sameSite strict 쿠키와 SESSIONS 탭의 세션 ID로 연결하며 프로덕션에서 secure를 적용한다. 서버는 15분 유휴, 로그아웃, 비밀번호 초기화, 계정 비활성화와 역할 변경 시 세션을 무효화한다. | URS-F-123, URS-F-130, URS-F-131, URS-F-132, URS-F-133 |
| 8 | DS-008 | 빠른 QA 모드는 `QA_FIXED_PASSWORD_MODE=true` 상수로 활성화되며 비밀번호 상태를 CURRENT로 계산하고 `/password` 화면을 메인으로 이동시키며 `/api/password/change`를 403으로 차단한다. 정식 검증 전에 예외 해제 또는 URS 개정이 필요하다. | URS-F-125, URS-F-126, URS-F-127, URS-F-128, URS-F-129, URS 근거 없음 (DECISIONS.md D-012, 수정 요청 2026-08-25) |
| 9 | DS-009 | 교육 이력은 TRAINING 탭에 역할별 교육용 시드 이수완료 기록으로 저장하며 변경내용과 영향은 DECISIONS.md, CHANGELOG.md, 추적성 문서와 Git 이력으로 관리한다. | URS-L-001, URS-L-002, URS-L-003, URS 근거 없음 (DECISIONS.md D-009, 2026-08-25) |

## 4.2 데이터 설계 / Data Design

구글 스프레드시트 한 파일에는 다음 18개 탭을 두며, 각 탭의 헤더는 아래 순서로 유지한다. 기존 탭에 호환 열이 필요하면 끝에 추가하고 기존 열을 삭제하거나 순서를 변경하지 않는다.

| No. | DS ID | 설계 규격 / Design Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | DS-010 | USERS 탭: id, user_id, name, password, role, status, lock_state, failed_login_count, password_state, must_change_password, password_changed_at, password_expires_at, created_at, updated_at | URS-F-120, URS-F-121, URS-F-123, URS-F-125, URS-F-126, URS-F-127, URS-F-128, URS-F-129, URS-F-130, URS-F-134, URS-D-002 |
| 2 | DS-011 | PASSWORD_HISTORY 탭: id, user_id, password, changed_at | URS-F-128, URS-F-129, URS-D-002 |
| 3 | DS-012 | SESSIONS 탭: id, user_id, role, created_at, last_activity_at, invalidated_at, invalidated_reason | URS-F-131, URS-F-132, URS-F-133, URS-D-002 |
| 4 | DS-013 | TRAINING 탭: id, user_id, role, training_topic, completed_at, recorded_by_user_id, status | URS-L-002, URS-D-002 |
| 5 | DS-014 | ITEMS 탭: id, item_code, item_type, detail_category, item_name, base_uom, storage_condition, storage_condition_detail, maximum_opened_quantity, minimum_stock_quantity, active_status, created_by, created_at, updated_by, updated_at, base_quantity, manufacturer_id, manufacturer_name | URS-F-001, URS-F-002, URS-F-003, URS-F-004, URS-F-005, URS-F-006, URS-F-007, URS-F-008, URS-F-009, URS-F-013, URS-F-050, URS-F-088, URS-D-002 |
| 6 | DS-015 | MANUFACTURERS 탭: id, manufacturer_name, active_status, created_by, created_at, updated_by, updated_at | URS-F-010, URS-F-013, URS-D-002 |
| 7 | DS-016 | LOCATIONS 탭: id, warehouse, rack, column, level, display_path, active_status, created_by, created_at, updated_by, updated_at | URS-F-011, URS-F-013, URS-F-150, URS-F-160, URS-D-002 |
| 8 | DS-017 | MSDS 탭: id, item_id, document_name, reference_url, registered_by, registered_at, active_status | URS-F-015, URS-D-002 |
| 9 | DS-018 | LOTS 탭: id, request_id, management_no, item_id, item_code, item_type, detail_category, item_name, manufacturer_id, manufacturer_name, lot_no, receipt_date, manufacturer_expiry_date, receipt_quantity, uom, storage_condition, storage_condition_detail, post_open_use_period_days, receipt_status, approval_requested_by, approval_requested_at, created_by, created_by_name, created_at, updated_by, updated_at, current_quantity, inventory_status, opened_at, opened_by, opened_by_name, post_open_expiry_date, actual_usable_expiry_date, current_location_id, current_location_path, pending_adjustment_id, pending_disposal_id, rejection_reason, receipt_ea, base_quantity | URS-F-016, URS-F-019, URS-F-022, URS-F-031, URS-F-033, URS-F-041, URS-F-048, URS-F-052, URS-F-053, URS-F-064, URS-F-068, URS-F-083, URS-F-104, URS-F-108, URS-F-135, URS-F-136, URS-F-138, URS-F-139, URS-F-140, URS-F-150, URS-F-161, URS-D-002, URS-D-004 |
| 10 | DS-019 | APPROVALS 탭: id, request_id, request_type, target_id, management_no, cycle_no, requested_by, requested_by_name, requested_at, decision, decision_reason, decision_by, decision_by_name, decision_at, signature_id | URS-F-033, URS-F-034, URS-F-039, URS-F-040, URS-F-042, URS-F-044, URS-F-045, URS-F-046, URS-F-089, URS-F-095, URS-F-099, URS-F-101, URS-D-002, URS-D-004 |
| 11 | DS-020 | ESIGNATURES 탭: id, request_id, target_type, target_id, management_no, signer_user_id, signer_name, signed_at, meaning, password_verified_at | URS-F-037, URS-F-038, URS-F-039, URS-F-043, URS-F-046, URS-F-047, URS-F-095, URS-F-101, URS-D-002, URS-D-004 |
| 12 | DS-021 | OPENINGS 탭: id, request_id, management_no, opened_at, opened_by, opened_by_name, prior_status, resulting_status, post_open_expiry_date, actual_usable_expiry_date | URS-F-048, URS-F-049, URS-F-051, URS-F-052, URS-F-053, URS-F-054, URS-F-055, URS-D-002, URS-D-004 |
| 13 | DS-022 | USAGE 탭: id, request_id, management_no, quantity, uom, use_description, used_by, used_by_name, used_at, pre_quantity, post_quantity, status, invalid_reason, invalidated_by, invalidated_at | URS-F-056, URS-F-058, URS-F-064, URS-F-065, URS-F-069, URS-F-070, URS-F-071, URS-F-072, URS-D-002, URS-D-003, URS-D-004 |
| 14 | DS-023 | ADJUSTMENTS 탭: id, request_id, management_no, pre_quantity, adjusted_quantity, uom, adjustment_reason, status, requested_by, requested_by_name, requested_at, rejection_reason, decided_by, decided_by_name, decided_at, signature_id, post_quantity | URS-F-089, URS-F-090, URS-F-092, URS-F-093, URS-F-095, URS-F-096, URS-F-097, URS-F-098, URS-D-002, URS-D-003, URS-D-004 |
| 15 | DS-024 | DISPOSALS 탭: id, request_id, management_no, pre_quantity, disposal_reason, pre_inventory_status, status, requested_by, requested_by_name, requested_at, rejection_reason, decided_by, decided_by_name, decided_at, signature_id | URS-F-099, URS-F-100, URS-F-101, URS-F-102, URS-F-103, URS-D-002, URS-D-004 |
| 16 | DS-025 | LOCATION_MOVES 탭: id, request_id, management_no, from_location_id, from_location_path, to_location_id, to_location_path, move_reason, moved_by, moved_by_name, moved_at | URS-F-156, URS-F-157, URS-F-158, URS-F-159, URS-F-161, URS-F-162, URS-D-002, URS-D-004 |
| 17 | DS-026 | IDEMPOTENCY 탭: id, key, actor_id, action, request_hash, target_id, status, response_json, created_at, completed_at | URS-I-003, URS-D-002 |
| 18 | DS-027 | AUDIT 탭: id, category, actor_id, actor_name, role, action, target, before_value, after_value, reason, timestamp_kst | URS-F-141, URS-F-142, URS-F-143, URS-F-144, URS-F-145, URS-F-146, URS-F-147, URS-F-148, URS-F-149, URS-D-001, URS-D-002, URS-D-005 |

## 4.3 소스코드 통제 / Source Code Control

| No. | DS ID | 설계 규격 / Design Specification | 관련 URS / URS Ref. |
|---|---|---|---|
| 1 | DS-028 | 소스코드는 GitHub 저장소 https://github.com/GAMPLABRND/5Group.git의 main 브랜치에서 관리한다. IOQ 대상 버전 식별자는 v1.0이며 2026-08-26 현재 저장소에 태그가 생성되지 않았으므로 릴리스 준비 시 사람이 생성 여부를 확인한다. | URS-L-003 |
| 2 | DS-029 | 변경은 커밋 단위로 기록하고 커밋 메시지는 무엇을 왜 (URS-F-nnn) 형식의 한국어 문장으로 작성하며 DECISIONS.md와 CHANGELOG.md에 요구 변경과 영향을 기록한다. | URS-L-001, URS-L-003 |
| 3 | DS-030 | 구글 시트 접근 규격 코드 `lib/sheets.ts`는 직접 수정하지 않고 `npm.cmd run check:sheets`의 기준 해시와 복원 절차로 변경을 통제한다. FDS와 추적성 산출물은 검토된 소스 버전과 함께 보존한다. | URS-L-001, URS-L-003, URS-T-002 |

# 5. 데이터 / Data

본 시스템에서 생성, 관리되는 데이터는 3.4절 전자기록 데이터 관리에서 정의한 전자기록 분류를 따른다. 기준정보는 품목, 제조사, 보관위치와 MSDS로 구성되고 계정 데이터는 사용자, 세션, 비밀번호 이력과 교육 이력으로 구성된다. 업무 기록은 Lot, 승인, 전자서명, 개봉, 사용, 재고조정, 폐기와 위치 이동으로 구성되며 관리번호 또는 사용자 ID로 연결된다. 감사추적과 멱등성 기록은 보안, 데이터 변경, 인쇄와 추출 행위 및 저장 재시도를 추적한다. 데이터는 구글 시트에 보존하고 물리 삭제 대신 비활성, 반려, 무효, 소진, 만료와 폐기 상태를 사용하며 기존 기록과 전후 값을 유지한다.

# 6. 용어 정의 / Acronyms, Abbreviations, and Definitions

| 약어 / Term | 정의 / Definition |
|---|---|
| API | Application Programming Interface |
| Audit Trail | 감사추적 |
| CSV | 문맥에 따라 Computerized System Validation 또는 Comma-Separated Values를 의미한다. |
| DQ | Design Qualification, 설계 적격성평가 |
| FDS | Functional Design Specification, 기능 및 설계 규격서 |
| IOQ | Installation and Operational Qualification, 설치 및 운전 적격성평가 |
| KST | Korea Standard Time, 한국 표준시 |
| Lot | 동일 제조단위 또는 입고단위로 관리되는 시약 및 표준품 기록 |
| MSDS | Material Safety Data Sheet |
| RSMS | Reagent and Standard Material Management System |
| UOM | Unit of Measure |
| URS | User Requirements Specification, 사용자 요구사항 규격서 |
